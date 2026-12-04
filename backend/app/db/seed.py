from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.models import (
    Agent,
    AuditLog,
    CalendarEvent,
    FinancialRecord,
    MemoryRecord,
    Notification,
    Permission,
    Task,
    TaskDependency,
    User,
    UserPreference,
)
from app.memory.vector_store import get_vector_store

AGENT_DEFINITIONS = [
    {
        "code": "personal_assistant",
        "name": "Personal Assistant Agent",
        "role": "Manages tasks, calendar conflicts, schedule optimization, and mock communications.",
        "capabilities": ["review_tasks", "optimize_schedule", "send_mock_email", "reminders"],
    },
    {
        "code": "financial_assistant",
        "name": "Financial Assistant Agent",
        "role": "Analyzes spending, detects recurring/unnecessary subscriptions, and tracks payment deadlines.",
        "capabilities": ["analyze_expenses", "detect_subscriptions", "prepare_payment_reminders"],
    },
    {
        "code": "task_planner",
        "name": "Task Planning Agent",
        "role": "Decomposes complex goals into dependency-aware execution steps.",
        "capabilities": ["decompose_goals", "prepare_trip_checklist", "dependency_graph"],
    },
    {
        "code": "memory_agent",
        "name": "Memory Agent",
        "role": "Retrieves semantic context via Qdrant and persists authorized long-term memories.",
        "capabilities": ["retrieve_context", "store_memory", "semantic_search"],
    },
    {
        "code": "security_agent",
        "name": "Security Agent",
        "role": "Enforces risk classification, user isolation, and approval gates before privileged actions.",
        "capabilities": ["evaluate_policy", "enforce_approval", "audit_decision"],
    },
    {
        "code": "verification_agent",
        "name": "Verification Agent",
        "role": "Validates step outputs, triggers bounded retries on transient errors, and compiles reports.",
        "capabilities": ["verify_outputs", "self_correct", "verify_and_summarize"],
    },
]

DEFAULT_PERMISSIONS = [
    ("retrieve_context", "LOW", "AUTO_ALLOW", "Read authorized user context and preferences"),
    ("review_tasks", "LOW", "AUTO_ALLOW", "Read pending tasks and deadlines"),
    ("analyze_expenses", "LOW", "AUTO_ALLOW", "Read-only analysis of mock financial records"),
    ("verify_and_summarize", "LOW", "AUTO_ALLOW", "Verify workflow outputs and write summary"),
    ("optimize_schedule", "MEDIUM", "REQUIRE_APPROVAL", "Modify calendar slots and schedule focus blocks"),
    ("prepare_trip_checklist", "MEDIUM", "AUTO_ALLOW", "Create task checklist and draft itinerary"),
    ("prepare_payment_reminders", "HIGH", "REQUIRE_APPROVAL", "Create payment deadline reminders (mock)"),
    ("send_mock_email", "HIGH", "REQUIRE_APPROVAL", "Dispatch simulated external communication"),
]


def ensure_agents_seeded(db: Session) -> None:
    for agent_def in AGENT_DEFINITIONS:
        existing = db.query(Agent).filter(Agent.code == agent_def["code"]).first()
        if not existing:
            db.add(
                Agent(
                    code=agent_def["code"],
                    name=agent_def["name"],
                    role=agent_def["role"],
                    capabilities=agent_def["capabilities"],
                    status="idle",
                )
            )
    db.commit()


def ensure_user_permissions(db: Session, user_id: str) -> None:
    for scope, risk, policy, desc in DEFAULT_PERMISSIONS:
        existing = (
            db.query(Permission)
            .filter(Permission.user_id == user_id, Permission.action_scope == scope)
            .first()
        )
        if not existing:
            db.add(
                Permission(
                    user_id=user_id,
                    action_scope=scope,
                    risk_level=risk,
                    policy=policy,
                    description=desc,
                )
            )
    db.commit()


def seed_demo_data(db: Session) -> User:
    ensure_agents_seeded(db)

    demo_email = "alex@novaos.demo"
    user = db.query(User).filter(User.email == demo_email).first()
    if user:
        ensure_user_permissions(db, user.id)
        return user

    user = User(
        email=demo_email,
        full_name="Alex Mercer",
        password_hash=hash_password("DemoPass123!"),
        role="user",
    )
    db.add(user)
    db.flush()

    ensure_user_permissions(db, user.id)

    # Preferences
    prefs = [
        ("focus_hours", "09:00-12:00", "schedule"),
        ("preferred_llm_model", "llama-3.3-70b-versatile", "ai"),
        ("medium_risk_policy", "REQUIRE_APPROVAL", "security"),
        ("country", "US", "finance"),
        ("currency", "USD", "finance"),
        ("monthly_budget_limit", "2500", "finance"),
    ]
    for k, v, cat in prefs:
        db.add(UserPreference(user_id=user.id, key=k, value=v, category=cat))

    now = datetime.now(timezone.utc)
    tomorrow = (now + timedelta(days=1)).replace(minute=0, second=0, microsecond=0)

    # Tasks & Dependencies
    t1 = Task(
        user_id=user.id,
        title="Finalize Q4 architecture review deck",
        description="Review microservice security checklist and finalize slides before leadership sync.",
        category="work",
        priority="urgent",
        status="pending",
        due_at=now + timedelta(days=1, hours=5),
    )
    t2 = Task(
        user_id=user.id,
        title="Submit quarterly tax estimate paperwork",
        description="Verify mock deduction totals and upload PDF packet.",
        category="finance",
        priority="high",
        status="pending",
        due_at=now + timedelta(days=2),
    )
    t3 = Task(
        user_id=user.id,
        title="Book airport shuttle for Friday conference",
        description="Confirm morning pickup window matching flight schedule.",
        category="travel",
        priority="medium",
        status="pending",
        due_at=now + timedelta(days=3),
    )
    t4 = Task(
        user_id=user.id,
        title="Review team PRs for gateway rate limiter",
        description="Check Zod validation schemas and JWT middleware tests.",
        category="work",
        priority="high",
        status="in_progress",
        due_at=now + timedelta(hours=18),
    )
    db.add_all([t1, t2, t3, t4])
    db.flush()
    db.add(TaskDependency(user_id=user.id, task_id=t1.id, depends_on_task_id=t4.id))

    # Calendar Events (with an intentional overlap tomorrow for optimization demo!)
    ev1 = CalendarEvent(
        user_id=user.id,
        title="[MOCK] Product Architecture Sync",
        start_time=tomorrow.replace(hour=14, minute=0),
        end_time=tomorrow.replace(hour=15, minute=0),
        location="Room 4B / Meet",
        is_flexible=False,
        is_mock=True,
    )
    ev2 = CalendarEvent(
        user_id=user.id,
        title="[MOCK] Dental Checkup Reminder",
        start_time=tomorrow.replace(hour=14, minute=30),
        end_time=tomorrow.replace(hour=15, minute=30),
        location="Downtown Clinic",
        is_flexible=True,
        is_mock=True,
    )
    ev3 = CalendarEvent(
        user_id=user.id,
        title="[MOCK] Deep Focus Block",
        start_time=tomorrow.replace(hour=9, minute=30),
        end_time=tomorrow.replace(hour=11, minute=0),
        location="Home Office",
        is_flexible=True,
        is_mock=True,
    )
    db.add_all([ev1, ev2, ev3])

    # Financial Records (Synthetic Mock Data)
    fin_records = [
        FinancialRecord(
            user_id=user.id,
            record_type="income",
            merchant="Monthly Salary (Mock)",
            category="income",
            amount=5400.00,
            is_recurring=True,
            billing_cycle="monthly",
            status="received",
            recorded_at=now - timedelta(days=10),
            notes="Synthetic payroll deposit",
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="expense",
            merchant="Whole Foods Market (Mock)",
            category="groceries",
            amount=342.80,
            recorded_at=now - timedelta(days=4),
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="expense",
            merchant="Metro Transit & Fuel (Mock)",
            category="transport",
            amount=128.50,
            recorded_at=now - timedelta(days=6),
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="expense",
            merchant="Blue Bottle & Dining (Mock)",
            category="dining",
            amount=186.40,
            recorded_at=now - timedelta(days=3),
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="subscription",
            merchant="CloudStream Ultra HD (Mock)",
            category="subscriptions",
            amount=22.99,
            billing_cycle="monthly",
            is_recurring=True,
            is_unnecessary_flag=True,
            status="active",
            recorded_at=now - timedelta(days=8),
            notes="Zero watch hours in last 45 days",
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="subscription",
            merchant="Unused Pro Design Suite (Mock)",
            category="subscriptions",
            amount=54.99,
            billing_cycle="monthly",
            is_recurring=True,
            is_unnecessary_flag=True,
            status="active",
            recorded_at=now - timedelta(days=12),
            notes="Duplicate license — no active projects",
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="subscription",
            merchant="FitPulse Gym Membership (Mock)",
            category="health",
            amount=45.00,
            billing_cycle="monthly",
            is_recurring=True,
            is_unnecessary_flag=False,
            status="active",
            recorded_at=now - timedelta(days=5),
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="bill",
            merchant="City Fiber Internet (Mock)",
            category="utilities",
            amount=79.00,
            billing_cycle="monthly",
            is_recurring=True,
            status="upcoming",
            due_date=now + timedelta(days=3),
            recorded_at=now - timedelta(days=1),
        ),
        FinancialRecord(
            user_id=user.id,
            record_type="bill",
            merchant="Metro Electric & Gas (Mock)",
            category="utilities",
            amount=134.50,
            billing_cycle="monthly",
            is_recurring=True,
            status="due_soon",
            due_date=now + timedelta(days=5),
            recorded_at=now - timedelta(days=1),
        ),
    ]
    db.add_all(fin_records)

    # Memories + Vector Store indexing
    memories = [
        MemoryRecord(
            user_id=user.id,
            memory_type="preference",
            title="Morning Deep Work Policy",
            content="Alex prefers uninterrupted deep work between 09:00 and 12:00 and avoids back-to-back afternoon meetings without a 15-minute buffer.",
            tags=["schedule", "focus", "preference"],
            source="onboarding",
        ),
        MemoryRecord(
            user_id=user.id,
            memory_type="long_term",
            title="Subscription Audit Goal",
            content="Alex wants to reduce recurring digital subscriptions below $80/month and flag any tool unused for over 30 days.",
            tags=["finance", "subscriptions", "budget"],
            source="assistant",
        ),
        MemoryRecord(
            user_id=user.id,
            memory_type="decision",
            title="Travel Preparation Standard",
            content="For trips, always verify passport/ID, airport shuttle, hotel confirmation, and set a travel budget alert.",
            tags=["travel", "checklist"],
            source="assistant",
        ),
    ]
    db.add_all(memories)
    db.flush()

    vec_store = get_vector_store()
    for m in memories:
        try:
            vec_id = vec_store.upsert_memory(
                memory_id=m.id,
                user_id=user.id,
                title=m.title,
                content=m.content,
                memory_type=m.memory_type,
                tags=m.tags,
            )
            m.vector_id = vec_id
        except Exception:
            pass

    # Notifications
    db.add_all(
        [
            Notification(
                user_id=user.id,
                title="NovaOS Security Boundary Active",
                message="All high-risk actions (payments, external emails) require your explicit approval.",
                category="security",
                severity="normal",
            ),
            Notification(
                user_id=user.id,
                title="Calendar Overlap Detected Tomorrow",
                message="Product Architecture Sync (14:00) overlaps with Dental Checkup Reminder (14:30).",
                category="schedule",
                severity="high",
            ),
            Notification(
                user_id=user.id,
                title="[MOCK] Upcoming Utility Bills",
                message="City Fiber Internet ($79.00) and Metro Electric ($134.50) are due within 5 days.",
                category="finance",
                severity="high",
            ),
        ]
    )

    db.add(
        AuditLog(
            user_id=user.id,
            actor="system",
            event_type="DEMO_WORKSPACE_INITIALIZED",
            resource_type="user",
            resource_id=user.id,
            decision="ALLOW",
            details={"note": "Seeded synthetic demo data with strict user isolation"},
        )
    )
    db.commit()
    return user

