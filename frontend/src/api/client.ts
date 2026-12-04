const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ||
  "http://localhost:4000/api";

const TOKEN_STORAGE_KEY = "novaos_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text };
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (typeof data.detail === "string" && data.detail) || `Request failed (${res.status})`
    );
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; user: import("../types/os").User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, full_name: string, password: string, country = "US") =>
    request<{ access_token: string; user: import("../types/os").User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, full_name, password, country }),
    }),
  me: () => request<{ user: import("../types/os").User }>("/auth/me"),
  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),

  getAssistantStatus: () =>
    request<import("../types/os").AssistantStatusResponse>("/assistant/status"),
  runCommand: (command: string, model?: string, idempotency_key?: string) =>
    request<{
      workflow: import("../types/os").Workflow;
      pending_approvals: import("../types/os").ApprovalRequestItem[];
    }>("/assistant/command", {
      method: "POST",
      body: JSON.stringify({ command, model: model || null, idempotency_key: idempotency_key || null }),
    }),

  getTasks: () => request<{ tasks: import("../types/os").TaskItem[] }>("/tasks"),
  createTask: (payload: { title: string; description?: string; category?: string; priority?: string }) =>
    request<{ task: import("../types/os").TaskItem }>("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTask: (id: string, payload: Record<string, unknown>) =>
    request<{ task: import("../types/os").TaskItem }>(`/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTask: (id: string) => request<{ deleted: boolean }>(`/tasks/${id}`, { method: "DELETE" }),
  getCalendar: () =>
    request<{ is_mock: boolean; events: import("../types/os").CalendarEventItem[] }>("/calendar"),

  getWorkflows: () => request<{ workflows: import("../types/os").Workflow[] }>("/workflows"),
  cancelWorkflow: (id: string) =>
    request<{ workflow: import("../types/os").Workflow }>(`/workflows/${id}/cancel`, { method: "POST" }),
  retryWorkflow: (id: string) =>
    request<{ workflow: import("../types/os").Workflow }>(`/workflows/${id}/retry`, { method: "POST" }),
  getAgentExecutions: () =>
    request<{ executions: import("../types/os").AgentExecutionItem[] }>("/agents/executions"),

  getApprovals: () =>
    request<{ approvals: import("../types/os").ApprovalRequestItem[] }>("/approvals"),
  approveRequest: (id: string, note?: string) =>
    request<{
      approval: import("../types/os").ApprovalRequestItem;
      workflow: import("../types/os").Workflow;
    }>(`/approvals/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ note: note || null }),
    }),
  rejectRequest: (id: string, note?: string) =>
    request<{
      approval: import("../types/os").ApprovalRequestItem;
      workflow: import("../types/os").Workflow;
    }>(`/approvals/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ note: note || null }),
    }),

  getFinanceOverview: () => request<import("../types/os").FinanceOverview>("/finance/overview"),
  getFinanceExpenses: () =>
    request<{
      is_mock: boolean;
      country: string;
      currency: string;
      currency_symbol: string;
      records: import("../types/os").FinancialRecordItem[];
    }>("/finance/expenses"),
  createFinanceRecord: (payload: {
    record_type: string;
    merchant: string;
    category: string;
    amount: number;
    is_recurring?: boolean;
    notes?: string;
  }) =>
    request<{ id: string; currency: string; is_mock: boolean }>("/finance/records", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateFinanceRecord: (id: string, payload: { amount?: number; notes?: string }) =>
    request<{ id: string; amount: number; currency: string }>(`/finance/records/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getMemories: () => request<{ memories: import("../types/os").MemoryRecordItem[] }>("/memory"),
  createMemory: (payload: {
    title: string;
    content: string;
    memory_type: string;
    tags: string[];
  }) =>
    request<{ memory: import("../types/os").MemoryRecordItem }>("/memory", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  searchMemories: (query: string, limit = 6) =>
    request<{ results: import("../types/os").MemorySearchHit[] }>("/memory/search", {
      method: "POST",
      body: JSON.stringify({ query, limit }),
    }),
  deleteMemory: (id: string) => request<{ deleted: boolean }>(`/memory/${id}`, { method: "DELETE" }),

  getNotifications: () =>
    request<{ notifications: import("../types/os").NotificationItem[] }>("/notifications"),
  markNotificationRead: (id: string) =>
    request(`/notifications/${id}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request("/notifications/read-all", { method: "POST" }),

  getPermissions: () =>
    request<{ permissions: import("../types/os").PermissionRule[] }>("/security/permissions"),
  updatePermission: (id: string, policy: string) =>
    request(`/security/permissions/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ policy }),
    }),
  getAuditLogs: () =>
    request<{ audit_logs: import("../types/os").AuditLogItem[] }>("/security/audit-logs"),

  getSettings: () =>
    request<{
      user: import("../types/os").User;
      preferences: Record<string, string>;
      available_models: Array<{ id: string; label: string }>;
      supported_countries: import("../types/os").CountryCurrencyOption[];
      groq_api_configured: boolean;
    }>("/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    request("/settings", { method: "PATCH", body: JSON.stringify(payload) }),
  resetDemo: () => request("/demo/reset", { method: "POST" }),
};

