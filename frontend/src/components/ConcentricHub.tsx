import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock, ShieldAlert, Sparkles } from "lucide-react";
import type { AssistantStatusResponse } from "../types/os";

interface ConcentricHubProps {
  statusData: AssistantStatusResponse | null;
  isSubmitting?: boolean;
  onOpenNotifications: () => void;
  onOpenSecurity: () => void;
}

const STATE_STYLES: Record<
  string,
  { label: string; ringColor: string; bgAccent: string; textColor: string; pulse: boolean }
> = {
  IDLE: {
    label: "IDLE · READY",
    ringColor: "#22C55E",
    bgAccent: "#DCFCE7",
    textColor: "#166534",
    pulse: false,
  },
  CREATED: {
    label: "INITIALIZING",
    ringColor: "#0EA5E9",
    bgAccent: "#E0F2FE",
    textColor: "#075985",
    pulse: true,
  },
  ANALYZING: {
    label: "ANALYZING INTENT",
    ringColor: "#0EA5E9",
    bgAccent: "#E0F2FE",
    textColor: "#075985",
    pulse: true,
  },
  PLANNING: {
    label: "PLANNING DAG",
    ringColor: "#0EA5E9",
    bgAccent: "#E0F2FE",
    textColor: "#075985",
    pulse: true,
  },
  EXECUTING: {
    label: "EXECUTING AGENTS",
    ringColor: "#16A34A",
    bgAccent: "#DCFCE7",
    textColor: "#166534",
    pulse: true,
  },
  VERIFYING: {
    label: "VERIFYING OUTPUT",
    ringColor: "#16A34A",
    bgAccent: "#DCFCE7",
    textColor: "#166534",
    pulse: true,
  },
  WAITING_FOR_APPROVAL: {
    label: "AWAITING APPROVAL",
    ringColor: "#D97706",
    bgAccent: "#FEF3C7",
    textColor: "#92400E",
    pulse: true,
  },
  COMPLETED: {
    label: "COMPLETED",
    ringColor: "#16A34A",
    bgAccent: "#DCFCE7",
    textColor: "#166534",
    pulse: false,
  },
  FAILED: {
    label: "ATTENTION NEEDED",
    ringColor: "#DC2626",
    bgAccent: "#FEE2E2",
    textColor: "#991B1B",
    pulse: false,
  },
};

export const ConcentricHub: React.FC<ConcentricHubProps> = ({
  statusData,
  isSubmitting = false,
  onOpenNotifications,
  onOpenSecurity,
}) => {
  const effectiveState = isSubmitting ? "EXECUTING" : statusData?.hub_state || "IDLE";
  const style = STATE_STYLES[effectiveState] || STATE_STYLES.IDLE;
  const counts = statusData?.counts ?? {
    running_workflows: 0,
    waiting_approvals: 0,
    completed_workflows: 0,
    failed_workflows: 0,
    unread_notifications: 0,
  };
  const rings = statusData?.ring_notifications?.slice(0, 3) ?? [];

  return (
    <div className="os-card p-5 flex flex-col items-center justify-between bg-white relative overflow-hidden">
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-emerald-600" />
          Orchestration Hub
        </span>
        <span
          className="text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-900"
          style={{ backgroundColor: style.bgAccent, color: style.textColor }}
        >
          {style.label}
        </span>
      </div>

      {/* Concentric Rings SVG */}
      <div className="relative w-60 h-60 flex items-center justify-center my-2">
        <svg viewBox="0 0 240 240" className="w-full h-full">
          <circle
            cx="120"
            cy="120"
            r="108"
            fill="none"
            stroke="#BBF7D0"
            strokeWidth="2"
            strokeDasharray="10 6"
            className={style.pulse ? "animate-ring-slow" : ""}
          />
          <circle
            cx="120"
            cy="120"
            r="92"
            fill="none"
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeDasharray="240 40"
            className="animate-ring-reverse"
          />
          <circle
            cx="120"
            cy="120"
            r="76"
            fill="none"
            stroke={style.ringColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="340 140"
            className={style.pulse ? "animate-ring-slow" : ""}
          />
          <circle cx="120" cy="120" r="60" fill="#F0FDF4" stroke="#86EFAC" strokeWidth="1.5" />

          {rings.map((n, idx) => {
            const angle = (idx * 120 - 60) * (Math.PI / 180);
            const x = 120 + 92 * Math.cos(angle);
            const y = 120 + 92 * Math.sin(angle);
            return (
              <circle
                key={n.id}
                cx={x}
                cy={y}
                r="5"
                fill={n.severity === "high" ? "#F59E0B" : "#22C55E"}
                stroke="#0F172A"
                strokeWidth="1.5"
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
          <div
            className={`w-10 h-10 rounded-full border-[1.5px] border-slate-900 flex items-center justify-center mb-1 ${
              style.pulse ? "animate-pulse" : ""
            }`}
            style={{ backgroundColor: style.bgAccent }}
          >
            {effectiveState === "WAITING_FOR_APPROVAL" ? (
              <ShieldAlert className="w-5 h-5 text-amber-700" />
            ) : effectiveState === "FAILED" ? (
              <AlertTriangle className="w-5 h-5 text-red-700" />
            ) : effectiveState === "COMPLETED" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            ) : (
              <Sparkles className="w-5 h-5 text-emerald-700" />
            )}
          </div>
          <div className="text-[11px] font-bold tracking-wide text-slate-900 uppercase">
            NovaOS Core
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            {counts.unread_notifications} unread alerts
          </div>
        </div>
      </div>

      {/* Live Ring Feed Preview */}
      <div className="w-full space-y-1.5 mt-1">
        {rings.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-2 border border-dashed border-slate-300 rounded-lg">
            No active notifications in ring
          </div>
        ) : (
          rings.map((item) => (
            <button
              key={item.id}
              onClick={onOpenNotifications}
              className="w-full text-left px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-emerald-50/60 transition flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-slate-800 truncate">{item.title}</span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  item.severity === "high" ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
            </button>
          ))
        )}
      </div>

      {/* Live Metrics Footer */}
      <div className="w-full grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200 text-center">
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-1.5 px-1">
          <div className="text-sm font-bold text-emerald-900">{counts.completed_workflows}</div>
          <div className="text-[10px] font-medium text-emerald-700">Completed</div>
        </div>
        <button
          onClick={onOpenSecurity}
          className="rounded-lg bg-amber-50 border border-amber-300 py-1.5 px-1 hover:bg-amber-100 transition"
        >
          <div className="text-sm font-bold text-amber-900">{counts.waiting_approvals}</div>
          <div className="text-[10px] font-medium text-amber-800 flex items-center justify-center gap-0.5">
            <Clock className="w-2.5 h-2.5" /> Approvals
          </div>
        </button>
        <div className="rounded-lg bg-sky-50 border border-sky-200 py-1.5 px-1">
          <div className="text-sm font-bold text-sky-900">{counts.running_workflows}</div>
          <div className="text-[10px] font-medium text-sky-800">Running</div>
        </div>
      </div>
    </div>
  );
};
