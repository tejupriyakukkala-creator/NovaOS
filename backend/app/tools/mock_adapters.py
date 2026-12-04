from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.core.currency import (
    CountryCurrencyInfo,
    convert_amount,
    format_money,
    get_country_info,
    list_supported_countries,
)
from app.db.models import CalendarEvent, FinancialRecord, Notification, Task, UserPreference


class MockCalendarAdapter:
    """[MOCK ADAPTER] Reads and optimizes calendar events stored in the local database."""

    label = "[MOCK ADAPTER: Calendar]"

    @staticmethod
    def analyze_and_propose(db: Session, user_id: str) -> dict[str, Any]:
        events = (
            db.query(CalendarEvent)
            .filter(CalendarEvent.user_id == user_id)
            .order_by(CalendarEvent.start_time.asc())
            .all()
        )
        conflicts: list[dict[str, Any]] = []
        proposed_changes: list[dict[str, Any]] = []

        for idx in range(len(events) - 1):
            curr = events[idx]
            nxt = events[idx + 1]
            if curr.end_time > nxt.start_time:
                conflicts.append(
                    {
                        "event_a": curr.title,
                        "event_b": nxt.title,
                        "overlap_window": f"{nxt.start_time.strftime('%H:%M')} - {curr.end_time.strftime('%H:%M')}",
                    }
                )
                target = nxt if nxt.is_flexible else curr
                duration = target.end_time - target.start_time
                new_start = curr.end_time + timedelta(minutes=15)
                new_end = new_start + duration
                proposed_changes.append(
                    {
                        "event_id": target.id,
                        "title": target.title,
                        "old_start": target.start_time.isoformat(),
                        "new_start": new_start.isoformat(),
                        "new_end": new_end.isoformat(),
                        "reason": f"Resolve overlap with '{curr.title}' and add 15m buffer",
                    }
                )

        # Also check pending high-priority tasks without scheduled slots
        unscheduled = (
            db.query(Task)
            .filter(
                Task.user_id == user_id,
                Task.status.in_(["pending", "in_progress"]),
                Task.scheduled_start.is_(None),
            )
            .order_by(Task.due_at.asc())
            .limit(3)
            .all()
        )

        now = datetime.now(timezone.utc)
        base_slot = (now + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
        for offset, task in enumerate(unscheduled):
            slot_start = base_slot + timedelta(hours=offset * 2)
            slot_end = slot_start + timedelta(minutes=45)
            proposed_changes.append(
                {
                    "task_id": task.id,
                    "title": f"Focus block: {task.title}",
                    "new_start": slot_start.isoformat(),
                    "new_end": slot_end.isoformat(),
                    "reason": "Auto-scheduled high-priority pending responsibility",
                }
            )

        return {
            "adapter": MockCalendarAdapter.label,
            "total_events": len(events),
            "conflicts_detected": conflicts,
            "proposed_changes": proposed_changes,
        }

    @staticmethod
    def apply_schedule_changes(
        db: Session, user_id: str, changes: list[dict[str, Any]]
    ) -> dict[str, Any]:
        applied = 0
        for ch in changes:
            if ch.get("event_id"):
                ev = (
                    db.query(CalendarEvent)
                    .filter(CalendarEvent.id == ch["event_id"], CalendarEvent.user_id == user_id)
                    .first()
                )
                if ev:
                    ev.start_time = datetime.fromisoformat(ch["new_start"])
                    ev.end_time = datetime.fromisoformat(ch["new_end"])
                    applied += 1
            elif ch.get("task_id"):
                t = (
                    db.query(Task)
                    .filter(Task.id == ch["task_id"], Task.user_id == user_id)
                    .first()
                )
                if t:
                    t.scheduled_start = datetime.fromisoformat(ch["new_start"])
                    t.scheduled_end = datetime.fromisoformat(ch["new_end"])
                    applied += 1
        db.flush()
        return {
            "adapter": MockCalendarAdapter.label,
            "applied_count": applied,
            "note": "Mock calendar schedule updated in persistent database.",
        }


class MockFinanceAdapter:
    """[MOCK ADAPTER] Analyzes synthetic financial records; never initiates real payments or stores secrets."""

    label = "[MOCK ADAPTER: Financial Records]"

    @staticmethod
    def get_user_country_info(db: Session, user_id: str) -> CountryCurrencyInfo:
        country_pref = (
            db.query(UserPreference)
            .filter(UserPreference.user_id == user_id, UserPreference.key == "country")
            .first()
        )
        return get_country_info(country_pref.value if country_pref else "US")

    @staticmethod
    def analyze_monthly_spending(db: Session, user_id: str) -> dict[str, Any]:
        c_info = MockFinanceAdapter.get_user_country_info(db, user_id)
        target_ccy = c_info.currency

        records = (
            db.query(FinancialRecord)
            .filter(FinancialRecord.user_id == user_id)
            .order_by(FinancialRecord.recorded_at.desc())
            .all()
        )
        by_category: dict[str, float] = {}
        total_expenses = 0.0
        total_income = 0.0
        recurring: list[dict[str, Any]] = []
        flagged_unnecessary: list[dict[str, Any]] = []
        upcoming_bills: list[dict[str, Any]] = []

        for r in records:
            adj_amount = convert_amount(r.amount, r.currency, target_ccy)
            if r.record_type == "income":
                total_income += adj_amount
                continue
            total_expenses += adj_amount
            by_category[r.category] = round(by_category.get(r.category, 0.0) + adj_amount, c_info.decimals)
            if r.is_recurring:
                recurring.append(
                    {
                        "id": r.id,
                        "merchant": r.merchant,
                        "category": r.category,
                        "amount": adj_amount,
                        "currency": target_ccy,
                        "billing_cycle": r.billing_cycle or "monthly",
                        "is_unnecessary_flag": r.is_unnecessary_flag,
                    }
                )
            if r.is_unnecessary_flag:
                flagged_unnecessary.append(
                    {
                        "id": r.id,
                        "merchant": r.merchant,
                        "amount": adj_amount,
                        "currency": target_ccy,
                        "notes": r.notes or "Low utilization detected in mock subscription audit",
                    }
                )
            if r.record_type == "bill" and r.status in ("upcoming", "pending", "due_soon"):
                upcoming_bills.append(
                    {
                        "id": r.id,
                        "merchant": r.merchant,
                        "amount": adj_amount,
                        "currency": target_ccy,
                        "due_date": r.due_date.isoformat() if r.due_date else None,
                        "status": r.status,
                    }
                )

        potential_monthly_savings = round(
            sum(item["amount"] for item in flagged_unnecessary), c_info.decimals
        )
        insights: list[str] = []
        if flagged_unnecessary:
            names = ", ".join(x["merchant"] for x in flagged_unnecessary)
            insights.append(
                f"Identified {len(flagged_unnecessary)} potentially unnecessary subscription(s) ({names}) "
                f"saving {format_money(potential_monthly_savings, target_ccy)}/month if cancelled."
            )
        if upcoming_bills:
            total_due = round(sum(b["amount"] for b in upcoming_bills), c_info.decimals)
            insights.append(
                f"{len(upcoming_bills)} upcoming bill(s) totaling {format_money(total_due, target_ccy)} require attention."
            )
        if by_category:
            top_cat = max(by_category.items(), key=lambda kv: kv[1])
            insights.append(
                f"Highest spending category is '{top_cat[0]}' at {format_money(top_cat[1], target_ccy)}."
            )

        return {
            "adapter": MockFinanceAdapter.label,
            "is_mock": True,
            "country": c_info.country_code,
            "country_name": c_info.country_name,
            "currency": c_info.currency,
            "currency_symbol": c_info.symbol,
            "currency_locale": c_info.locale,
            "decimals": c_info.decimals,
            "exchange_rate_from_usd": c_info.rate_from_usd,
            "supported_countries": list_supported_countries(),
            "total_income": round(total_income, c_info.decimals),
            "total_expenses": round(total_expenses, c_info.decimals),
            "net_cashflow": round(total_income - total_expenses, c_info.decimals),
            "by_category": by_category,
            "recurring_payments": recurring,
            "unnecessary_subscriptions": flagged_unnecessary,
            "potential_monthly_savings": potential_monthly_savings,
            "upcoming_bills": upcoming_bills,
            "insights": insights,
        }

    @staticmethod
    def create_bill_reminders(
        db: Session, user_id: str, workflow_id: str, bills: list[dict[str, Any]]
    ) -> dict[str, Any]:
        c_info = MockFinanceAdapter.get_user_country_info(db, user_id)
        created_notifications = 0
        for bill in bills:
            due_str = bill.get("due_date", "")[:10] if bill.get("due_date") else "soon"
            bill_ccy = bill.get("currency") or c_info.currency
            formatted_amt = format_money(float(bill["amount"]), bill_ccy)
            notif = Notification(
                user_id=user_id,
                workflow_id=workflow_id,
                title=f"[MOCK] Payment Reminder: {bill['merchant']}",
                message=(
                    f"Simulated bill reminder for {bill['merchant']} "
                    f"({formatted_amt}) due {due_str}. No real payment initiated."
                ),
                category="finance",
                severity="high",
            )
            db.add(notif)
            created_notifications += 1
        db.flush()
        return {
            "adapter": MockFinanceAdapter.label,
            "reminders_created": created_notifications,
            "currency": c_info.currency,
            "execution_mode": "SIMULATED_REMINDER_ONLY",
        }


class MockEmailAdapter:
    """[MOCK ADAPTER] Simulates outbound email notifications without touching external SMTP."""

    label = "[MOCK ADAPTER: Email]"

    @staticmethod
    def send_mock_email(
        db: Session, user_id: str, workflow_id: str, subject: str, body_summary: str
    ) -> dict[str, Any]:
        notif = Notification(
            user_id=user_id,
            workflow_id=workflow_id,
            title=f"[MOCK EMAIL SENT] {subject}",
            message=body_summary,
            category="communication",
            severity="normal",
        )
        db.add(notif)
        db.flush()
        return {
            "adapter": MockEmailAdapter.label,
            "delivered": True,
            "simulated": True,
            "subject": subject,
        }


class MockDocumentAdapter:
    """[MOCK ADAPTER] Generates structured trip checklists and itinerary summaries."""

    label = "[MOCK ADAPTER: Documents]"

    @staticmethod
    def build_trip_package(command: str) -> dict[str, Any]:
        checklist = [
            "Verify passport/ID validity and boarding pass",
            "Confirm hotel check-in details and airport transfer",
            "Pack electronics, chargers, and travel adapter",
            "Set out-of-office auto-reply and travel expense budget",
        ]
        return {
            "adapter": MockDocumentAdapter.label,
            "document_title": "Trip Preparation Checklist & Draft Itinerary",
            "command_context": command,
            "checklist": checklist,
            "missing_info_questions": [
                "Exact departure & return dates if not already on calendar",
                "Preferred airline seat / meal preference confirmation",
            ],
        }

