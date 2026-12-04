import logging
import time
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.agents.specialized import (
    FinancialAssistantAgent,
    MemoryAgent,
    PersonalAssistantAgent,
    SecurityAgent,
    TaskPlanningAgent,
    VerificationAgent,
)
from app.core.config import get_settings
from app.core.currency import format_money
from app.core.llm import get_llm_client
from app.core.security import contains_sensitive_financial_credentials
from app.db.models import (
    Agent,
    AgentExecution,
    ApprovalRequest,
    AuditLog,
    Notification,
    UserPreference,
    Workflow,
    WorkflowStep,
)

logger = logging.getLogger("novaos.orchestrator")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CentralOrchestrator:
    """
    Coordinates the 6 specialized agents across the 12-step autonomous execution lifecycle:
    RECEIVE -> UNDERSTAND -> RETRIEVE -> PLAN -> VALIDATE -> DELEGATE ->
    EXECUTE -> OBSERVE -> SELF-CORRECT -> VERIFY -> UPDATE -> REPORT.
    """

    @staticmethod
    def _set_agent_status(db: Session, agent_code: str, status: str) -> Optional[Agent]:
        agent = db.query(Agent).filter(Agent.code == agent_code).first()
        if agent:
            agent.status = status
            agent.last_active_at = utcnow()
        return agent

    @staticmethod
    def _log_execution(
        db: Session,
        user_id: str,
        workflow_id: str,
        agent_code: str,
        phase: str,
        action: str,
        status: str,
        input_summary: str,
        output_summary: str,
        duration_ms: int,
    ) -> None:
        agent = db.query(Agent).filter(Agent.code == agent_code).first()
        db.add(
            AgentExecution(
                user_id=user_id,
                workflow_id=workflow_id,
                agent_id=agent.id if agent else None,
                agent_code=agent_code,
                phase=phase,
                action=action,
                status=status,
                input_summary=input_summary[:500],
                output_summary=output_summary[:500],
                duration_ms=duration_ms,
            )
        )

    @staticmethod
    def _emit_notification(
        db: Session,
        user_id: str,
        workflow_id: str,
        title: str,
        message: str,
        category: str = "workflow",
        severity: str = "normal",
    ) -> None:
        db.add(
            Notification(
                user_id=user_id,
                workflow_id=workflow_id,
                title=title,
                message=message,
                category=category,
                severity=severity,
            )
        )

    async def start_command_workflow(
        self,
        db: Session,
        user_id: str,
        command: str,
        idempotency_key: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> Workflow:
        # Security gate: reject commands containing raw banking passwords/PINs/CVVs/OTPs
        if contains_sensitive_financial_credentials(command):
            db.add(
                AuditLog(
                    user_id=user_id,
                    actor="security_agent",
                    event_type="SENSITIVE_CREDENTIAL_BLOCKED",
                    resource_type="command",
                    decision="DENY",
                    details={"reason": "Command contained prohibited banking credentials/PIN/CVV/OTP"},
                )
            )
            db.commit()
            raise ValueError(
                "Security Policy Violation: Never submit banking passwords, PINs, CVVs, OTPs, or card numbers."
            )

        if idempotency_key:
            existing = (
                db.query(Workflow)
                .filter(Workflow.user_id == user_id, Workflow.idempotency_key == idempotency_key)
                .first()
            )
            if existing:
                return existing

        # 1. RECEIVE
        wf = Workflow(
            user_id=user_id,
            idempotency_key=idempotency_key,
            title=command[:120],
            command_text=command,
            status="CREATED",
            current_phase="RECEIVE",
        )
        db.add(wf)
        db.flush()

        # 2. UNDERSTAND & 3. RETRIEVE
        wf.status = "ANALYZING"
        wf.current_phase = "UNDERSTAND"
        t0 = time.perf_counter()
        self._set_agent_status(db, "memory_agent", "active")
        context = MemoryAgent.retrieve_context(db, user_id, command)
        self._log_execution(
            db,
            user_id,
            wf.id,
            "memory_agent",
            "RETRIEVE",
            "retrieve_context",
            "COMPLETED",
            command,
            f"Loaded {context['memory_count']} semantic memories & {len(context['preferences'])} preferences.",
            int((time.perf_counter() - t0) * 1000),
        )
        self._set_agent_status(db, "memory_agent", "idle")

        # Resolve user's preferred model if not explicitly passed
        if not model_override:
            pref_model = context["preferences"].get("preferred_llm_model")
            if pref_model:
                model_override = pref_model

        # 4. PLAN
        wf.status = "PLANNING"
        wf.current_phase = "PLAN"
        t1 = time.perf_counter()
        self._set_agent_status(db, "task_planner", "active")
        plan = await get_llm_client().generate_execution_plan(command, context, model_override)
        wf.title = plan.get("title", wf.title)[:255]
        wf.plan_json = plan
        self._log_execution(
            db,
            user_id,
            wf.id,
            "task_planner",
            "PLAN",
            "generate_execution_plan",
            "COMPLETED",
            command,
            f"Planned {len(plan.get('steps', []))} step(s) via {plan.get('model_used', 'unknown')}.",
            int((time.perf_counter() - t1) * 1000),
        )
        self._set_agent_status(db, "task_planner", "idle")

        for raw_step in plan.get("steps", []):
            step = WorkflowStep(
                workflow_id=wf.id,
                user_id=user_id,
                step_order=int(raw_step.get("step_order", 1)),
                title=str(raw_step.get("title", "Execute step"))[:255],
                agent_code=str(raw_step.get("agent_code", "personal_assistant")),
                action_type=str(raw_step.get("action_type", "review_tasks")),
                risk_level=str(raw_step.get("risk_level", "LOW")).upper(),
                status="PENDING",
                depends_on_step=raw_step.get("depends_on_step"),
                input_payload=raw_step.get("input_payload") or {},
            )
            db.add(step)
        db.flush()

        db.add(
            AuditLog(
                user_id=user_id,
                actor="orchestrator",
                event_type="WORKFLOW_PLANNED",
                resource_type="workflow",
                resource_id=wf.id,
                decision="ALLOW",
                details={"intents": plan.get("intents", []), "model": plan.get("model_used")},
            )
        )
        db.commit()

        # Execute runnable steps up to completion or approval gate
        return self.run_workflow_until_pause_or_done(db, wf.id, user_id)

    def run_workflow_until_pause_or_done(self, db: Session, workflow_id: str, user_id: str) -> Workflow:
        settings = get_settings()
        wf = db.query(Workflow).filter(Workflow.id == workflow_id, Workflow.user_id == user_id).first()
        if not wf:
            raise ValueError("Workflow not found")
        if wf.status in ("COMPLETED", "CANCELLED"):
            return wf

        steps = (
            db.query(WorkflowStep)
            .filter(WorkflowStep.workflow_id == wf.id, WorkflowStep.user_id == user_id)
            .order_by(WorkflowStep.step_order.asc())
            .all()
        )
        step_by_order = {s.step_order: s for s in steps}

        for step in steps:
            if step.status in ("COMPLETED", "REJECTED", "SKIPPED"):
                continue

            # Check dependency
            if step.depends_on_step is not None:
                dep = step_by_order.get(step.depends_on_step)
                if dep and dep.status == "FAILED":
                    step.status = "SKIPPED"
                    step.error_message = f"Skipped because prerequisite step {dep.step_order} failed."
                    continue

            # 5. VALIDATE via SecurityAgent (if not already approved)
            if step.status != "APPROVED":
                wf.current_phase = "VALIDATE"
                self._set_agent_status(db, "security_agent", "active")
                decision, reason = SecurityAgent.evaluate_step_policy(db, user_id, step)
                self._set_agent_status(db, "security_agent", "idle")

                if decision == "DENY":
                    step.status = "REJECTED"
                    step.error_message = "Denied by user security policy."
                    continue

                if decision == "REQUIRE_APPROVAL":
                    # Check if approval already exists
                    existing_req = (
                        db.query(ApprovalRequest)
                        .filter(
                            ApprovalRequest.workflow_id == wf.id,
                            ApprovalRequest.step_id == step.id,
                        )
                        .first()
                    )
                    if existing_req and existing_req.status == "APPROVED":
                        step.status = "APPROVED"
                    elif existing_req and existing_req.status == "REJECTED":
                        step.status = "REJECTED"
                        continue
                    else:
                        proposed = self._build_approval_preview(db, user_id, step)
                        if not existing_req:
                            req = ApprovalRequest(
                                user_id=user_id,
                                workflow_id=wf.id,
                                step_id=step.id,
                                title=f"Approval Required: {step.title}",
                                description=f"{reason}. Review proposed action before execution.",
                                action_scope=step.action_type,
                                risk_level=step.risk_level,
                                proposed_payload=proposed,
                                status="PENDING",
                            )
                            db.add(req)
                        step.status = "WAITING_FOR_APPROVAL"
                        wf.status = "WAITING_FOR_APPROVAL"
                        wf.current_phase = "VALIDATE"
                        self._emit_notification(
                            db,
                            user_id,
                            wf.id,
                            f"Approval Needed: {step.title}",
                            f"Workflow '{wf.title}' paused for {step.risk_level}-risk approval ({step.action_type}).",
                            category="approval",
                            severity="high",
                        )
                        db.commit()
                        db.refresh(wf)
                        return wf

            # 6. DELEGATE & 7. EXECUTE & 8. OBSERVE & 9. SELF-CORRECT
            wf.status = "EXECUTING"
            wf.current_phase = "EXECUTE"
            step.status = "EXECUTING"
            step.started_at = utcnow()
            self._set_agent_status(db, step.agent_code, "active")

            max_attempts = max(1, settings.workflow_max_retries + 1)
            last_error: Optional[str] = None
            for attempt in range(1, max_attempts + 1):
                step.attempts = attempt
                t_start = time.perf_counter()
                try:
                    output = self._execute_step_action(db, user_id, wf, step)
                    step.output_payload = output
                    step.status = "COMPLETED"
                    step.completed_at = utcnow()
                    step.error_message = None
                    self._log_execution(
                        db,
                        user_id,
                        wf.id,
                        step.agent_code,
                        "EXECUTE",
                        step.action_type,
                        "COMPLETED",
                        str(step.input_payload),
                        str(output)[:400],
                        int((time.perf_counter() - t_start) * 1000),
                    )
                    last_error = None
                    break
                except Exception as exc:
                    last_error = str(exc)
                    wf.retry_count += 1
                    logger.warning("Step %s attempt %d failed: %s", step.action_type, attempt, exc)
                    self._log_execution(
                        db,
                        user_id,
                        wf.id,
                        step.agent_code,
                        "SELF_CORRECT",
                        step.action_type,
                        "RETRY" if attempt < max_attempts else "FAILED",
                        str(step.input_payload),
                        last_error,
                        int((time.perf_counter() - t_start) * 1000),
                    )

            self._set_agent_status(db, step.agent_code, "idle")
            if last_error is not None:
                step.status = "FAILED"
                step.error_message = last_error
                wf.status = "FAILED"
                wf.current_phase = "SELF_CORRECT"
                wf.error_message = f"Step '{step.title}' failed after {max_attempts} attempt(s): {last_error}"
                self._emit_notification(
                    db,
                    user_id,
                    wf.id,
                    f"Workflow Failed: {wf.title}",
                    wf.error_message,
                    category="error",
                    severity="high",
                )
                db.commit()
                db.refresh(wf)
                return wf

        # 10. VERIFY
        wf.status = "VERIFYING"
        wf.current_phase = "VERIFY"
        self._set_agent_status(db, "verification_agent", "active")
        verification = VerificationAgent.verify_workflow(steps)
        self._set_agent_status(db, "verification_agent", "idle")

        # 11. UPDATE & 12. REPORT
        wf.current_phase = "REPORT"
        report = self._compile_report(wf, steps, verification)
        wf.result_payload = report
        wf.result_summary = report["summary"]
        wf.status = "COMPLETED" if verification["verified"] else "FAILED"
        wf.completed_at = utcnow()

        MemoryAgent.store_authorized_memory(
            db,
            user_id=user_id,
            title=f"Workflow Report: {wf.title}",
            content=wf.result_summary,
            memory_type="task_history",
            tags=["workflow", *wf.plan_json.get("intents", [])],
        )

        self._emit_notification(
            db,
            user_id,
            wf.id,
            f"Completed: {wf.title}",
            wf.result_summary[:220],
            category="workflow",
            severity="normal",
        )
        db.add(
            AuditLog(
                user_id=user_id,
                actor="orchestrator",
                event_type="WORKFLOW_COMPLETED",
                resource_type="workflow",
                resource_id=wf.id,
                decision="ALLOW",
                details={"verification": verification},
            )
        )
        db.commit()
        db.refresh(wf)
        return wf

    def handle_approval_decision(
        self,
        db: Session,
        user_id: str,
        approval_id: str,
        approved: bool,
        note: Optional[str] = None,
    ) -> tuple[ApprovalRequest, Workflow]:
        req = (
            db.query(ApprovalRequest)
            .filter(ApprovalRequest.id == approval_id, ApprovalRequest.user_id == user_id)
            .first()
        )
        if not req:
            raise ValueError("Approval request not found")
        if req.status != "PENDING":
            wf = db.query(Workflow).filter(Workflow.id == req.workflow_id).first()
            return req, wf

        req.status = "APPROVED" if approved else "REJECTED"
        req.decision_note = note
        req.decided_at = utcnow()

        if req.step_id:
            step = db.query(WorkflowStep).filter(WorkflowStep.id == req.step_id).first()
            if step:
                step.status = "APPROVED" if approved else "REJECTED"
                if not approved:
                    step.error_message = note or "Rejected by user."

        db.add(
            AuditLog(
                user_id=user_id,
                actor="user",
                event_type="APPROVAL_GRANTED" if approved else "APPROVAL_REJECTED",
                resource_type="approval_request",
                resource_id=req.id,
                decision="ALLOW" if approved else "DENY",
                details={"action_scope": req.action_scope, "note": note},
            )
        )
        db.commit()

        wf = self.run_workflow_until_pause_or_done(db, req.workflow_id, user_id)
        db.refresh(req)
        return req, wf

    @staticmethod
    def _build_approval_preview(db: Session, user_id: str, step: WorkflowStep) -> dict[str, Any]:
        if step.action_type == "optimize_schedule":
            return PersonalAssistantAgent.preview_schedule_optimization(db, user_id)
        if step.action_type == "prepare_payment_reminders":
            return FinancialAssistantAgent.preview_payment_reminders(db, user_id)
        if step.action_type == "send_mock_email":
            return {
                "adapter": "[MOCK ADAPTER: Email]",
                "subject": step.input_payload.get("subject", "NovaOS Assistant Summary"),
                "recipient": "self (simulated)",
                "note": "Simulated outbound email requires explicit confirmation.",
            }
        return step.input_payload

    @staticmethod
    def _execute_step_action(
        db: Session, user_id: str, wf: Workflow, step: WorkflowStep
    ) -> dict[str, Any]:
        action = step.action_type
        if action == "retrieve_context":
            return MemoryAgent.retrieve_context(db, user_id, wf.command_text)
        if action == "review_tasks":
            return PersonalAssistantAgent.review_tasks(db, user_id)
        if action == "analyze_expenses":
            return FinancialAssistantAgent.analyze_expenses(db, user_id)
        if action == "optimize_schedule":
            preview = PersonalAssistantAgent.preview_schedule_optimization(db, user_id)
            applied = PersonalAssistantAgent.execute_schedule_optimization(
                db, user_id, preview.get("proposed_changes", [])
            )
            return {**preview, "applied": applied}
        if action == "prepare_payment_reminders":
            preview = FinancialAssistantAgent.preview_payment_reminders(db, user_id)
            created = FinancialAssistantAgent.execute_payment_reminders(
                db, user_id, wf.id, preview.get("upcoming_bills", [])
            )
            return {**preview, "execution": created}
        if action == "prepare_trip_checklist":
            return TaskPlanningAgent.execute_trip_checklist(db, user_id, wf.id, wf.command_text)
        if action == "send_mock_email":
            return PersonalAssistantAgent.execute_mock_email(
                db,
                user_id,
                wf.id,
                step.input_payload.get("subject", f"Summary: {wf.title}"),
                f"Simulated email generated for workflow '{wf.title}'.",
            )
        if action == "verify_and_summarize":
            return {"status": "verified", "note": "All workflow outputs inspected by VerificationAgent."}
        return {"status": "completed", "action": action}

    @staticmethod
    def _compile_report(
        wf: Workflow, steps: list[WorkflowStep], verification: dict[str, Any]
    ) -> dict[str, Any]:
        highlights: list[str] = []
        domain_outputs: dict[str, Any] = {}
        for s in steps:
            if s.status == "COMPLETED":
                domain_outputs[s.action_type] = s.output_payload
                if s.action_type == "review_tasks":
                    highlights.append(
                        f"Reviewed {s.output_payload.get('pending_count', 0)} active tasks "
                        f"({s.output_payload.get('high_priority_count', 0)} high/urgent)."
                    )
                elif s.action_type == "analyze_expenses":
                    ccy = s.output_payload.get("currency", "USD")
                    exp_fmt = format_money(float(s.output_payload.get("total_expenses", 0)), ccy)
                    sav_fmt = format_money(float(s.output_payload.get("potential_monthly_savings", 0)), ccy)
                    highlights.append(
                        f"Analyzed {exp_fmt} in monthly expenses; "
                        f"identified {sav_fmt}/mo in potential subscription savings."
                    )
                elif s.action_type == "optimize_schedule":
                    conflicts = len(s.output_payload.get("conflicts_detected", []))
                    applied = s.output_payload.get("applied", {}).get("applied_count", 0)
                    highlights.append(
                        f"Detected {conflicts} calendar conflict(s) and applied {applied} schedule optimization(s)."
                    )
                elif s.action_type == "prepare_payment_reminders":
                    rem = s.output_payload.get("execution", {}).get("reminders_created", 0)
                    highlights.append(
                        f"Created {rem} [MOCK] upcoming bill reminder notification(s) (no real payment initiated)."
                    )
                elif s.action_type == "prepare_trip_checklist":
                    cnt = len(s.output_payload.get("created_tasks", []))
                    highlights.append(f"Generated trip preparation package with {cnt} actionable tasks.")
            elif s.status == "REJECTED":
                highlights.append(f"Skipped '{s.title}' (rejected by user).")

        summary = " ".join(highlights) if highlights else f"Workflow '{wf.title}' completed."
        return {
            "summary": summary,
            "highlights": highlights,
            "verification": verification,
            "domain_outputs": domain_outputs,
        }


_orchestrator: Optional[CentralOrchestrator] = None


def get_orchestrator() -> CentralOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = CentralOrchestrator()
    return _orchestrator

