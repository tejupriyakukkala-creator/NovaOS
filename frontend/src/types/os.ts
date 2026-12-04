export type NavScreen =
  | "dashboard"
  | "personal"
  | "finance"
  | "execution"
  | "memory"
  | "notifications"
  | "security"
  | "settings";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

export interface TaskItem {
  id: string;
  workflow_id: string | null;
  title: string;
  description: string;
  category: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  due_at: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  location: string;
  is_flexible: boolean;
  is_mock: boolean;
}

export interface WorkflowStep {
  id: string;
  step_order: number;
  title: string;
  agent_code: string;
  action_type: string;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  status: string;
  depends_on_step: number | null;
  input_payload: Record<string, unknown>;
  output_payload: Record<string, unknown>;
  error_message: string | null;
  attempts: number;
  started_at: string | null;
  completed_at: string | null;
}

export interface Workflow {
  id: string;
  title: string;
  command_text: string;
  status: string;
  current_phase: string;
  plan_json: Record<string, unknown>;
  result_summary: string | null;
  result_payload: Record<string, unknown>;
  error_message: string | null;
  retry_count: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  steps?: WorkflowStep[];
}

export interface ApprovalRequestItem {
  id: string;
  workflow_id: string;
  step_id: string | null;
  title: string;
  description: string;
  action_scope: string;
  risk_level: string;
  proposed_payload: Record<string, unknown>;
  status: "PENDING" | "APPROVED" | "REJECTED";
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface AssistantStatusResponse {
  hub_state: string;
  counts: {
    running_workflows: number;
    waiting_approvals: number;
    completed_workflows: number;
    failed_workflows: number;
    unread_notifications: number;
  };
  active_agents: Array<{
    code: string;
    name: string;
    status: string;
    last_active_at: string | null;
  }>;
  ring_notifications: Array<{
    id: string;
    title: string;
    category: string;
    severity: string;
    is_read: boolean;
    created_at: string;
  }>;
  vector_store: {
    status: string;
    mode: string;
    collection?: string;
  };
  llm_configured: boolean;
}

export interface MemoryRecordItem {
  id: string;
  memory_type: "conversational" | "preference" | "long_term" | "task_history" | "decision";
  title: string;
  content: string;
  tags: string[];
  source: string;
  vector_indexed: boolean;
  created_at: string;
}

export interface MemorySearchHit {
  memory_id: string;
  title: string;
  content: string;
  memory_type: string;
  tags: string[];
  score: number;
}

export interface CountryCurrencyOption {
  country_code: string;
  country_name: string;
  currency: string;
  symbol: string;
  locale: string;
  rate_from_usd: number;
  decimals: number;
}

export interface FinanceOverview {
  is_mock: boolean;
  country: string;
  country_name: string;
  currency: string;
  currency_symbol: string;
  currency_locale: string;
  decimals: number;
  exchange_rate_from_usd: number;
  supported_countries: CountryCurrencyOption[];
  total_income: number;
  total_expenses: number;
  net_cashflow: number;
  monthly_budget_limit: number;
  budget_utilization_pct: number;
  by_category: Record<string, number>;
  recurring_payments: Array<{
    id: string;
    merchant: string;
    category: string;
    amount: number;
    currency: string;
    billing_cycle: string;
    is_unnecessary_flag: boolean;
  }>;
  unnecessary_subscriptions: Array<{
    id: string;
    merchant: string;
    amount: number;
    currency: string;
    notes: string;
  }>;
  potential_monthly_savings: number;
  upcoming_bills: Array<{
    id: string;
    merchant: string;
    amount: number;
    currency: string;
    due_date: string | null;
    status: string;
  }>;
  insights: string[];
  security_notice: string;
}

export interface FinancialRecordItem {
  id: string;
  record_type: string;
  merchant: string;
  category: string;
  amount: number;
  currency: string;
  original_amount?: number;
  original_currency?: string;
  billing_cycle: string | null;
  is_recurring: boolean;
  is_unnecessary_flag: boolean;
  status: string;
  due_date: string | null;
  recorded_at: string;
  is_mock: boolean;
  notes: string;
}

export interface NotificationItem {
  id: string;
  workflow_id: string | null;
  title: string;
  message: string;
  category: string;
  severity: string;
  is_read: boolean;
  created_at: string;
}

export interface PermissionRule {
  id: string;
  action_scope: string;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  policy: "AUTO_ALLOW" | "REQUIRE_APPROVAL" | "DENY";
  description: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  actor: string;
  event_type: string;
  resource_type: string;
  resource_id: string | null;
  decision: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AgentExecutionItem {
  id: string;
  workflow_id: string | null;
  agent_code: string;
  phase: string;
  action: string;
  status: string;
  input_summary: string;
  output_summary: string;
  duration_ms: number;
  created_at: string;
}

