# NovaOS REST API Reference

Base URL (via API Gateway): `http://localhost:4000/api`  
All protected endpoints require `Authorization: Bearer <jwt_token>`.

## Authentication
- `POST /api/auth/register` — Register a new isolated user account (`email`, `full_name`, `password`).
- `POST /api/auth/login` — Authenticate and receive JWT access token.
- `POST /api/auth/logout` — Record logout audit event.
- `GET /api/auth/me` — Retrieve authenticated user profile.

## Assistant & Central Hub
- `POST /api/assistant/command` — Submit natural-language command (`command`, optional `idempotency_key`, optional `model`).
- `GET /api/assistant/status` — Real-time hub state (`IDLE`, `ANALYZING`, `PLANNING`, `WAITING_FOR_APPROVAL`, `EXECUTING`, `VERIFYING`, `COMPLETED`, `FAILED`), counts, active agents, and ring notifications.
- `GET /api/assistant/history` — Recent user workflows.

## Tasks & Calendar
- `POST /api/tasks` — Create task.
- `GET /api/tasks` — List tasks (optional `?status=`).
- `GET /api/tasks/{id}` — Get task details.
- `PATCH /api/tasks/{id}` — Update task fields or status.
- `DELETE /api/tasks/{id}` — Delete task.
- `GET /api/calendar` — List mock calendar events.

## Agents & Workflows
- `GET /api/agents` — List registered specialized agents.
- `GET /api/agents/status` — Current status of all agents.
- `GET /api/agents/executions` — Execution telemetry logs (optional `?workflow_id=`).
- `POST /api/workflows` — Create & start workflow.
- `GET /api/workflows` — List workflows with steps.
- `GET /api/workflows/{id}` — Get workflow details.
- `POST /api/workflows/{id}/cancel` — Cancel an active/paused workflow.
- `POST /api/workflows/{id}/retry` — Retry a failed workflow.

## Approvals
- `GET /api/approvals` — List approval requests (optional `?status=PENDING`).
- `POST /api/approvals/{id}/approve` — Approve request and resume paused workflow.
- `POST /api/approvals/{id}/reject` — Reject request and log decision.

## Memory Center
- `GET /api/memory` — List user's stored memories.
- `POST /api/memory` — Create & index memory in PostgreSQL + Qdrant.
- `POST /api/memory/search` — Semantic vector search (`query`, `limit`, optional `memory_type`).
- `DELETE /api/memory/{id}` — Delete memory from both PostgreSQL and Qdrant.

## Financial Assistant (Mock / Analysis Only)
- `GET /api/finance/overview` — Spending summary, budget utilization, flagged unnecessary subscriptions, upcoming bills.
- `GET /api/finance/expenses` — Mock financial ledger records.
- `GET /api/finance/insights` — Actionable savings & deadline insights.
- `POST /api/finance/records` — Add synthetic mock financial record.

## Notifications, Security & Settings
- `GET /api/notifications`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`
- `GET /api/security/permissions`, `PATCH /api/security/permissions/{id}`, `GET /api/security/audit-logs`
- `GET /api/settings`, `PATCH /api/settings`, `POST /api/demo/reset`

