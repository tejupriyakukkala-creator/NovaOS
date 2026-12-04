import React, { useState } from "react";
import { Bell, ChevronRight, Search, ShieldAlert, Sparkles, X } from "lucide-react";
import { api } from "../api/client";
import type { NavScreen, NotificationItem, User } from "../types/os";

interface TopBarProps {
  activeScreen: NavScreen;
  user: User;
  notifications: NotificationItem[];
  unreadCount: number;
  pendingApprovalsCount: number;
  onNavigate: (screen: NavScreen) => void;
  onExecuteCommand: (command: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  commandLoading: boolean;
}

const SCREEN_LABELS: Record<NavScreen, string> = {
  dashboard: "Dashboard",
  personal: "Personal Manager",
  finance: "Financial Assistant",
  execution: "Task Execution",
  memory: "Memory Center",
  notifications: "Notifications",
  security: "Security & Policy",
  settings: "Settings",
};

export const TopBar: React.FC<TopBarProps> = ({
  activeScreen,
  user,
  notifications,
  unreadCount,
  pendingApprovalsCount,
  onNavigate,
  onExecuteCommand,
  onRefresh,
  commandLoading,
}) => {
  const [quickQuery, setQuickQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);

  const handleSearchCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuery.trim() || commandLoading) return;
    const cmd = quickQuery.trim();
    setQuickQuery("");
    await onExecuteCommand(cmd);
  };

  return (
    <header className="relative bg-white/95 backdrop-blur-md border-b border-slate-200 px-5 md:px-7 py-3 flex flex-wrap items-center justify-between gap-3 z-30">
      {/* Left: Breadcrumbs matching Panel 3 of NOVA OS Design */}
      <div className="flex items-center gap-2 text-xs">
        <span className="font-bold text-slate-900">NOVA OS</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="font-semibold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
          {SCREEN_LABELS[activeScreen]}
        </span>
      </div>

      {/* Center: Global Search & AI Command Bar */}
      <form onSubmit={handleSearchCommand} className="flex-1 max-w-md min-w-[220px]">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Global Search or AI Command..."
            className="w-full pl-8 pr-20 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-300 focus:outline-none focus:bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
          />
          <button
            type="submit"
            disabled={commandLoading || !quickQuery.trim()}
            className="absolute right-1 px-2.5 py-1 rounded-md bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-[11px] font-semibold text-emerald-900 flex items-center gap-1 disabled:opacity-40 transition"
          >
            <Sparkles className="w-3 h-3" /> Run
          </button>
        </div>
      </form>

      {/* Right: Notification Popover Trigger, Security Gate & User Avatar */}
      <div className="flex items-center gap-2 relative">
        <button
          onClick={() => onNavigate("security")}
          className="relative p-2 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-slate-700 transition"
          title="Security & Pending Approvals"
        >
          <ShieldAlert className="w-4 h-4" />
          {pendingApprovalsCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
              {pendingApprovalsCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setNotifOpen((prev) => !prev)}
          className="relative p-2 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-slate-700 transition"
          title="Notifications Panel"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => onNavigate("settings")}
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 transition"
          title="User Settings"
        >
          <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center">
            {user.full_name.slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden sm:inline text-xs font-semibold text-slate-800">
            {user.full_name.split(" ")[0]}
          </span>
        </button>

        {/* Floating Notifications Drawer (matching Panel 4 of Slide) */}
        {notifOpen && (
          <div className="absolute right-0 top-12 w-80 bg-white rounded-xl border border-slate-300 shadow-xl p-3 z-50 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-900">Notifications</span>
              <button
                onClick={() => setNotifOpen(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {notifications.slice(0, 4).map((n) => (
                <button
                  key={n.id}
                  onClick={async () => {
                    if (!n.is_read) {
                      await api.markNotificationRead(n.id);
                      await onRefresh();
                    }
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs transition ${
                    n.is_read
                      ? "bg-white border-slate-200 text-slate-600"
                      : "bg-sky-50 border-sky-200 text-slate-900"
                  }`}
                >
                  <div className="font-semibold truncate">{n.title}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{n.message}</div>
                </button>
              ))}
              {notifications.length === 0 && (
                <div className="text-xs text-slate-500 py-4 text-center">All caught up!</div>
              )}
            </div>
            <button
              onClick={() => {
                setNotifOpen(false);
                onNavigate("notifications");
              }}
              className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition"
            >
              Show all
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

