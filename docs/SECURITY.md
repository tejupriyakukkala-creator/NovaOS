# Security Implementation Notes

## 1. Credential & Secret Protection
- API keys (`GROQ_API_KEY`), `JWT_SECRET`, database credentials, and `INTERNAL_SERVICE_SECRET` are loaded strictly from environment variables.
- `.env` is excluded via `.gitignore`; `.env.example` provides safe placeholders.
- `SecretRedactingFilter` in Python logging strips Bearer tokens and Groq key patterns before emitting log records.
- Input validation guards (`contains_sensitive_financial_credentials`) reject commands, memories, or records containing banking passwords, card numbers, PINs, CVVs, or OTPs.

## 2. Authentication & Service Boundaries
- Passwords hashed with `bcrypt` (12 salt rounds).
- API Gateway verifies JWT signatures (`HS256`), validates request schemas with `zod`, enforces rate limits (`express-rate-limit`), and attaches `X-Internal-Service-Key` when proxying to the Core AI Backend.
- Core AI Backend verifies both the JWT Bearer token and optional `X-Internal-Service-Key`.

## 3. Three-Tier Risk Classification & Human-in-the-Loop
- **LOW**: Read-only queries (`retrieve_context`, `review_tasks`, `analyze_expenses`, `verify_and_summarize`). Default: `AUTO_ALLOW`.
- **MEDIUM**: State updates (`optimize_schedule`, `prepare_trip_checklist`). Configurable via user policy (`REQUIRE_APPROVAL` by default for schedule modifications).
- **HIGH**: Sensitive/external operations (`prepare_payment_reminders`, `send_mock_email`). **Hard-locked**: `PATCH /api/security/permissions/{id}` rejects setting any `HIGH`-risk scope to `AUTO_ALLOW`.

## 4. Strict User Isolation & Privacy
- Every database query filters by `current_user.id`.
- Qdrant vector queries and deletions enforce mandatory `FieldCondition(key="user_id", match=MatchValue(value=user_id))`.
- Users can inspect and permanently delete any stored memory record from both PostgreSQL and Qdrant.

## 5. Financial Safeguards & Mock Boundaries
- All financial data is synthetic and flagged `is_mock=True`.
- Financial analysis is strictly decoupled from execution; real payments are never initiated, and all simulated external adapters are explicitly labeled `[MOCK ADAPTER]`.

