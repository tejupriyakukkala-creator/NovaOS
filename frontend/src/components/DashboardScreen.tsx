import React, { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Brain,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Cpu,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Wallet,
  XCircle,
} from "lucide-react";
import { ConcentricHub } from "./ConcentricHub";
import { formatLocalizedMoney } from "../utils/currency";
import type {
  AgentExecutionItem,
  ApprovalRequestItem,
  AssistantStatusResponse,
  FinanceOverview,
  MemoryRecordItem,
  NavScreen,
  TaskItem,
  User,
  Workflow,
} from "../types/os";

interface DashboardScreenProps {
  user: User;
  statusData: AssistantStatusResponse | null;
  tasks: TaskItem[];
  finance: FinanceOverview | null;
  workflows: Workflow[];
  memories: MemoryRecordItem[];
  approvals: ApprovalRequestItem[];
  executions: AgentExecutionItem[];
  onNavigate: (screen: NavScreen) => void;
  onExecuteCommand: (command: string) => Promise<void>;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  commandLoading: boolean;
  commandError: string | null;
}

const DEMO_PROMPT =
  "Review my upcoming responsibilities, analyze my monthly spending, organize my schedule, and remind me about important pending payments.";

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  user,
  statusData,
  tasks,
  finance,
  workflows,
  memories,
  approvals,
  executions,
  onNavigate,
  onExecuteCommand,
  onApprove,
  onReject,
  commandLoading,
  commandError,
}) => {
  const [command, setCommand] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const pendingTasks = tasks.filter((t) => t.status === "pending" || t.status === "in_progress");
  const pendingApprovals = approvals.filter((a) => a.status === "PENDING");
  const latestWorkflow = workflows[0] ?? null;

  const categoryEntries = finance ? Object.entries(finance.by_category).slice(0, 6) : [];
  const maxCatVal = categoryEntries.length ? Math.max(...categoryEntries.map(([, v]) => v), 1) : 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim() || commandLoading) return;
    await onExecuteCommand(command.trim());
    setCommand("");
  };

  return (
    <div className="space-y-5">
      {/* Top Row: Dashboard Header + 3 KPI & Bar-Chart Widget Cards (matching Panel 1 of Slide) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
            <p className="text-xs text-slate-600">
              Welcome back, {user.full_name.split(" ")[0]} · Autonomous Personal Assistant OS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-400 font-semibold text-emerald-900">
              Vector DB: {statusData?.vector_store?.status === "healthy" ? "Qdrant Ready" : "Connecting"}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#D8EEFE] border border-sky-300 font-semibold text-slate-800">
              Engine: {statusData?.llm_configured ? "Groq Cloud LLM" : "Deterministic Fallback"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* KPI Card 1: Financial Summary */}
          <div
            onClick={() => onNavigate("finance")}
            className="os-card os-card-interactive p-4 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-300 flex items-center justify-center">
                <Wallet className="w-4 h-4 text-sky-700" />
              </div>
              <span className="os-pill-green text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                {finance ? `${finance.country} · ${finance.currency}` : "Mock"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Monthly Spend</div>
                <div className="text-lg font-bold text-slate-900">
                  {finance
                    ? formatLocalizedMoney(
                        finance.total_expenses,
                        finance.currency,
                        finance.currency_locale,
                        finance.decimals
                      )
                    : "—"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Potential Savings</div>
                <div className="text-lg font-bold text-emerald-700">
                  {finance
                    ? formatLocalizedMoney(
                        finance.potential_monthly_savings,
                        finance.currency,
                        finance.currency_locale,
                        finance.decimals
                      )
                    : "—"}
                </div>
              </div>
            </div>
          </div>

          {/* KPI Card 2: Agent & Task Telemetry */}
          <div
            onClick={() => onNavigate("execution")}
            className="os-card os-card-interactive p-4 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center">
                <Cpu className="w-4 h-4 text-emerald-700" />
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-300">
                {statusData?.hub_state || "IDLE"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Pending Tasks</div>
                <div className="text-lg font-bold text-slate-900">{pendingTasks.length}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Approval Gates</div>
                <div className="text-lg font-bold text-amber-700">{pendingApprovals.length}</div>
              </div>
            </div>
          </div>

          {/* KPI Card 3: Bar Chart Widget (matching "Widgets" bar chart in Panel 1) */}
          <div
            onClick={() => onNavigate("finance")}
            className="os-card os-card-interactive p-4 cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                Widgets · Category Spend
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {finance?.currency || "USD"}
              </span>
            </div>
            <div className="flex items-end gap-2 h-16 pt-2">
              {categoryEntries.length > 0 ? (
                categoryEntries.map(([cat, val], idx) => {
                  const h = Math.max(18, Math.round((val / maxCatVal) * 100));
                  return (
                    <div key={cat} className="flex-1 flex flex-col items-center gap-1" title={`${cat}: ${val}`}>
                      <div
                        className={`w-full rounded-t-md ${
                          idx % 2 === 0 ? "bg-emerald-400" : "bg-sky-400"
                        }`}
                        style={{ height: `${h}%` }}
                      />
                      <span className="text-[9px] text-slate-500 truncate w-full text-center capitalize">
                        {cat.slice(0, 4)}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="text-xs text-slate-400 m-auto">No spend bars yet</div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Natural-Language AI Command Bar */}
      <section className="os-card p-4 bg-white">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Ask NovaOS to organize your schedule, audit spending, prepare a trip, or review tasks..."
              className="flex-1 px-4 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            />
            <button
              type="submit"
              disabled={commandLoading || !command.trim()}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-sm font-semibold text-white shadow-xs disabled:opacity-50 flex items-center justify-center gap-2 transition shrink-0"
            >
              <Send className="w-4 h-4" />
              {commandLoading ? "Orchestrating..." : "Execute Command"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCommand(DEMO_PROMPT)}
              className="text-xs font-semibold text-sky-900 bg-[#D8EEFE] hover:bg-sky-200 border border-sky-300 px-3 py-1 rounded-lg flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-700" />
              Load Full E2E Demo Prompt
            </button>
            <button
              type="button"
              onClick={() => onExecuteCommand(DEMO_PROMPT)}
              disabled={commandLoading}
              className="text-xs font-semibold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-3 py-1 rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              Run E2E Demo Immediately
            </button>
          </div>

          {commandError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-300 text-xs text-red-800">
              {commandError}
            </div>
          )}
        </form>
      </section>

      {/* Modular 2x2 Primary Interface Grid + Central Concentric-Ring Hub */}
      <section className="p-4 rounded-2xl bg-[#EFF7FE] border border-sky-200 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Modular Interface Components · 2×2 Workspace
          </span>
          <span className="text-[11px] font-medium text-slate-500">
            Click any module to open its dedicated view
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
          {/* Left Column: Module 1 + Module 3 */}
          <div className="flex flex-col gap-4">
            {/* Module 1: Personal Life Manager */}
            <div
              onClick={() => onNavigate("personal")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onNavigate("personal")}
              className="os-card-mint os-card-interactive p-5 cursor-pointer flex-1 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white border border-emerald-300 flex items-center justify-center">
                      <CalendarCheck className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">1. Personal Life Manager</h2>
                      <p className="text-[11px] text-slate-600">Tasks, calendar & deadlines</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-700" />
                </div>

                <div className="space-y-1.5 mb-3">
                  {pendingTasks.slice(0, 3).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-white/90 border border-emerald-200"
                    >
                      <span className="font-medium text-slate-800 truncate pr-2">{t.title}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          t.priority === "urgent"
                            ? "bg-red-100 text-red-800"
                            : t.priority === "high"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {t.priority}
                      </span>
                    </div>
                  ))}
                  {pendingTasks.length === 0 && (
                    <div className="text-xs text-slate-500 py-2">All tasks completed!</div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {pendingTasks.length} active responsibilities
                </span>
                <span className="os-pill-green px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  Open Module
                </span>
              </div>
            </div>

            {/* Module 3: Intelligent Task Execution */}
            <div
              onClick={() => onNavigate("execution")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onNavigate("execution")}
              className="os-card-mint os-card-interactive p-5 cursor-pointer flex-1 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white border border-emerald-300 flex items-center justify-center">
                      <Cpu className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        3. Intelligent Task Execution
                      </h2>
                      <p className="text-[11px] text-slate-600">Multi-agent orchestration</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-700" />
                </div>

                {latestWorkflow ? (
                  <div className="p-3 rounded-lg bg-white/90 border border-emerald-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {latestWorkflow.title}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900">
                        {latestWorkflow.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {latestWorkflow.result_summary ||
                        `Phase: ${latestWorkflow.current_phase} · ${latestWorkflow.steps?.length || 0} planned steps`}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-slate-600 py-3 bg-white/70 rounded-lg px-3 border border-emerald-200">
                    Run a natural-language command above to start your first autonomous workflow.
                  </div>
                )}
              </div>

              <div className="pt-2 mt-3 border-t border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{workflows.length} total workflows</span>
                <span className="os-pill-green px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  Inspect DAG
                </span>
              </div>
            </div>
          </div>

          {/* Center Column: Central Concentric-Ring Notification & Orchestration Hub */}
          <div className="flex flex-col gap-4 justify-between">
            <ConcentricHub
              statusData={statusData}
              isSubmitting={commandLoading}
              onOpenNotifications={() => onNavigate("notifications")}
              onOpenSecurity={() => onNavigate("security")}
            />

            {/* Pending Approval Action Box */}
            <div className="os-card p-4 bg-white">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  Pending Approvals ({pendingApprovals.length})
                </h3>
                <button
                  onClick={() => onNavigate("security")}
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  Policy Center
                </button>
              </div>

              {pendingApprovals.length === 0 ? (
                <div className="text-xs text-slate-500 py-2 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  No actions waiting for authorization.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pendingApprovals.slice(0, 2).map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg bg-amber-50/70 border border-amber-300 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900">{req.title}</div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-amber-300 shrink-0">
                          {req.risk_level}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700">{req.description}</p>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={actionBusyId === req.id}
                          onClick={async () => {
                            setActionBusyId(req.id);
                            try {
                              await onApprove(req.id);
                            } finally {
                              setActionBusyId(null);
                            }
                          }}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-xs font-bold text-white flex items-center justify-center gap-1 transition disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          disabled={actionBusyId === req.id}
                          onClick={async () => {
                            setActionBusyId(req.id);
                            try {
                              await onReject(req.id);
                            } finally {
                              setActionBusyId(null);
                            }
                          }}
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-red-50 border border-slate-300 text-xs font-bold text-slate-800 flex items-center justify-center gap-1 transition disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Module 2 + Module 4 */}
          <div className="flex flex-col gap-4">
            {/* Module 2: Financial Life Assistant */}
            <div
              onClick={() => onNavigate("finance")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onNavigate("finance")}
              className="os-card-mint os-card-interactive p-5 cursor-pointer flex-1 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white border border-emerald-300 flex items-center justify-center">
                      <Wallet className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        2. Financial Life Assistant
                      </h2>
                      <p className="text-[11px] text-slate-600">Mock spending & bill alerts</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-700" />
                </div>

                {finance ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-lg bg-white/90 border border-emerald-200">
                        <div className="text-[10px] font-semibold text-slate-500 uppercase">
                          Monthly Spend
                        </div>
                        <div className="text-base font-bold text-slate-900">
                          {formatLocalizedMoney(
                            finance.total_expenses,
                            finance.currency,
                            finance.currency_locale,
                            finance.decimals
                          )}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/90 border border-emerald-300">
                        <div className="text-[10px] font-semibold text-emerald-700 uppercase">
                          Potential Savings
                        </div>
                        <div className="text-base font-bold text-emerald-800">
                          {formatLocalizedMoney(
                            finance.potential_monthly_savings,
                            finance.currency,
                            finance.currency_locale,
                            finance.decimals
                          )}
                          /mo
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-slate-700">
                      {finance.upcoming_bills.length} upcoming bill(s) ·{" "}
                      {finance.unnecessary_subscriptions.length} flagged subscription(s)
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-2">Loading financial insights...</div>
                )}
              </div>

              <div className="pt-2 mt-3 border-t border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">
                  {finance ? `${finance.country_name} · ${finance.currency}` : "Analysis-only (Mock)"}
                </span>
                <span className="os-pill-green px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  View Finances
                </span>
              </div>
            </div>

            {/* Module 4: Personal Knowledge & Memory */}
            <div
              onClick={() => onNavigate("memory")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onNavigate("memory")}
              className="os-card-mint os-card-interactive p-5 cursor-pointer flex-1 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white border border-emerald-300 flex items-center justify-center">
                      <Brain className="w-5 h-5 text-emerald-700" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        4. Knowledge & Memory
                      </h2>
                      <p className="text-[11px] text-slate-600">Isolated semantic RAG store</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-700" />
                </div>

                <div className="space-y-1.5">
                  {memories.slice(0, 2).map((m) => (
                    <div
                      key={m.id}
                      className="px-2.5 py-1.5 rounded-lg bg-white/90 border border-emerald-200 text-xs"
                    >
                      <div className="font-semibold text-slate-900 truncate">{m.title}</div>
                      <div className="text-[11px] text-slate-600 truncate">{m.content}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 mt-3 border-t border-emerald-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{memories.length} indexed memories</span>
                <span className="os-pill-green px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  Search Memory
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Active Workflow Steps + Recent Agent Activity Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="os-card p-5 bg-white">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Active Workflow Progress</h3>
            {latestWorkflow && (
              <button
                onClick={() => onNavigate("execution")}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Full Execution Log
              </button>
            )}
          </div>
          {latestWorkflow?.steps && latestWorkflow.steps.length > 0 ? (
            <div className="space-y-2">
              {latestWorkflow.steps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {step.step_order}. {step.title}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {step.agent_code} · {step.risk_level}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                      step.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                        : step.status === "WAITING_FOR_APPROVAL"
                          ? "bg-amber-100 text-amber-900 border-amber-300"
                          : step.status === "FAILED" || step.status === "REJECTED"
                            ? "bg-red-100 text-red-900 border-red-300"
                            : "bg-slate-100 text-slate-700 border-slate-300"
                    }`}
                  >
                    {step.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-300 rounded-lg">
              No workflow executed yet in this session.
            </div>
          )}
        </div>

        <div className="os-card p-5 bg-white">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-600" />
              Recent Agent Activity Timeline
            </h3>
            <span className="text-[11px] text-slate-500">Real-time execution audit</span>
          </div>
          {executions.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-300 rounded-lg">
              Agent executions will appear here once a command is dispatched.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {executions.slice(0, 8).map((ex) => (
                <div
                  key={ex.id}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono text-emerald-700">{ex.agent_code}</span> · {ex.action}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">{ex.output_summary}</div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    {ex.duration_ms}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
