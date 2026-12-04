# NovaOS System Architecture

## 1. High-Level Microservice Topology

```
+-------------------------------------------------------------------+
|                   Frontend (React + TS + Vite)                    |
|  8 Navigable Screens | 2x2 Module Grid | Concentric-Ring Hub      |
+---------------------------------+---------------------------------+
                                  | HTTP/REST (JWT Bearer)
                                  v
+-------------------------------------------------------------------+
|                API Gateway (Node.js + Express + Zod)              |
|  Helmet | CORS | Rate Limit | JWT Verify | Zod Schema Validation  |
+---------------------------------+---------------------------------+
                                  | HTTP + X-Internal-Service-Key
                                  v
+-------------------------------------------------------------------+
|              Core AI Backend (Python + FastAPI)                   |
|                                                                   |
|  CentralOrchestrator (12-Step Autonomous Lifecycle)               |
|   ├── PersonalAssistantAgent  (Tasks, Mock Calendar, Mock Email)  |
|   ├── FinancialAssistantAgent (Mock Spending, Bills, Subs)        |
|   ├── TaskPlanningAgent       (Decomposition, Checklists)         |
|   ├── MemoryAgent             (Qdrant RAG, Preference Recall)     |
|   ├── SecurityAgent           (LOW/MEDIUM/HIGH Policy Gate)       |
|   └── VerificationAgent       (Validation, Bounded Retries)       |
|                                                                   |
|  LLM Engine: Groq API (Configurable) + MockReasoningProvider      |
+-----------------+-------------------------------+-----------------+
                  |                               |
                  v                               v
+---------------------------------+ +-------------------------------+
|    PostgreSQL (+ Alembic)       | |      Qdrant Vector DB         |
|  14 Core Tables + Calendar      | |  user_memories collection     |
|  Persisted Workflow Checkpoints | |  Strict user_id filtering     |
+---------------------------------+ +-------------------------------+
```

## 2. 12-Step Autonomous Execution Loop

1. **RECEIVE**: Accept command, check sensitive credential guardrails & idempotency key, persist `Workflow` (`CREATED`).
2. **UNDERSTAND**: Classify user intent(s) and extract domain targets.
3. **RETRIEVE**: `MemoryAgent` loads user preferences from PostgreSQL and semantic memories from Qdrant (`user_id` filtered).
4. **PLAN**: `TaskPlanningAgent` + Groq/Mock LLM generates structured JSON steps with agent assignments, risk tiers, and dependencies (`PLANNING`).
5. **VALIDATE**: `SecurityAgent` evaluates each step against `permissions` and `user_preferences`.
6. **DELEGATE**: Assign approved/auto-allowed steps to specialized agents; pause at `WAITING_FOR_APPROVAL` and create `ApprovalRequest` for gated actions.
7. **EXECUTE**: Run authorized tools and `[MOCK ADAPTER]` integrations (`EXECUTING`).
8. **OBSERVE**: Capture structured step outputs and telemetry in `agent_executions`.
9. **SELF-CORRECT**: Retry transient step failures up to `WORKFLOW_MAX_RETRIES`.
10. **VERIFY**: `VerificationAgent` checks completion integrity (`VERIFYING`).
11. **UPDATE**: Persist final workflow summary, authorized `task_history` memory, and notifications.
12. **REPORT**: Transition workflow to `COMPLETED` and update the Central Concentric-Ring Hub.

## 3. Database Schema (14 Core Tables + CalendarEvents)

- `users`, `user_preferences`
- `tasks`, `task_dependencies`, `calendar_events`
- `agents`, `agent_executions`
- `workflows`, `workflow_steps`
- `memory_records`
- `notifications`
- `financial_records`
- `permissions`, `approval_requests`, `audit_logs`

