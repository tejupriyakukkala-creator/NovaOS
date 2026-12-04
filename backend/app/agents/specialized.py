from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.core.security import contains_sensitive_financial_credentials
from app.db.models import (
    AuditLog,
    MemoryRecord,
    Permission,
    Task,
    UserPreference,
    WorkflowStep,
)
from app.memory.vector_store import get_vector_store
from app.tools.mock_adapters import (
    MockCalendarAdapter,
    MockDocumentAdapter,
    MockEmailAdapter,
    MockFinanceAdapter,
)


class MemoryAgent:
    code = "memory_agent"

    @staticmethod
    def retrieve_context(db: Session, user_id: str, query: str) -> dict[str, Any]:
        prefs = db.query(UserPreference).filter(UserPreference.user_id == user_id).all()
        pref_map = {p.key: p.value for p in prefs}

        vec_store = get_vector_store()
        semantic_hits: list[dict[str, Any]] = []
        try:
            semantic_hits = vec_store.search_memories(user_id=user_id, query=query, limit=5)
        except Exception:
            rows = (
                db.query(MemoryRecord)
                .filter(MemoryRecord.user_id == user_id)
                .order_by(MemoryRecord.created_at.desc())
                .limit(5)
                .all()
            )
            semantic_hits = [
                {
                    "memory_id": m.id,
                    "title": m.title,
                    "content": m.content,
                    "memory_type": m.memory_type,
                    "tags": m.tags,
                    "score": 0.5,
                }
                for m in rows
            ]

        return {
            "preferences": pref_map,
            "retrieved_memories": semantic_hits,
            "memory_count": len(semantic_hits),
        }

    @staticmethod
    def store_authorized_memory(
        db: Session,
        user_id: str,
        title: str,
        content: str,
        memory_type: str = "task_history",
        tags: list[str] | None = None,
    ) -> MemoryRecord | None:
        if contains_sensitive_financial_credentials(content):
            return None
        record = MemoryRecord(
            user_id=user_id,
            memory_type=memory_type,
            title=title[:255],
            content=content,
            tags=tags or ["workflow", "summary"],
            source="memory_agent",
        )
        db.add(record)
        db.flush()
        try:
            vec_id = get_vector_store().upsert_memory(
                memory_id=record.id,
                user_id=user_id,
                title=record.title,
                content=record.content,
                memory_type=record.memory_type,
                tags=record.tags,
            )
            record.vector_id = vec_id
        except Exception:
            pass
        return record


class PersonalAssistantAgent:
    code = "personal_assistant"

    @staticmethod
    def review_tasks(db: Session, user_id: str) -> dict[str, Any]:
        tasks = (
            db.query(Task)
            .filter(Task.user_id == user_id, Task.status.in_(["pending", "in_progress"]))
            .order_by(Task.due_at.asc())
            .all()
        )
        now = datetime.now(timezone.utc)
        items = []
        urgent_count = 0
        for t in tasks:
            if t.priority in ("urgent", "high"):
                urgent_count += 1
            due_iso = t.due_at.isoformat() if t.due_at else None
            is_soon = bool(t.due_at and (t.due_at.replace(tzinfo=timezone.utc) if t.due_at.tzinfo is None else t.due_at) <= now.replace(microsecond=0) and t.status != "completed")
            items.append(
                {
                    "id": t.id,
                    "title": t.title,
                    "category": t.category,
                    "priority": t.priority,
                    "status": t.status,
                    "due_at": due_iso,
                    "overdue_or_due_now": is_soon,
                }
            )
        return {
            "pending_count": len(items),
            "high_priority_count": urgent_count,
            "tasks": items,
        }

    @staticmethod
    def preview_schedule_optimization(db: Session, user_id: str) -> dict[str, Any]:
        return MockCalendarAdapter.analyze_and_propose(db, user_id)

    @staticmethod
    def execute_schedule_optimization(
        db: Session, user_id: str, proposed_changes: list[dict[str, Any]]
    ) -> dict[str, Any]:
        return MockCalendarAdapter.apply_schedule_changes(db, user_id, proposed_changes)

    @staticmethod
    def execute_mock_email(
        db: Session, user_id: str, workflow_id: str, subject: str, body: str
    ) -> dict[str, Any]:
        return MockEmailAdapter.send_mock_email(db, user_id, workflow_id, subject, body)


class FinancialAssistantAgent:
    code = "financial_assistant"

    @staticmethod
    def analyze_expenses(db: Session, user_id: str) -> dict[str, Any]:
        return MockFinanceAdapter.analyze_monthly_spending(db, user_id)

    @staticmethod
    def preview_payment_reminders(db: Session, user_id: str) -> dict[str, Any]:
        analysis = MockFinanceAdapter.analyze_monthly_spending(db, user_id)
        return {
            "adapter": MockFinanceAdapter.label,
            "upcoming_bills": analysis["upcoming_bills"],
            "note": "Requires explicit user approval before dispatching mock payment reminders. No real payment will be executed.",
        }

    @staticmethod
    def execute_payment_reminders(
        db: Session, user_id: str, workflow_id: str, bills: list[dict[str, Any]]
    ) -> dict[str, Any]:
        return MockFinanceAdapter.create_bill_reminders(db, user_id, workflow_id, bills)


class TaskPlanningAgent:
    code = "task_planner"

    @staticmethod
    def execute_trip_checklist(db: Session, user_id: str, workflow_id: str, command: str) -> dict[str, Any]:
        pkg = MockDocumentAdapter.build_trip_package(command)
        created_tasks = []
        for item in pkg["checklist"]:
            t = Task(
                user_id=user_id,
                workflow_id=workflow_id,
                title=item,
                description="Auto-generated by Task Planning Agent for trip preparation.",
                category="travel",
                priority="medium",
                status="pending",
                source="task_planner",
            )
            db.add(t)
            db.flush()
            created_tasks.append({"id": t.id, "title": t.title})
        pkg["created_tasks"] = created_tasks
        return pkg


class SecurityAgent:
    code = "security_agent"

    @staticmethod
    def evaluate_step_policy(
        db: Session, user_id: str, step: WorkflowStep
    ) -> tuple[str, str]:
        """Returns (decision, reason): decision in ('AUTO_ALLOW', 'REQUIRE_APPROVAL', 'DENY')."""
        perm = (
            db.query(Permission)
            .filter(Permission.user_id == user_id, Permission.action_scope == step.action_type)
            .first()
        )
        # Check user medium-risk override preference
        med_pref = (
            db.query(UserPreference)
            .filter(UserPreference.user_id == user_id, UserPreference.key == "medium_risk_policy")
            .first()
        )

        effective_risk = perm.risk_level if perm else step.risk_level
        effective_policy = perm.policy if perm else (
            "AUTO_ALLOW" if effective_risk == "LOW" else "REQUIRE_APPROVAL"
        )

        # High risk ALWAYS requires explicit approval unless explicitly denied
        if effective_risk == "HIGH" and effective_policy != "DENY":
            effective_policy = "REQUIRE_APPROVAL"
        elif effective_risk == "MEDIUM" and med_pref and effective_policy != "DENY":
            if med_pref.value in ("AUTO_ALLOW", "REQUIRE_APPROVAL"):
                effective_policy = med_pref.value

        db.add(
            AuditLog(
                user_id=user_id,
                actor="security_agent",
                event_type="POLICY_EVALUATION",
                resource_type="workflow_step",
                resource_id=step.id,
                decision=effective_policy,
                details={
                    "action_type": step.action_type,
                    "risk_level": effective_risk,
                    "step_title": step.title,
                },
            )
        )
        return effective_policy, f"Evaluated {step.action_type} ({effective_risk}) -> {effective_policy}"


class VerificationAgent:
    code = "verification_agent"

    @staticmethod
    def verify_workflow(steps: list[WorkflowStep]) -> dict[str, Any]:
        completed = [s for s in steps if s.status == "COMPLETED"]
        rejected = [s for s in steps if s.status == "REJECTED"]
        failed = [s for s in steps if s.status == "FAILED"]

        checks = {
            "all_non_rejected_completed": len(failed) == 0,
            "completed_steps": len(completed),
            "rejected_steps": len(rejected),
            "failed_steps": len(failed),
            "verified": len(failed) == 0 and len(completed) > 0,
        }
        return checks

