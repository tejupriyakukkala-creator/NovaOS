from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(min_length=4, max_length=255)
    full_name: str = Field(min_length=2, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    country: Optional[str] = Field(default="US", min_length=2, max_length=8)


class LoginRequest(BaseModel):
    email: str
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class AssistantCommandRequest(BaseModel):
    command: str = Field(min_length=2, max_length=2000)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)
    model: Optional[str] = Field(default=None, max_length=120)


class TaskCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    category: str = "personal"
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    due_at: Optional[datetime] = None


class TaskUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    category: Optional[str] = None
    priority: Optional[str] = Field(default=None, pattern="^(low|medium|high|urgent)$")
    status: Optional[str] = Field(default=None, pattern="^(pending|in_progress|completed|cancelled)$")
    due_at: Optional[datetime] = None


class WorkflowCreateRequest(BaseModel):
    title: Optional[str] = None
    command_text: str = Field(min_length=2, max_length=2000)
    idempotency_key: Optional[str] = None
    model: Optional[str] = None


class ApprovalDecisionRequest(BaseModel):
    note: Optional[str] = Field(default=None, max_length=500)


class MemoryCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1, max_length=4000)
    memory_type: str = Field(
        default="long_term",
        pattern="^(conversational|preference|long_term|task_history|decision)$",
    )
    tags: list[str] = Field(default_factory=list)


class MemorySearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    limit: int = Field(default=5, ge=1, le=20)
    memory_type: Optional[str] = None


class FinancialRecordCreateRequest(BaseModel):
    record_type: str = Field(pattern="^(expense|bill|subscription|income)$")
    merchant: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=64)
    amount: float = Field(gt=0)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=8)
    billing_cycle: Optional[str] = None
    is_recurring: bool = False
    due_date: Optional[datetime] = None
    notes: str = ""


class FinancialRecordUpdateRequest(BaseModel):
    amount: Optional[float] = Field(default=None, gt=0)
    notes: Optional[str] = Field(default=None, max_length=500)


class PermissionUpdateRequest(BaseModel):
    policy: str = Field(pattern="^(AUTO_ALLOW|REQUIRE_APPROVAL|DENY)$")


class SettingsUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    country: Optional[str] = Field(default=None, min_length=2, max_length=8)
    preferred_llm_model: Optional[str] = None
    medium_risk_policy: Optional[str] = Field(default=None, pattern="^(AUTO_ALLOW|REQUIRE_APPROVAL)$")
    focus_hours: Optional[str] = None
    monthly_budget_limit: Optional[str] = None

