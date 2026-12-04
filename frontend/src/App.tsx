import React, { useCallback, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "./api/client";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardScreen } from "./components/DashboardScreen";
import { FinancialAssistantScreen } from "./components/FinancialAssistantScreen";
import { MemoryCenterScreen } from "./components/MemoryCenterScreen";
import { NotificationsScreen } from "./components/NotificationsScreen";
import { PersonalManagerScreen } from "./components/PersonalManagerScreen";
import { SecurityScreen } from "./components/SecurityScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { Sidebar } from "./components/Sidebar";
import { TaskExecutionScreen } from "./components/TaskExecutionScreen";
import { TopBar } from "./components/TopBar";
import { WorkspaceDock } from "./components/WorkspaceDock";
import type {
  AgentExecutionItem,
  ApprovalRequestItem,
  AssistantStatusResponse,
  AuditLogItem,
  CalendarEventItem,
  FinanceOverview,
  FinancialRecordItem,
  MemoryRecordItem,
  NavScreen,
  NotificationItem,
  PermissionRule,
  TaskItem,
  User,
  Workflow,
} from "./types/os";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeScreen, setActiveScreen] = useState<NavScreen>("dashboard");

  const [statusData, setStatusData] = useState<AssistantStatusResponse | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [finance, setFinance] = useState<FinanceOverview | null>(null);
  const [finRecords, setFinRecords] = useState<FinancialRecordItem[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [executions, setExecutions] = useState<AgentExecutionItem[]>([]);
  const [memories, setMemories] = useState<MemoryRecordItem[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [commandLoading, setCommandLoading] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!getStoredToken()) return;
    const [
      statusRes,
      tasksRes,
      calRes,
      finOverviewRes,
      finExpRes,
      wfRes,
      execRes,
      memRes,
      appRes,
      notifRes,
      permRes,
      auditRes,
    ] = await Promise.all([
      api.getAssistantStatus(),
      api.getTasks(),
      api.getCalendar(),
      api.getFinanceOverview(),
      api.getFinanceExpenses(),
      api.getWorkflows(),
      api.getAgentExecutions(),
      api.getMemories(),
      api.getApprovals(),
      api.getNotifications(),
      api.getPermissions(),
      api.getAuditLogs(),
    ]);
    setStatusData(statusRes);
    setTasks(tasksRes.tasks);
    setCalendarEvents(calRes.events);
    setFinance(finOverviewRes);
    setFinRecords(finExpRes.records);
    setWorkflows(wfRes.workflows);
    setExecutions(execRes.executions);
    setMemories(memRes.memories);
    setApprovals(appRes.approvals);
    setNotifications(notifRes.notifications);
    setPermissions(permRes.permissions);
    setAuditLogs(auditRes.audit_logs);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshAll().catch(() => {});
    const timer = setInterval(() => {
      refreshAll().catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [user, refreshAll]);

  const handleExecuteCommand = async (command: string) => {
    setCommandLoading(true);
    setCommandError(null);
    setBannerMessage(null);
    try {
      const res = await api.runCommand(command);
      await refreshAll();
      if (res.workflow.status === "WAITING_FOR_APPROVAL") {
        setBannerMessage(
          `Workflow "${res.workflow.title}" paused for your approval on ${res.pending_approvals.length} protected action(s).`
        );
      } else if (res.workflow.status === "COMPLETED") {
        setBannerMessage(`Workflow "${res.workflow.title}" completed: ${res.workflow.result_summary}`);
      }
    } catch (err) {
      setCommandError((err as Error).message);
    } finally {
      setCommandLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    const res = await api.approveRequest(id, "Approved via NovaOS UI");
    await refreshAll();
    if (res.workflow.status === "COMPLETED") {
      setBannerMessage(`Workflow completed: ${res.workflow.result_summary}`);
    } else if (res.workflow.status === "WAITING_FOR_APPROVAL") {
      setBannerMessage("Action approved! Another protected step awaits your authorization.");
    }
  };

  const handleReject = async (id: string) => {
    await api.rejectRequest(id, "Rejected via NovaOS UI");
    await refreshAll();
    setBannerMessage("Approval request rejected and logged in audit trail.");
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout error if token expired
    }
    setStoredToken(null);
    setUser(null);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-semibold text-slate-700">
        Initializing NovaOS Secure Kernel...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  const unreadNotifications = statusData?.counts.unread_notifications ?? 0;
  const pendingApprovalsCount = statusData?.counts.waiting_approvals ?? 0;

  return (
    <div className="min-h-screen text-slate-900 flex flex-col md:flex-row">
      <Sidebar
        activeScreen={activeScreen}
        onNavigate={setActiveScreen}
        user={user}
        unreadNotifications={unreadNotifications}
        pendingApprovals={pendingApprovalsCount}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeScreen={activeScreen}
          user={user}
          notifications={notifications}
          unreadCount={unreadNotifications}
          pendingApprovalsCount={pendingApprovalsCount}
          onNavigate={setActiveScreen}
          onExecuteCommand={handleExecuteCommand}
          onRefresh={refreshAll}
          commandLoading={commandLoading}
        />

        <main className="flex-1 p-5 md:p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto space-y-5">
            {bannerMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-400 text-xs font-semibold text-emerald-950 flex items-center justify-between gap-3">
                <span>{bannerMessage}</span>
                <button
                  onClick={() => setBannerMessage(null)}
                  className="px-2.5 py-0.5 rounded bg-white border border-emerald-300 text-[11px]"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeScreen === "dashboard" && (
              <DashboardScreen
                user={user}
                statusData={statusData}
                tasks={tasks}
                finance={finance}
                workflows={workflows}
                memories={memories}
                approvals={approvals}
                executions={executions}
                onNavigate={setActiveScreen}
                onExecuteCommand={handleExecuteCommand}
                onApprove={handleApprove}
                onReject={handleReject}
                commandLoading={commandLoading}
                commandError={commandError}
              />
            )}

            {activeScreen === "personal" && (
              <PersonalManagerScreen
                tasks={tasks}
                calendarEvents={calendarEvents}
                onRefresh={refreshAll}
                onRunScheduleOptimization={async () => {
                  setActiveScreen("dashboard");
                  await handleExecuteCommand("Organize my schedule for tomorrow and detect conflicts.");
                }}
              />
            )}

            {activeScreen === "finance" && (
              <FinancialAssistantScreen
                overview={finance}
                records={finRecords}
                onRefresh={refreshAll}
                onRunSpendingAudit={async () => {
                  setActiveScreen("dashboard");
                  await handleExecuteCommand(
                    "Analyze my monthly expenses, identify unnecessary subscriptions, and remind me about pending bills."
                  );
                }}
              />
            )}

            {activeScreen === "execution" && (
              <TaskExecutionScreen workflows={workflows} executions={executions} onRefresh={refreshAll} />
            )}

            {activeScreen === "memory" && (
              <MemoryCenterScreen memories={memories} onRefresh={refreshAll} />
            )}

            {activeScreen === "notifications" && (
              <NotificationsScreen
                notifications={notifications}
                statusData={statusData}
                onRefresh={refreshAll}
                onNavigate={setActiveScreen}
              />
            )}

            {activeScreen === "security" && (
              <SecurityScreen
                approvals={approvals}
                permissions={permissions}
                auditLogs={auditLogs}
                onApprove={handleApprove}
                onReject={handleReject}
                onRefresh={refreshAll}
              />
            )}

            {activeScreen === "settings" && <SettingsScreen onRefreshAll={refreshAll} />}

            <WorkspaceDock activeScreen={activeScreen} onNavigate={setActiveScreen} />
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
