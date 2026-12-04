import React from "react";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "../api/client";
import { ConcentricHub } from "./ConcentricHub";
import type { AssistantStatusResponse, NavScreen, NotificationItem } from "../types/os";

interface NotificationsScreenProps {
  notifications: NotificationItem[];
  statusData: AssistantStatusResponse | null;
  onRefresh: () => Promise<void>;
  onNavigate: (screen: NavScreen) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  notifications,
  statusData,
  onRefresh,
  onNavigate,
}) => {
  const handleMarkRead = async (id: string) => {
    await api.markNotificationRead(id);
    await onRefresh();
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Central Notifications & Alerts</h1>
          <p className="text-xs text-slate-600">
            Real-time workflow updates, approval alerts, and proactive reminders connected to the Orchestration Hub.
          </p>
        </div>
        <button
          onClick={handleMarkAll}
          className="px-4 py-2 rounded-lg bg-[#D8EEFE] hover:bg-sky-200 border-[1.5px] border-slate-900 text-xs font-bold flex items-center gap-1.5"
        >
          <CheckCheck className="w-4 h-4" /> Mark All Read
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <ConcentricHub
          statusData={statusData}
          onOpenNotifications={() => {}}
          onOpenSecurity={() => onNavigate("security")}
        />

        <div className="lg:col-span-2 os-card p-5 space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2">
            <Bell className="w-4 h-4 text-emerald-700" /> Event Stream ({notifications.length})
          </h2>
          {notifications.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center">No notifications recorded.</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                  n.is_read ? "bg-white border-slate-200" : "bg-emerald-50/70 border-slate-900"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white border border-slate-300">
                      {n.category}
                    </span>
                    {!n.is_read && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500" title="Unread" />
                    )}
                  </div>
                  <p className="text-xs text-slate-700">{n.message}</p>
                  <div className="text-[10px] font-mono text-slate-500">
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded bg-white border border-slate-900 hover:bg-emerald-100 shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
