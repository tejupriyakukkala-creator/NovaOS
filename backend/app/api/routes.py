from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.agents.orchestrator import get_orchestrator
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.currency import convert_amount, get_country_info, list_supported_countries
from app.core.llm import AVAILABLE_GROQ_MODELS
from app.core.security import (
    contains_sensitive_financial_credentials,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db.models import (
    Agent,
    AgentExecution,
    ApprovalRequest,
    AuditLog,
    CalendarEvent,
    FinancialRecord,
    MemoryRecord,
    Notification,
    Permission,
    Task,
    User,
    UserPreference,
    Workflow,
    WorkflowStep,
)
from app.db.seed import ensure_user_permissions, seed_demo_data
from app.db.session import get_db
from app.memory.vector_store import get_vector_store
from app.schemas.contracts import (
    ApprovalDecisionRequest,
    AssistantCommandRequest,
    FinancialRecordCreateRequest,
    FinancialRecordUpdateRequest,
    LoginRequest,
    MemoryCreateRequest,
    MemorySearchRequest,
    PermissionUpdateRequest,
    RegisterRequest,
    SettingsUpdateRequest,
    TaskCreateRequest,
    TaskUpdateRequest,
    WorkflowCreateRequest,
)
from app.tools.mock_adapters import MockFinanceAdapter

router = APIRouter()


def _serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "created_at": user.created_at.isoformat(),
    }


def _serialize_task(task: Task) -> dict[str, Any]:
    return {
        "id": task.id,
        "workflow_id": task.workflow_id,
        "title": task.title,
        "description": task.description,
        "category": task.category,
        "priority": task.priority,
        "status": task.status,
        "due_at": task.due_at.isoformat() if task.due_at else None,
        "scheduled_start": task.scheduled_start.isoformat() if task.scheduled_start else None,
        "scheduled_end": task.scheduled_end.isoformat() if task.scheduled_end else None,
        "source": task.source,
        "created_at": task.created_at.isoformat(),
        "updated_at": task.updated_at.isoformat(),
    }


def _serialize_step(s: WorkflowStep) -> dict[str, Any]:
    return {
        "id": s.id,
        "step_order": s.step_order,
        "title": s.title,
        "agent_code": s.agent_code,
        "action_type": s.action_type,
        "risk_level": s.risk_level,
        "status": s.status,
        "depends_on_step": s.depends_on_step,
        "input_payload": s.input_payload,
        "output_payload": s.output_payload,
        "error_message": s.error_message,
        "attempts": s.attempts,
        "started_at": s.started_at.isoformat() if s.started_at else None,
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
    }


def _serialize_workflow(wf: Workflow, include_steps: bool = True) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": wf.id,
        "title": wf.title,
        "command_text": wf.command_text,
        "status": wf.status,
        "current_phase": wf.current_phase,
        "plan_json": wf.plan_json,
        "result_summary": wf.result_summary,
        "result_payload": wf.result_payload,
        "error_message": wf.error_message,
        "retry_count": wf.retry_count,
        "created_at": wf.created_at.isoformat(),
        "updated_at": wf.updated_at.isoformat(),
        "completed_at": wf.completed_at.isoformat() if wf.completed_at else None,
    }
    if include_steps:
        data["steps"] = [_serialize_step(s) for s in wf.steps]
    return data


def _serialize_approval(req: ApprovalRequest) -> dict[str, Any]:
    return {
        "id": req.id,
        "workflow_id": req.workflow_id,
        "step_id": req.step_id,
        "title": req.title,
        "description": req.description,
        "action_scope": req.action_scope,
        "risk_level": req.risk_level,
        "proposed_payload": req.proposed_payload,
        "status": req.status,
        "decision_note": req.decision_note,
        "created_at": req.created_at.isoformat(),
        "decided_at": req.decided_at.isoformat() if req.decided_at else None,
    }


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email is already registered.")
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="user",
    )
    db.add(user)
    db.flush()
    ensure_user_permissions(db, user.id)
    c_info = get_country_info(payload.country)
    initial_budget = convert_amount(2500.0, "USD", c_info.currency)
    db.add(
        UserPreference(
            user_id=user.id,
            key="country",
            value=c_info.country_code,
            category="finance",
        )
    )
    db.add(
        UserPreference(
            user_id=user.id,
            key="currency",
            value=c_info.currency,
            category="finance",
        )
    )
    db.add(
        UserPreference(
            user_id=user.id,
            key="monthly_budget_limit",
            value=str(initial_budget),
            category="finance",
        )
    )
    db.add(
        UserPreference(
            user_id=user.id,
            key="preferred_llm_model",
            value=get_settings().groq_model,
            category="ai",
        )
    )
    db.add(
        UserPreference(
            user_id=user.id,
            key="medium_risk_policy",
            value="REQUIRE_APPROVAL",
            category="security",
        )
    )
    db.add(
        AuditLog(
            user_id=user.id,
            actor="auth",
            event_type="USER_REGISTERED",
            resource_type="user",
            resource_id=user.id,
            decision="ALLOW",
            details={"email": email},
        )
    )
    db.commit()
    token = create_access_token(user.id, user.email, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    db.add(
        AuditLog(
            user_id=user.id,
            actor="auth",
            event_type="USER_LOGIN",
            resource_type="user",
            resource_id=user.id,
            decision="ALLOW",
            details={"email": email},
        )
    )
    db.commit()
    token = create_access_token(user.id, user.email, user.role)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/auth/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="auth",
            event_type="USER_LOGOUT",
            resource_type="user",
            resource_id=current_user.id,
            decision="ALLOW",
            details={},
        )
    )
    db.commit()
    return {"message": "Logged out successfully."}


@router.get("/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {"user": _serialize_user(current_user)}


# ---------------------------------------------------------------------------
# Assistant & Central Hub Status
# ---------------------------------------------------------------------------
@router.post("/assistant/command")
async def execute_assistant_command(
    payload: AssistantCommandRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orchestrator = get_orchestrator()
    try:
        wf = await orchestrator.start_command_workflow(
            db=db,
            user_id=current_user.id,
            command=payload.command,
            idempotency_key=payload.idempotency_key,
            model_override=payload.model,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    pending_approvals = (
        db.query(ApprovalRequest)
        .filter(
            ApprovalRequest.user_id == current_user.id,
            ApprovalRequest.workflow_id == wf.id,
            ApprovalRequest.status == "PENDING",
        )
        .all()
    )
    return {
        "workflow": _serialize_workflow(wf),
        "pending_approvals": [_serialize_approval(a) for a in pending_approvals],
    }


@router.get("/assistant/status")
def get_assistant_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    workflows = (
        db.query(Workflow)
        .filter(Workflow.user_id == current_user.id)
        .order_by(Workflow.updated_at.desc())
        .limit(20)
        .all()
    )
    pending_approvals = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.user_id == current_user.id, ApprovalRequest.status == "PENDING")
        .count()
    )
    unread_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    agents = db.query(Agent).order_by(Agent.code.asc()).all()

    running = [w for w in workflows if w.status in ("CREATED", "ANALYZING", "PLANNING", "EXECUTING", "VERIFYING")]
    waiting = [w for w in workflows if w.status == "WAITING_FOR_APPROVAL"]
    failed = [w for w in workflows if w.status == "FAILED"]
    completed = [w for w in workflows if w.status == "COMPLETED"]

    hub_state = "IDLE"
    if running:
        hub_state = running[0].status
    elif waiting or pending_approvals > 0:
        hub_state = "WAITING_FOR_APPROVAL"
    elif failed and workflows and workflows[0].status == "FAILED":
        hub_state = "FAILED"
    elif completed and workflows and workflows[0].status == "COMPLETED":
        hub_state = "COMPLETED"

    recent_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(6)
        .all()
    )

    return {
        "hub_state": hub_state,
        "counts": {
            "running_workflows": len(running),
            "waiting_approvals": pending_approvals,
            "completed_workflows": len(completed),
            "failed_workflows": len(failed),
            "unread_notifications": unread_notifications,
        },
        "active_agents": [
            {
                "code": a.code,
                "name": a.name,
                "status": a.status,
                "last_active_at": a.last_active_at.isoformat() if a.last_active_at else None,
            }
            for a in agents
        ],
        "ring_notifications": [
            {
                "id": n.id,
                "title": n.title,
                "category": n.category,
                "severity": n.severity,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat(),
            }
            for n in recent_notifications
        ],
        "vector_store": get_vector_store().status(),
        "llm_configured": bool(get_settings().groq_api_key),
    }


@router.get("/assistant/history")
def get_assistant_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    workflows = (
        db.query(Workflow)
        .filter(Workflow.user_id == current_user.id)
        .order_by(Workflow.created_at.desc())
        .limit(30)
        .all()
    )
    return {"workflows": [_serialize_workflow(w, include_steps=False) for w in workflows]}


# ---------------------------------------------------------------------------
# Tasks & Calendar (Personal Life Manager)
# ---------------------------------------------------------------------------
@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = Task(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        category=payload.category,
        priority=payload.priority,
        due_at=payload.due_at,
        status="pending",
    )
    db.add(task)
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="TASK_CREATED",
            resource_type="task",
            decision="ALLOW",
            details={"title": task.title},
        )
    )
    db.commit()
    db.refresh(task)
    return {"task": _serialize_task(task)}


@router.get("/tasks")
def list_tasks(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Task).filter(Task.user_id == current_user.id)
    if status_filter:
        q = q.filter(Task.status == status_filter)
    tasks = q.order_by(Task.created_at.desc()).all()
    return {"tasks": [_serialize_task(t) for t in tasks]}


@router.get("/tasks/{task_id}")
def get_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    return {"task": _serialize_task(task)}


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(task, field, val)
    db.commit()
    db.refresh(task)
    return {"task": _serialize_task(task)}


@router.delete("/tasks/{task_id}")
def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == current_user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    db.delete(task)
    db.commit()
    return {"deleted": True, "id": task_id}


@router.get("/calendar")
def list_calendar(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    events = (
        db.query(CalendarEvent)
        .filter(CalendarEvent.user_id == current_user.id)
        .order_by(CalendarEvent.start_time.asc())
        .all()
    )
    return {
        "is_mock": True,
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "start_time": e.start_time.isoformat(),
                "end_time": e.end_time.isoformat(),
                "location": e.location,
                "is_flexible": e.is_flexible,
                "is_mock": e.is_mock,
            }
            for e in events
        ],
    }


# ---------------------------------------------------------------------------
# Agents
# ---------------------------------------------------------------------------
@router.get("/agents")
def list_agents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agents = db.query(Agent).order_by(Agent.code.asc()).all()
    return {
        "agents": [
            {
                "id": a.id,
                "code": a.code,
                "name": a.name,
                "role": a.role,
                "capabilities": a.capabilities,
                "status": a.status,
                "last_active_at": a.last_active_at.isoformat() if a.last_active_at else None,
            }
            for a in agents
        ]
    }


@router.get("/agents/status")
def get_agents_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agents = db.query(Agent).order_by(Agent.code.asc()).all()
    return {
        "agents": [
            {"code": a.code, "name": a.name, "status": a.status}
            for a in agents
        ]
    }


@router.get("/agents/executions")
def list_agent_executions(
    workflow_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(AgentExecution).filter(AgentExecution.user_id == current_user.id)
    if workflow_id:
        q = q.filter(AgentExecution.workflow_id == workflow_id)
    rows = q.order_by(AgentExecution.created_at.desc()).limit(50).all()
    return {
        "executions": [
            {
                "id": r.id,
                "workflow_id": r.workflow_id,
                "agent_code": r.agent_code,
                "phase": r.phase,
                "action": r.action,
                "status": r.status,
                "input_summary": r.input_summary,
                "output_summary": r.output_summary,
                "duration_ms": r.duration_ms,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# Workflows
# ---------------------------------------------------------------------------
@router.post("/workflows", status_code=status.HTTP_201_CREATED)
async def create_workflow(
    payload: WorkflowCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orchestrator = get_orchestrator()
    try:
        wf = await orchestrator.start_command_workflow(
            db=db,
            user_id=current_user.id,
            command=payload.command_text,
            idempotency_key=payload.idempotency_key,
            model_override=payload.model,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"workflow": _serialize_workflow(wf)}


@router.get("/workflows")
def list_workflows(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    workflows = (
        db.query(Workflow)
        .filter(Workflow.user_id == current_user.id)
        .order_by(Workflow.created_at.desc())
        .all()
    )
    return {"workflows": [_serialize_workflow(w) for w in workflows]}


@router.get("/workflows/{workflow_id}")
def get_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wf = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id, Workflow.user_id == current_user.id)
        .first()
    )
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found.")
    return {"workflow": _serialize_workflow(wf)}


@router.post("/workflows/{workflow_id}/cancel")
def cancel_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wf = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id, Workflow.user_id == current_user.id)
        .first()
    )
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found.")
    if wf.status in ("COMPLETED", "CANCELLED"):
        return {"workflow": _serialize_workflow(wf)}

    wf.status = "CANCELLED"
    wf.current_phase = "CANCELLED"
    wf.completed_at = datetime.now(timezone.utc)
    pending_reqs = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.workflow_id == wf.id, ApprovalRequest.status == "PENDING")
        .all()
    )
    for req in pending_reqs:
        req.status = "REJECTED"
        req.decision_note = "Workflow cancelled by user."
        req.decided_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="WORKFLOW_CANCELLED",
            resource_type="workflow",
            resource_id=wf.id,
            decision="ALLOW",
            details={},
        )
    )
    db.commit()
    db.refresh(wf)
    return {"workflow": _serialize_workflow(wf)}


@router.post("/workflows/{workflow_id}/retry")
def retry_workflow(
    workflow_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wf = (
        db.query(Workflow)
        .filter(Workflow.id == workflow_id, Workflow.user_id == current_user.id)
        .first()
    )
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found.")
    for step in wf.steps:
        if step.status == "FAILED":
            step.status = "PENDING"
            step.error_message = None
    wf.error_message = None
    db.commit()
    wf = get_orchestrator().run_workflow_until_pause_or_done(db, wf.id, current_user.id)
    return {"workflow": _serialize_workflow(wf)}


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------
@router.get("/approvals")
def list_approvals(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(ApprovalRequest).filter(ApprovalRequest.user_id == current_user.id)
    if status_filter:
        q = q.filter(ApprovalRequest.status == status_filter)
    rows = q.order_by(ApprovalRequest.created_at.desc()).all()
    return {"approvals": [_serialize_approval(a) for a in rows]}


@router.post("/approvals/{approval_id}/approve")
def approve_request(
    approval_id: str,
    payload: ApprovalDecisionRequest = ApprovalDecisionRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        req, wf = get_orchestrator().handle_approval_decision(
            db, current_user.id, approval_id, approved=True, note=payload.note
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {"approval": _serialize_approval(req), "workflow": _serialize_workflow(wf)}


@router.post("/approvals/{approval_id}/reject")
def reject_request(
    approval_id: str,
    payload: ApprovalDecisionRequest = ApprovalDecisionRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        req, wf = get_orchestrator().handle_approval_decision(
            db, current_user.id, approval_id, approved=False, note=payload.note
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {"approval": _serialize_approval(req), "workflow": _serialize_workflow(wf)}


# ---------------------------------------------------------------------------
# Memory Center (PostgreSQL + Qdrant)
# ---------------------------------------------------------------------------
@router.get("/memory")
def list_memories(
    memory_type: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(MemoryRecord).filter(MemoryRecord.user_id == current_user.id)
    if memory_type:
        q = q.filter(MemoryRecord.memory_type == memory_type)
    rows = q.order_by(MemoryRecord.created_at.desc()).all()
    return {
        "memories": [
            {
                "id": m.id,
                "memory_type": m.memory_type,
                "title": m.title,
                "content": m.content,
                "tags": m.tags,
                "source": m.source,
                "vector_indexed": bool(m.vector_id),
                "created_at": m.created_at.isoformat(),
            }
            for m in rows
        ]
    }


@router.post("/memory", status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if contains_sensitive_financial_credentials(payload.content) or contains_sensitive_financial_credentials(
        payload.title
    ):
        raise HTTPException(
            status_code=400,
            detail="Security Policy: Sensitive banking credentials, PINs, CVVs, or OTPs cannot be stored in memory.",
        )

    m = MemoryRecord(
        user_id=current_user.id,
        memory_type=payload.memory_type,
        title=payload.title.strip(),
        content=payload.content.strip(),
        tags=payload.tags,
        source="user",
    )
    db.add(m)
    db.flush()
    try:
        vec_id = get_vector_store().upsert_memory(
            memory_id=m.id,
            user_id=current_user.id,
            title=m.title,
            content=m.content,
            memory_type=m.memory_type,
            tags=m.tags,
        )
        m.vector_id = vec_id
    except Exception:
        pass
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="MEMORY_CREATED",
            resource_type="memory_record",
            resource_id=m.id,
            decision="ALLOW",
            details={"memory_type": m.memory_type},
        )
    )
    db.commit()
    db.refresh(m)
    return {
        "memory": {
            "id": m.id,
            "memory_type": m.memory_type,
            "title": m.title,
            "content": m.content,
            "tags": m.tags,
            "source": m.source,
            "vector_indexed": bool(m.vector_id),
            "created_at": m.created_at.isoformat(),
        }
    }


@router.post("/memory/search")
def search_memories(
    payload: MemorySearchRequest,
    current_user: User = Depends(get_current_user),
):
    hits = get_vector_store().search_memories(
        user_id=current_user.id,
        query=payload.query,
        limit=payload.limit,
        memory_type=payload.memory_type,
    )
    return {"results": hits}


@router.delete("/memory/{memory_id}")
def delete_memory(
    memory_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(MemoryRecord)
        .filter(MemoryRecord.id == memory_id, MemoryRecord.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Memory record not found.")
    try:
        get_vector_store().delete_memory(memory_id=m.id, user_id=current_user.id)
    except Exception:
        pass
    db.delete(m)
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="MEMORY_DELETED",
            resource_type="memory_record",
            resource_id=memory_id,
            decision="ALLOW",
            details={},
        )
    )
    db.commit()
    return {"deleted": True, "id": memory_id}


# ---------------------------------------------------------------------------
# Financial Assistant (Mock / Analysis Only)
# ---------------------------------------------------------------------------
@router.get("/finance/overview")
def finance_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    analysis = MockFinanceAdapter.analyze_monthly_spending(db, current_user.id)
    budget_pref = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == current_user.id, UserPreference.key == "monthly_budget_limit")
        .first()
    )
    budget_limit = float(budget_pref.value) if budget_pref else convert_amount(2500.0, "USD", analysis["currency"])
    analysis["monthly_budget_limit"] = round(budget_limit, analysis["decimals"])
    analysis["budget_utilization_pct"] = round(
        (analysis["total_expenses"] / budget_limit) * 100.0 if budget_limit > 0 else 0.0, 1
    )
    analysis["security_notice"] = (
        "Mock financial data only. NovaOS never requests banking passwords, PINs, CVVs, or OTPs and never executes real payments."
    )
    return analysis


@router.get("/finance/expenses")
def finance_expenses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c_info = MockFinanceAdapter.get_user_country_info(db, current_user.id)
    rows = (
        db.query(FinancialRecord)
        .filter(FinancialRecord.user_id == current_user.id)
        .order_by(FinancialRecord.recorded_at.desc())
        .all()
    )
    return {
        "is_mock": True,
        "country": c_info.country_code,
        "currency": c_info.currency,
        "currency_symbol": c_info.symbol,
        "records": [
            {
                "id": r.id,
                "record_type": r.record_type,
                "merchant": r.merchant,
                "category": r.category,
                "amount": convert_amount(r.amount, r.currency, c_info.currency),
                "currency": c_info.currency,
                "original_amount": r.amount,
                "original_currency": r.currency,
                "billing_cycle": r.billing_cycle,
                "is_recurring": r.is_recurring,
                "is_unnecessary_flag": r.is_unnecessary_flag,
                "status": r.status,
                "due_date": r.due_date.isoformat() if r.due_date else None,
                "recorded_at": r.recorded_at.isoformat(),
                "is_mock": r.is_mock,
                "notes": r.notes,
            }
            for r in rows
        ],
    }


@router.get("/finance/insights")
def finance_insights(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    analysis = MockFinanceAdapter.analyze_monthly_spending(db, current_user.id)
    return {
        "is_mock": True,
        "country": analysis["country"],
        "currency": analysis["currency"],
        "currency_symbol": analysis["currency_symbol"],
        "insights": analysis["insights"],
        "unnecessary_subscriptions": analysis["unnecessary_subscriptions"],
        "potential_monthly_savings": analysis["potential_monthly_savings"],
        "upcoming_bills": analysis["upcoming_bills"],
    }


@router.post("/finance/records", status_code=status.HTTP_201_CREATED)
def create_financial_record(
    payload: FinancialRecordCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if contains_sensitive_financial_credentials(payload.notes) or contains_sensitive_financial_credentials(
        payload.merchant
    ):
        raise HTTPException(
            status_code=400,
            detail="Security Policy: Sensitive banking credentials, PINs, CVVs, or OTPs are prohibited.",
        )
    c_info = MockFinanceAdapter.get_user_country_info(db, current_user.id)
    rec = FinancialRecord(
        user_id=current_user.id,
        record_type=payload.record_type,
        merchant=payload.merchant.strip(),
        category=payload.category.strip().lower(),
        amount=payload.amount,
        currency=(payload.currency or c_info.currency).upper(),
        billing_cycle=payload.billing_cycle,
        is_recurring=payload.is_recurring,
        due_date=payload.due_date,
        status="upcoming" if payload.record_type == "bill" else "recorded",
        is_mock=True,
        notes=payload.notes,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "currency": rec.currency, "is_mock": True}


@router.patch("/finance/records/{record_id}")
def update_financial_record(
    record_id: str,
    payload: FinancialRecordUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(FinancialRecord)
        .filter(FinancialRecord.id == record_id, FinancialRecord.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Financial record not found.")
    if payload.notes is not None and contains_sensitive_financial_credentials(payload.notes):
        raise HTTPException(
            status_code=400,
            detail="Security Policy: Sensitive banking credentials, PINs, CVVs, or OTPs are prohibited.",
        )
    c_info = MockFinanceAdapter.get_user_country_info(db, current_user.id)
    if payload.amount is not None:
        rec.amount = payload.amount
        rec.currency = c_info.currency
    if payload.notes is not None:
        rec.notes = payload.notes
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="FINANCIAL_RECORD_ADJUSTED",
            resource_type="financial_record",
            resource_id=rec.id,
            decision="ALLOW",
            details={"amount": rec.amount, "currency": rec.currency},
        )
    )
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "amount": rec.amount, "currency": rec.currency}


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------
@router.get("/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "notifications": [
            {
                "id": n.id,
                "workflow_id": n.workflow_id,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "severity": n.severity,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ]
    }


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"id": n.id, "is_read": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id, Notification.is_read.is_(False)
    ).update({"is_read": True})
    db.commit()
    return {"updated": True}


# ---------------------------------------------------------------------------
# Security, Permissions, Audit Logs & Settings
# ---------------------------------------------------------------------------
@router.get("/security/permissions")
def list_permissions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perms = (
        db.query(Permission)
        .filter(Permission.user_id == current_user.id)
        .order_by(Permission.risk_level.asc(), Permission.action_scope.asc())
        .all()
    )
    return {
        "permissions": [
            {
                "id": p.id,
                "action_scope": p.action_scope,
                "risk_level": p.risk_level,
                "policy": p.policy,
                "description": p.description,
                "updated_at": p.updated_at.isoformat(),
            }
            for p in perms
        ]
    }


@router.patch("/security/permissions/{perm_id}")
def update_permission(
    perm_id: str,
    payload: PermissionUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perm = (
        db.query(Permission)
        .filter(Permission.id == perm_id, Permission.user_id == current_user.id)
        .first()
    )
    if not perm:
        raise HTTPException(status_code=404, detail="Permission rule not found.")
    if perm.risk_level == "HIGH" and payload.policy == "AUTO_ALLOW":
        raise HTTPException(
            status_code=400,
            detail="Security Policy: HIGH-risk actions cannot be set to AUTO_ALLOW.",
        )
    perm.policy = payload.policy
    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="PERMISSION_UPDATED",
            resource_type="permission",
            resource_id=perm.id,
            decision="ALLOW",
            details={"action_scope": perm.action_scope, "new_policy": payload.policy},
        )
    )
    db.commit()
    return {"id": perm.id, "policy": perm.policy}


@router.get("/security/audit-logs")
def list_audit_logs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == current_user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(80)
        .all()
    )
    return {
        "audit_logs": [
            {
                "id": l.id,
                "actor": l.actor,
                "event_type": l.event_type,
                "resource_type": l.resource_type,
                "resource_id": l.resource_id,
                "decision": l.decision,
                "details": l.details,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ]
    }


@router.get("/settings")
def get_settings_endpoint(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).all()
    pref_map = {p.key: p.value for p in prefs}
    c_info = get_country_info(pref_map.get("country", "US"))
    pref_map.setdefault("country", c_info.country_code)
    pref_map.setdefault("currency", c_info.currency)
    return {
        "user": _serialize_user(current_user),
        "preferences": pref_map,
        "available_models": AVAILABLE_GROQ_MODELS,
        "supported_countries": list_supported_countries(),
        "groq_api_configured": bool(get_settings().groq_api_key),
    }


def _upsert_pref(db: Session, user_id: str, key: str, value: str, category: str) -> None:
    pref = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user_id, UserPreference.key == key)
        .first()
    )
    if pref:
        pref.value = value
    else:
        db.add(UserPreference(user_id=user_id, key=key, value=value, category=category))


@router.patch("/settings")
def update_settings_endpoint(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name:
        current_user.full_name = payload.full_name.strip()

    old_ccy_pref = (
        db.query(UserPreference)
        .filter(UserPreference.user_id == current_user.id, UserPreference.key == "currency")
        .first()
    )
    old_ccy = old_ccy_pref.value if old_ccy_pref else "USD"

    if payload.country is not None:
        new_c = get_country_info(payload.country)
        _upsert_pref(db, current_user.id, "country", new_c.country_code, "finance")
        _upsert_pref(db, current_user.id, "currency", new_c.currency, "finance")
        if payload.monthly_budget_limit is None and old_ccy != new_c.currency:
            budget_pref = (
                db.query(UserPreference)
                .filter(
                    UserPreference.user_id == current_user.id,
                    UserPreference.key == "monthly_budget_limit",
                )
                .first()
            )
            current_budget = float(budget_pref.value) if budget_pref else 2500.0
            converted_budget = convert_amount(current_budget, old_ccy, new_c.currency)
            _upsert_pref(db, current_user.id, "monthly_budget_limit", str(converted_budget), "finance")

    updates = {
        "preferred_llm_model": (payload.preferred_llm_model, "ai"),
        "medium_risk_policy": (payload.medium_risk_policy, "security"),
        "focus_hours": (payload.focus_hours, "schedule"),
        "monthly_budget_limit": (payload.monthly_budget_limit, "finance"),
    }
    for key, (val, cat) in updates.items():
        if val is not None:
            _upsert_pref(db, current_user.id, key, str(val), cat)

    db.add(
        AuditLog(
            user_id=current_user.id,
            actor="user",
            event_type="SETTINGS_UPDATED",
            resource_type="user_preferences",
            resource_id=current_user.id,
            decision="ALLOW",
            details={
                **{k: v[0] for k, v in updates.items() if v[0] is not None},
                **({"country": payload.country} if payload.country is not None else {}),
            },
        )
    )
    db.commit()
    return {"updated": True}


@router.post("/demo/reset")
def reset_demo_workspace(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ensure demo data exists if missing (safe helper for demonstration)."""
    user = seed_demo_data(db)
    return {"status": "ready", "demo_email": user.email}

