import React, { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import { api } from "../api/client";
import type { ApprovalRequestItem, AuditLogItem, PermissionRule } from "../types/os";

interface SecurityScreenProps {
  approvals: ApprovalRequestItem[];
  permissions: PermissionRule[];
  auditLogs: AuditLogItem[];
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const SecurityScreen: React.FC<SecurityScreenProps> = ({
  approvals,
  permissions,
  auditLogs,
  onApprove,
  onReject,
  onRefresh,
}) => {
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handlePolicyChange = async (id: string, nextPolicy: string) => {
    setPolicyError(null);
    try {
      await api.updatePermission(id, nextPolicy);
      await onRefresh();
    } catch (err) {
      setPolicyError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Security, Approvals & Audit Trail</h1>
        <p className="text-xs text-slate-600">
          Human-in-the-loop authorization gates, 3-tier risk enforcement, and immutable execution logs.
        </p>
      </div>

      <div className="os-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-4 h-4 text-amber-600" /> Authorization Requests ({approvals.length})
        </h2>
        {approvals.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">No approval requests recorded yet.</div>
        ) : (
          <div className="space-y-3">
            {approvals.map((req) => (
              <div
                key={req.id}
                className={`p-4 rounded-lg border-[1.5px] space-y-2.5 ${
                  req.status === "PENDING"
                    ? "bg-amber-50/70 border-slate-900"
                    : "bg-slate-50 border-slate-300"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">{req.title}</div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-900">
                      {req.risk_level} RISK
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#D8EEFE] border border-slate-900">
                      {req.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-700">{req.description}</p>
                <pre className="p-2.5 rounded bg-white border border-slate-300 text-[11px] font-mono overflow-x-auto max-h-40">
                  {JSON.stringify(req.proposed_payload, null, 2)}
                </pre>
                {req.status === "PENDING" && (
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await onApprove(req.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-4 py-1.5 rounded-lg bg-emerald-200 hover:bg-emerald-300 border border-slate-900 text-xs font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Resume Workflow
                    </button>
                    <button
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          await onReject(req.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-4 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-900 text-xs font-bold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-600" /> Reject Action
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="os-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700" /> Action Risk & Permission Policies
        </h2>
        {policyError && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-400 text-xs text-red-800">
            {policyError}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {permissions.map((p) => (
            <div
              key={p.id}
              className="p-3 rounded-lg border border-slate-300 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-mono font-bold text-slate-900">{p.action_scope}</div>
                <div className="text-[11px] text-slate-600">{p.description}</div>
                <span className="inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300">
                  {p.risk_level}
                </span>
              </div>
              <select
                value={p.policy}
                onChange={(e) => handlePolicyChange(p.id, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border-[1.5px] border-slate-900 text-xs font-semibold bg-white shrink-0"
              >
                <option value="AUTO_ALLOW" disabled={p.risk_level === "HIGH"}>
                  AUTO_ALLOW
                </option>
                <option value="REQUIRE_APPROVAL">REQUIRE_APPROVAL</option>
                <option value="DENY">DENY</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="os-card p-5 overflow-x-auto">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Security & Execution Audit Trail</h2>
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-900 text-slate-600 uppercase text-[10px]">
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Event</th>
              <th className="py-2 pr-3">Resource</th>
              <th className="py-2">Decision</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.map((log) => (
              <tr key={log.id} className="border-b border-slate-200">
                <td className="py-2 pr-3 font-mono text-[11px]">
                  {new Date(log.created_at).toLocaleTimeString()}
                </td>
                <td className="py-2 pr-3 font-mono font-semibold">{log.actor}</td>
                <td className="py-2 pr-3 font-semibold">{log.event_type}</td>
                <td className="py-2 pr-3 text-slate-600">{log.resource_type}</td>
                <td className="py-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 border border-slate-300 text-[10px] font-bold">
                    {log.decision}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
