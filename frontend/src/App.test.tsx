import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";
import { ConcentricHub } from "./components/ConcentricHub";
import { FinancialAssistantScreen } from "./components/FinancialAssistantScreen";

describe("NovaOS Frontend", () => {
  it("renders secure login screen with Nova OS splash background and demo helper", () => {
    localStorage.clear();
    render(<App />);
    expect(screen.getByText(/A Secure, Autonomous Personal Assistant Operating System/i)).toBeInTheDocument();
    expect(screen.getByText(/Empowering Your Privacy\. Elevating Your Life\./i)).toBeInTheDocument();
    expect(screen.getByText(/Unlock Assistant OS/i)).toBeInTheDocument();
    expect(screen.getByText(/Fill Demo Credentials/i)).toBeInTheDocument();
  });

  it("renders ConcentricHub connected to backend workflow states", () => {
    render(
      <ConcentricHub
        statusData={{
          hub_state: "WAITING_FOR_APPROVAL",
          counts: {
            running_workflows: 1,
            waiting_approvals: 2,
            completed_workflows: 3,
            failed_workflows: 0,
            unread_notifications: 4,
          },
          active_agents: [],
          ring_notifications: [
            {
              id: "n1",
              title: "Approval Needed: Optimize Schedule",
              category: "approval",
              severity: "high",
              is_read: false,
              created_at: new Date().toISOString(),
            },
          ],
          vector_store: { status: "healthy", mode: "qdrant-local" },
          llm_configured: false,
        }}
        onOpenNotifications={() => {}}
        onOpenSecurity={() => {}}
      />
    );
    expect(screen.getByText("AWAITING APPROVAL")).toBeInTheDocument();
    expect(screen.getByText("4 unread alerts")).toBeInTheDocument();
    expect(screen.getByText("Approval Needed: Optimize Schedule")).toBeInTheDocument();
  });

  it("renders FinancialAssistantScreen with country-adjusted currency amounts", () => {
    render(
      <FinancialAssistantScreen
        overview={{
          is_mock: true,
          country: "IN",
          country_name: "India",
          currency: "INR",
          currency_symbol: "₹",
          currency_locale: "en-IN",
          decimals: 2,
          exchange_rate_from_usd: 84.5,
          supported_countries: [
            {
              country_code: "US",
              country_name: "United States",
              currency: "USD",
              symbol: "$",
              locale: "en-US",
              rate_from_usd: 1,
              decimals: 2,
            },
            {
              country_code: "IN",
              country_name: "India",
              currency: "INR",
              symbol: "₹",
              locale: "en-IN",
              rate_from_usd: 84.5,
              decimals: 2,
            },
          ],
          total_income: 456300,
          total_expenses: 84008.21,
          net_cashflow: 372291.79,
          monthly_budget_limit: 211250,
          budget_utilization_pct: 39.8,
          by_category: { groceries: 28966.6 },
          recurring_payments: [],
          unnecessary_subscriptions: [],
          potential_monthly_savings: 6589.31,
          upcoming_bills: [],
          insights: ["Highest spending category is 'groceries' at ₹28,966.60."],
          security_notice: "Mock financial data only.",
        }}
        records={[]}
        onRefresh={async () => {}}
        onRunSpendingAudit={async () => {}}
      />
    );
    expect(screen.getByText(/India · INR/i)).toBeInTheDocument();
    expect(screen.getByText(/1 USD = 84\.5 INR/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/India \(INR ₹\)/i)).toBeInTheDocument();
  });
});
