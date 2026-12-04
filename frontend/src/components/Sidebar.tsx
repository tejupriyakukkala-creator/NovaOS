import React from "react";
import {
  Bell,
  Brain,
  CalendarCheck,
  Cpu,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import type { NavScreen, User } from "../types/os";
import { NovaLogo } from "./NovaLogo";

interface SidebarProps {
  activeScreen: NavScreen;
  onNavigate: (screen: NavScreen) => void;
  user: User;
  unreadNotifications: number;
  pendingApprovals: number;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: NavScreen; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "personal", label: "Personal Manager", icon: CalendarCheck },
  { id: "finance", label: "Financial Assistant", icon: Wallet },
  { id: "execution", label: "Task Execution", icon: Cpu },
  { id: "memory", label: "Memory Center", icon: Brain },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security & Policy", icon: ShieldCheck },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onNavigate,
  user,
  unreadNotifications,
  pendingApprovals,
  onLogout,
}) => {
  return (
    <aside className="w-full md:w-64 shrink-0 bg-[#CFE6FA] border-b md:border-b-0 md:border-r border-sky-300/80 flex flex-col justify-between">
      <div>
        <div className="px-5 py-5 flex items-center gap-3">
          <NovaLogo size={36} showWordmark={false} />
          <div>
            <div className="font-bold text-base tracking-wide text-slate-900 leading-none">
              NOVA <span className="text-sky-700 font-semibold">OS</span>
            </div>
            <div className="text-[11px] font-medium text-slate-600 mt-1">
              Personal Assistant OS
            </div>
          </div>
        </div>

        <nav className="px-3 pb-4 space-y-1" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.id;
            const badge =
              item.id === "notifications" && unreadNotifications > 0
                ? unreadNotifications
                : item.id === "security" && pendingApprovals > 0
                  ? pendingApprovals
                  : null;

            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition ${
                  isActive
                    ? "bg-gradient-to-r from-sky-300/80 to-sky-200 text-slate-900 font-semibold border border-sky-400/70 shadow-xs"
                    : "text-slate-700 hover:bg-sky-200/60 font-medium border border-transparent"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? "text-slate-900" : "text-slate-600"}`} />
                  {item.label}
                </span>
                {badge !== null && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-950 border border-emerald-400">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-sky-300/70 bg-sky-200/40">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">{user.full_name}</div>
            <div className="text-[11px] text-slate-600 truncate">{user.email}</div>
          </div>
          <button
            onClick={onLogout}
            title="Sign out"
            className="p-2 rounded-lg bg-white/80 hover:bg-white border border-sky-300 text-slate-700 hover:text-red-600 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
