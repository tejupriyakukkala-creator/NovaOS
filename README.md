# NovaOS — Secure Autonomous Personal Assistant OS

A modular, security-first **Personal AI Operating System** that coordinates specialized autonomous AI agents through a central orchestration engine to manage personal tasks, schedules, mock financial administration, multi-step workflows, and isolated semantic memory.

## Architecture Overview

- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide icons. Features a clean white workspace, solid light-blue navigation sidebar, crisp black module outlines, subtle light-green highlights, a 2×2 Primary Module Grid, and a live **Central Concentric-Ring Notification & Orchestration Hub** connected to backend workflow states.
- **API Gateway (`gateway/`)**: Node.js + Express + TypeScript (`helmet`, `cors`, `express-rate-limit`, `jsonwebtoken`, `zod` validation). Enforces JWT authentication, rate limiting, and schema validation before forwarding requests with an `X-Internal-Service-Key` signature to the Core AI Backend.
- **Core AI Backend (`backend/`)**: Python + FastAPI + SQLAlchemy 2.0 + Alembic. Runs the **Central Orchestrator** (12-step execution loop) coordinating 6 specialized agents (`PersonalAssistantAgent`, `FinancialAssistantAgent`, `TaskPlanningAgent`, `MemoryAgent`, `SecurityAgent`, `VerificationAgent`).
- **LLM Engine**: Configurable **Groq API** (`GROQ_MODEL`, `GROQ_API_KEY`) with structured JSON planning, bounded retries, and a deterministic `MockReasoningProvider` fallback when no API key is configured.
- **Databases**:
  - **PostgreSQL** (via SQLAlchemy + Alembic migrations; SQLite supported seamlessly for standalone local execution/testing).
  - **Qdrant Vector Database** (semantic memory embeddings with strict `user_id` payload isolation; supports Qdrant server or embedded local Qdrant persistence).

---

## Quick Start (Docker Compose)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
   Optionally set `GROQ_API_KEY` in `.env` (without it, the system automatically uses the deterministic local reasoning provider).

2. Start all 5 services (`postgres`, `qdrant`, `backend`, `gateway`, `frontend`):
   ```bash
   docker compose up --build
   ```

3. Open the application:
   - **Frontend UI**: http://localhost:5173
   - **API Gateway**: http://localhost:4000/health
   - **Core AI Backend**: http://localhost:8000/health

---

## Local Development Startup (Without Docker)

### 1. Core AI Backend (Port 8000)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Node.js API Gateway (Port 4000)
```bash
cd gateway
npm install
npm run dev
```

### 3. React Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```

---

## Demo Account & End-to-End Verification Scenario

- **Demo Email**: `alex@novaos.demo`
- **Demo Password**: `DemoPass123!`

1. Sign in with the demo account (or click **Fill Demo Credentials** on the login screen).
2. On the Dashboard, click **Load Full E2E Demo Prompt** (or **Run E2E Demo Immediately**):
   > *"Review my upcoming responsibilities, analyze my monthly spending, organize my schedule, and remind me about important pending payments."*
3. Watch the Central Concentric-Ring Hub transition through orchestration phases (`ANALYZING` → `PLANNING` → `EXECUTING` → `WAITING_FOR_APPROVAL`).
4. Review and **Approve** the protected `optimize_schedule` (Medium-risk) and `prepare_payment_reminders` (High-risk) requests in the **Pending Approvals** panel or **Security & Permissions** screen.
5. Observe the workflow resume automatically, verify outputs via `VerificationAgent`, update the Central Hub to `COMPLETED`, persist the task history memory, and display the consolidated completion report.

---

## Running Automated Tests

- **Backend (Pytest)**:
  ```bash
  cd backend
  python -m pytest -v
  ```
- **API Gateway (Vitest + Supertest)**:
  ```bash
  cd gateway
  npm test
  npm run build
  ```
- **Frontend (Vitest + React Testing Library + Vite Build)**:
  ```bash
  cd frontend
  npm test
  npm run build
  ```

---

## Additional Documentation

- [Architecture Diagram & Design](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Security Implementation Notes](docs/SECURITY.md)

