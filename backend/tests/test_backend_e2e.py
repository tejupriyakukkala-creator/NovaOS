import os
import tempfile
import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Configure isolated test database before importing app
TEST_DB_FILE = os.path.join(tempfile.gettempdir(), "novaos_test_suite.db")
if os.path.exists(TEST_DB_FILE):
    os.remove(TEST_DB_FILE)

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_FILE}"
os.environ["QDRANT_MODE"] = "local"
os.environ["GROQ_API_KEY"] = ""

from app.db.session import Base, get_db  # noqa: E402
from app.db.seed import seed_demo_data  # noqa: E402
from app.main import app  # noqa: E402
from app.memory.vector_store import VectorMemoryStore, set_vector_store  # noqa: E402


@pytest.fixture(scope="module")
def client():
    engine = create_engine(f"sqlite:///{TEST_DB_FILE}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)

    # Use in-memory Qdrant for fast, clean tests
    set_vector_store(VectorMemoryStore(client=QdrantClient(":memory:"), collection_name="test_memories"))

    db = TestingSessionLocal()
    seed_demo_data(db)
    db.close()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_unauthenticated_blocked(client: TestClient):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    unauth = client.get("/api/tasks")
    assert unauth.status_code == 401


def test_demo_login_and_end_to_end_orchestration_flow(client: TestClient):
    headers = _login(client, "alex@novaos.demo", "DemoPass123!")

    # Verify demo data seeded
    fin = client.get("/api/finance/overview", headers=headers)
    assert fin.status_code == 200
    assert fin.json()["potential_monthly_savings"] > 0
    assert len(fin.json()["upcoming_bills"]) >= 2

    # Section 13 E2E Prompt
    cmd = (
        "Review my upcoming responsibilities, analyze my monthly spending, "
        "organize my schedule, and remind me about important pending payments."
    )
    res = client.post(
        "/api/assistant/command",
        headers=headers,
        json={"command": cmd, "idempotency_key": "e2e-demo-key-1"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    wf = data["workflow"]
    assert wf["status"] == "WAITING_FOR_APPROVAL"
    assert len(wf["steps"]) >= 6

    # Idempotency check returns same workflow
    res_dup = client.post(
        "/api/assistant/command",
        headers=headers,
        json={"command": cmd, "idempotency_key": "e2e-demo-key-1"},
    )
    assert res_dup.status_code == 200
    assert res_dup.json()["workflow"]["id"] == wf["id"]

    # Central Hub status reflects WAITING_FOR_APPROVAL
    hub = client.get("/api/assistant/status", headers=headers)
    assert hub.status_code == 200
    assert hub.json()["hub_state"] == "WAITING_FOR_APPROVAL"
    assert hub.json()["counts"]["waiting_approvals"] >= 1

    # Approve pending requests sequentially until workflow completes
    safety_counter = 0
    while wf["status"] == "WAITING_FOR_APPROVAL" and safety_counter < 5:
        safety_counter += 1
        approvals = client.get("/api/approvals?status=PENDING", headers=headers).json()["approvals"]
        matching = [a for a in approvals if a["workflow_id"] == wf["id"]]
        assert len(matching) >= 1
        app_resp = client.post(
            f"/api/approvals/{matching[0]['id']}/approve",
            headers=headers,
            json={"note": "Approved in automated E2E test"},
        )
        assert app_resp.status_code == 200, app_resp.text
        wf = app_resp.json()["workflow"]

    assert wf["status"] == "COMPLETED"
    assert "monthly expenses" in wf["result_summary"].lower()
    assert "schedule" in wf["result_summary"].lower()
    assert "reminder" in wf["result_summary"].lower()

    # Audit logs recorded
    audits = client.get("/api/security/audit-logs", headers=headers)
    assert audits.status_code == 200
    event_types = {a["event_type"] for a in audits.json()["audit_logs"]}
    assert "WORKFLOW_PLANNED" in event_types
    assert "APPROVAL_GRANTED" in event_types
    assert "WORKFLOW_COMPLETED" in event_types


def test_security_boundaries_and_user_isolation(client: TestClient):
    alex_headers = _login(client, "alex@novaos.demo", "DemoPass123!")

    # Reject sensitive banking credentials
    bad_cmd = client.post(
        "/api/assistant/command",
        headers=alex_headers,
        json={"command": "Save my banking password and CVV 999 for future bills"},
    )
    assert bad_cmd.status_code == 400

    bad_mem = client.post(
        "/api/memory",
        headers=alex_headers,
        json={"title": "PIN", "content": "My ATM PIN code is 4321", "memory_type": "long_term"},
    )
    assert bad_mem.status_code == 400

    # Prevent HIGH-risk permission downgrade to AUTO_ALLOW
    perms = client.get("/api/security/permissions", headers=alex_headers).json()["permissions"]
    high_perm = next(p for p in perms if p["risk_level"] == "HIGH")
    downgrade = client.patch(
        f"/api/security/permissions/{high_perm['id']}",
        headers=alex_headers,
        json={"policy": "AUTO_ALLOW"},
    )
    assert downgrade.status_code == 400

    # Register second user & enforce strict isolation
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "bob@novaos.demo",
            "full_name": "Bob Privacy",
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    bob_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Alex creates a private memory
    alex_mem = client.post(
        "/api/memory",
        headers=alex_headers,
        json={
            "title": "Secret Trip Preference",
            "content": "Alex prefers window seats on morning flights to Tokyo.",
            "memory_type": "preference",
            "tags": ["travel"],
        },
    )
    assert alex_mem.status_code == 201
    mem_id = alex_mem.json()["memory"]["id"]

    # Bob searches Qdrant and cannot retrieve Alex's memory
    bob_search = client.post(
        "/api/memory/search",
        headers=bob_headers,
        json={"query": "Tokyo window seats", "limit": 5},
    )
    assert bob_search.status_code == 200
    assert bob_search.json()["results"] == []

    # Bob cannot delete Alex's memory
    bob_del = client.delete(f"/api/memory/{mem_id}", headers=bob_headers)
    assert bob_del.status_code == 404

    # Alex can search and delete their own memory
    alex_search = client.post(
        "/api/memory/search",
        headers=alex_headers,
        json={"query": "Tokyo window seats", "limit": 5},
    )
    assert alex_search.status_code == 200
    assert any(r["memory_id"] == mem_id for r in alex_search.json()["results"])

    alex_del = client.delete(f"/api/memory/{mem_id}", headers=alex_headers)
    assert alex_del.status_code == 200


def test_workflow_cancel_and_task_crud(client: TestClient):
    headers = _login(client, "alex@novaos.demo", "DemoPass123!")

    # Task CRUD
    created = client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Verify backup keys", "priority": "high", "category": "security"},
    )
    assert created.status_code == 201
    tid = created.json()["task"]["id"]

    patched = client.patch(f"/api/tasks/{tid}", headers=headers, json={"status": "completed"})
    assert patched.status_code == 200
    assert patched.json()["task"]["status"] == "completed"

    deleted = client.delete(f"/api/tasks/{tid}", headers=headers)
    assert deleted.status_code == 200

    # Workflow cancellation
    wf_res = client.post(
        "/api/assistant/command",
        headers=headers,
        json={"command": "Send a summary email about my tasks"},
    )
    assert wf_res.status_code == 200
    wf_id = wf_res.json()["workflow"]["id"]
    assert wf_res.json()["workflow"]["status"] == "WAITING_FOR_APPROVAL"

    cancel_res = client.post(f"/api/workflows/{wf_id}/cancel", headers=headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["workflow"]["status"] == "CANCELLED"


def test_country_based_amount_and_currency_adjustment(client: TestClient):
    # Register a user belonging to UK (GB)
    uk_reg = client.post(
        "/api/auth/register",
        json={
            "email": "claire@novaos.demo",
            "full_name": "Claire UK",
            "password": "StrongPassword123!",
            "country": "GB",
        },
    )
    assert uk_reg.status_code == 201
    uk_headers = {"Authorization": f"Bearer {uk_reg.json()['access_token']}"}
    uk_fin = client.get("/api/finance/overview", headers=uk_headers).json()
    assert uk_fin["country"] == "GB"
    assert uk_fin["currency"] == "GBP"
    assert uk_fin["currency_symbol"] == "£"
    assert uk_fin["monthly_budget_limit"] == 1975.0

    # Create a mock expense in GBP and adjust it
    rec = client.post(
        "/api/finance/records",
        headers=uk_headers,
        json={"record_type": "expense", "merchant": "Tesco Mock", "category": "groceries", "amount": 100.0},
    )
    assert rec.status_code == 201
    assert rec.json()["currency"] == "GBP"
    rec_id = rec.json()["id"]

    adj = client.patch(
        f"/api/finance/records/{rec_id}",
        headers=uk_headers,
        json={"amount": 150.0, "notes": "Adjusted in local GBP"},
    )
    assert adj.status_code == 200
    assert adj.json()["amount"] == 150.0

    # Demo user switches from US -> India (IN) and amounts adjust dynamically
    alex_headers = _login(client, "alex@novaos.demo", "DemoPass123!")
    us_fin = client.get("/api/finance/overview", headers=alex_headers).json()
    assert us_fin["currency"] == "USD"
    us_expenses = us_fin["total_expenses"]

    sw = client.patch("/api/settings", headers=alex_headers, json={"country": "IN"})
    assert sw.status_code == 200

    in_fin = client.get("/api/finance/overview", headers=alex_headers).json()
    assert in_fin["country"] == "IN"
    assert in_fin["currency"] == "INR"
    assert in_fin["currency_symbol"] == "₹"
    assert in_fin["total_expenses"] > us_expenses * 80
    assert any("₹" in ins for ins in in_fin["insights"])
    assert in_fin["monthly_budget_limit"] == 211250.0

    # Switch back to US cleanly
    client.patch("/api/settings", headers=alex_headers, json={"country": "US"})


