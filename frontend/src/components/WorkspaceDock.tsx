import React from "react";
import {
  Bell,
  Brain,
  CalendarCheck,
  Cpu,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import type { NavScreen } from "../types/os";

interface WorkspaceDockProps {
  activeScreen: NavScreen;
  onNavigate: (screen: NavScreen) => void;
}

const DOCK_ITEMS: Array<{
  id: NavScreen;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, accent: "bg-sky-100 text-sky-700 border-sky-300" },
  { id: "personal", label: "Personal", icon: CalendarCheck, accent: "bg-blue-100 text-blue-700 border-blue-300" },
  { id: "finance", label: "Finance", icon: Wallet, accent: "bg-emerald-100 text-emerald-700 border-emerald-300" },
  { id: "execution", label: "Agents", icon: Cpu, accent: "bg-teal-100 text-teal-700 border-teal-300" },
  { id: "memory", label: "Memory", icon: Brain, accent: "bg-indigo-100 text-indigo-700 border-indigo-300" },
  { id: "notifications", label: "Alerts", icon: Bell, accent: "bg-amber-100 text-amber-700 border-amber-300" },
  { id: "security", label: "Security", icon: ShieldCheck, accent: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  { id: "settings", label: "Settings", icon: Settings, accent: "bg-slate-100 text-slate-700 border-slate-300" },
];

export const WorkspaceDock: React.FC<WorkspaceDockProps> = ({ activeScreen, onNavigate }) => {
  return (
    <div className="flex justify-center pt-2 pb-1">
      <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#D8EEFE]/80 backdrop-blur-md border border-sky-300 shadow-sm">
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className={`p-2 rounded-xl border transition ${
                isActive
                  ? `${item.accent} ring-2 ring-slate-900 scale-105`
                  : "bg-white/90 border-slate-200 text-slate-600 hover:scale-105 hover:border-sky-400"
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

