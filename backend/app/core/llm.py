import asyncio
import json
import logging
from typing import Any, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger("novaos.llm")

AVAILABLE_GROQ_MODELS = [
    {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B Versatile (Groq)"},
    {"id": "llama-3.1-8b-instant", "label": "Llama 3.1 8B Instant (Groq)"},
    {"id": "mixtral-8x7b-32768", "label": "Mixtral 8x7B 32K (Groq)"},
    {"id": "gemma2-9b-it", "label": "Gemma 2 9B IT (Groq)"},
    {"id": "mock-deterministic-v1", "label": "Deterministic Local Reasoning (Offline)"},
]


class MockReasoningProvider:
    """Deterministic structured reasoning engine used when GROQ_API_KEY is absent or unavailable."""

    def analyze_and_plan(self, command: str, context: dict[str, Any]) -> dict[str, Any]:
        lower = command.lower()
        intents: list[str] = []
        steps: list[dict[str, Any]] = []
        order = 1

        wants_responsibilities = any(
            k in lower for k in ["responsibilit", "task", "pending", "todo", "review", "deadline"]
        )
        wants_spending = any(
            k in lower for k in ["spend", "expense", "financ", "budget", "subscription", "money"]
        )
        wants_schedule = any(
            k in lower for k in ["schedule", "calendar", "tomorrow", "meeting", "organize", "conflict"]
        )
        wants_payments = any(
            k in lower for k in ["payment", "bill", "due", "remind", "pay", "invoice"]
        )
        wants_trip = any(k in lower for k in ["trip", "travel", "flight", "itinerary", "pack"])
        wants_email = any(k in lower for k in ["email", "send message", "mail"])

        if not any([wants_responsibilities, wants_spending, wants_schedule, wants_payments, wants_trip, wants_email]):
            wants_responsibilities = True

        # Always start by retrieving relevant context via MemoryAgent
        steps.append(
            {
                "step_order": order,
                "title": "Retrieve personal context and user preferences",
                "agent_code": "memory_agent",
                "action_type": "retrieve_context",
                "risk_level": "LOW",
                "depends_on_step": None,
                "input_payload": {"query": command},
            }
        )
        context_step = order
        order += 1

        if wants_responsibilities:
            intents.append("review_responsibilities")
            steps.append(
                {
                    "step_order": order,
                    "title": "Audit upcoming tasks and deadline priorities",
                    "agent_code": "personal_assistant",
                    "action_type": "review_tasks",
                    "risk_level": "LOW",
                    "depends_on_step": context_step,
                    "input_payload": {"include_overdue": True},
                }
            )
            order += 1

        if wants_spending:
            intents.append("analyze_spending")
            steps.append(
                {
                    "step_order": order,
                    "title": "Categorize monthly spending and detect unnecessary subscriptions",
                    "agent_code": "financial_assistant",
                    "action_type": "analyze_expenses",
                    "risk_level": "LOW",
                    "depends_on_step": context_step,
                    "input_payload": {"period": "monthly"},
                }
            )
            order += 1

        if wants_schedule:
            intents.append("optimize_schedule")
            steps.append(
                {
                    "step_order": order,
                    "title": "Detect calendar conflicts and propose optimized daily schedule",
                    "agent_code": "personal_assistant",
                    "action_type": "optimize_schedule",
                    "risk_level": "MEDIUM",
                    "depends_on_step": context_step,
                    "input_payload": {"horizon_days": 2},
                }
            )
            order += 1

        if wants_payments:
            intents.append("payment_reminders")
            steps.append(
                {
                    "step_order": order,
                    "title": "Identify pending payment deadlines and create bill reminders",
                    "agent_code": "financial_assistant",
                    "action_type": "prepare_payment_reminders",
                    "risk_level": "HIGH",
                    "depends_on_step": context_step,
                    "input_payload": {"window_days": 14},
                }
            )
            order += 1

        if wants_trip:
            intents.append("trip_preparation")
            steps.append(
                {
                    "step_order": order,
                    "title": "Generate trip preparation checklist and draft itinerary",
                    "agent_code": "task_planner",
                    "action_type": "prepare_trip_checklist",
                    "risk_level": "MEDIUM",
                    "depends_on_step": context_step,
                    "input_payload": {"command": command},
                }
            )
            order += 1

        if wants_email:
            intents.append("external_communication")
            steps.append(
                {
                    "step_order": order,
                    "title": "Draft and dispatch mock notification email",
                    "agent_code": "personal_assistant",
                    "action_type": "send_mock_email",
                    "risk_level": "HIGH",
                    "depends_on_step": context_step,
                    "input_payload": {"subject": "NovaOS Assistant Summary", "command": command},
                }
            )
            order += 1

        # Security validation + Verification step
        steps.append(
            {
                "step_order": order,
                "title": "Verify workflow outputs and persist authorized memory summary",
                "agent_code": "verification_agent",
                "action_type": "verify_and_summarize",
                "risk_level": "LOW",
                "depends_on_step": order - 1,
                "input_payload": {"intents": intents},
            }
        )

        return {
            "provider": "mock-deterministic-v1",
            "title": self._build_title(intents, command),
            "intents": intents,
            "reasoning_summary": f"Identified {len(intents)} core domain goal(s): {', '.join(intents)}.",
            "steps": steps,
        }

    @staticmethod
    def _build_title(intents: list[str], command: str) -> str:
        if len(intents) >= 3:
            return "Coordinated Personal, Schedule & Financial Review"
        mapping = {
            "review_responsibilities": "Upcoming Responsibilities Audit",
            "analyze_spending": "Monthly Spending & Subscription Analysis",
            "optimize_schedule": "Schedule Optimization & Conflict Resolution",
            "payment_reminders": "Pending Payment Deadlines & Reminders",
            "trip_preparation": "Trip Preparation & Itinerary Planning",
            "external_communication": "Communication & Email Workflow",
        }
        if intents:
            return mapping.get(intents[0], command[:60])
        return command[:60]


class GroqLLMClient:
    """Configurable Groq Chat Completions client with structured JSON output and graceful fallback."""

    def __init__(self) -> None:
        self.mock_provider = MockReasoningProvider()

    async def generate_execution_plan(
        self,
        command: str,
        context: dict[str, Any],
        model_override: Optional[str] = None,
    ) -> dict[str, Any]:
        settings = get_settings()
        selected_model = model_override or settings.groq_model

        if not settings.groq_api_key or selected_model == "mock-deterministic-v1":
            plan = self.mock_provider.analyze_and_plan(command, context)
            plan["model_used"] = "mock-deterministic-v1"
            return plan

        system_prompt = (
            "You are the central AI planner for NovaOS, a Secure Autonomous Personal Assistant OS.\n"
            "Analyze the user's request and decompose it into a structured JSON execution plan.\n"
            "Available agent_code values: memory_agent, personal_assistant, financial_assistant, task_planner, security_agent, verification_agent.\n"
            "Available action_type values: retrieve_context, review_tasks, optimize_schedule, analyze_expenses, "
            "prepare_payment_reminders, prepare_trip_checklist, send_mock_email, verify_and_summarize.\n"
            "Risk levels: LOW (read/analyze), MEDIUM (create/modify tasks/schedule), HIGH (payment reminders, external email, sensitive).\n"
            "Return ONLY valid JSON with keys: title (string), intents (array of strings), reasoning_summary (string), "
            "steps (array of objects with step_order, title, agent_code, action_type, risk_level, depends_on_step, input_payload)."
        )
        user_prompt = json.dumps({"command": command, "context_summary": context})

        headers = {
            "Authorization": f"Bearer {settings.groq_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": selected_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
        }

        last_err: Optional[str] = None
        for attempt in range(settings.llm_max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
                    resp = await client.post(
                        f"{settings.groq_base_url.rstrip('/')}/chat/completions",
                        headers=headers,
                        json=payload,
                    )
                if resp.status_code == 429 or resp.status_code >= 500:
                    last_err = f"Groq HTTP {resp.status_code}"
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue
                resp.raise_for_status()
                data = resp.json()
                raw_content = data["choices"][0]["message"]["content"]
                parsed = json.loads(raw_content)
                if isinstance(parsed, dict) and isinstance(parsed.get("steps"), list) and parsed["steps"]:
                    parsed["provider"] = "groq"
                    parsed["model_used"] = selected_model
                    return parsed
                last_err = "Invalid structured plan schema from Groq"
            except Exception as exc:
                last_err = str(exc)
                logger.warning("Groq attempt %d failed (%s); checking retry/fallback.", attempt + 1, last_err)

        logger.info("Falling back to deterministic reasoning provider (reason: %s).", last_err)
        fallback = self.mock_provider.analyze_and_plan(command, context)
        fallback["model_used"] = f"mock-fallback({selected_model})"
        fallback["fallback_reason"] = last_err
        return fallback


_llm_client: Optional[GroqLLMClient] = None


def get_llm_client() -> GroqLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = GroqLLMClient()
    return _llm_client

