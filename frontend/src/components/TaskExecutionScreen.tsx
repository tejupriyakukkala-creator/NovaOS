import React, { useState } from "react";
import { Cpu, RotateCcw, StopCircle } from "lucide-react";
import { api } from "../api/client";
import type { AgentExecutionItem, Workflow } from "../types/os";

interface TaskExecutionScreenProps {
  workflows: Workflow[];
  executions: AgentExecutionItem[];
  onRefresh: () => Promise<void>;
}

export const TaskExecutionScreen: React.FC<TaskExecutionScreenProps> = ({
  workflows,
  executions,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(workflows[0]?.id ?? null);
  const activeWf = workflows.find((w) => w.id === selectedId) ?? workflows[0] ?? null;

  const handleCancel = async (id: string) => {
    await api.cancelWorkflow(id);
    await onRefresh();
  };

  const handleRetry = async (id: string) => {
    await api.retryWorkflow(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Intelligent Task Execution & Agent Monitor</h1>
        <p className="text-xs text-slate-600">
          Inspect multi-agent execution plans, step dependencies, persisted checkpoints, and error recovery.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="os-card p-4 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">Workflows</h2>
          {workflows.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">No workflows created yet.</div>
          ) : (
            workflows.map((wf) => (
              <button
                key={wf.id}
                onClick={() => setSelectedId(wf.id)}
                className={`w-full text-left p-3 rounded-lg border-[1.5px] transition ${
                  activeWf?.id === wf.id
                    ? "bg-[#D8EEFE] border-slate-900 shadow-[2px_2px_0px_#0f172a]"
                    : "bg-white border-slate-200 hover:border-slate-900"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{wf.title}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-900 shrink-0">
                    {wf.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 truncate mt-1">{wf.command_text}</div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-2 os-card p-5 space-y-4">
          {activeWf ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{activeWf.title}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{activeWf.command_text}</p>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    ID: {activeWf.id} · Phase: {activeWf.current_phase} · Retries: {activeWf.retry_count}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {activeWf.status === "FAILED" && (
                    <button
                      onClick={() => handleRetry(activeWf.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-200 border border-slate-900 text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Retry
                    </button>
                  )}
                  {!["COMPLETED", "CANCELLED"].includes(activeWf.status) && (
                    <button
                      onClick={() => handleCancel(activeWf.id)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-900 text-xs font-bold flex items-center gap-1"
                    >
                      <StopCircle className="w-3.5 h-3.5 text-red-600" /> Cancel
                    </button>
                  )}
                </div>
              </div>

              {activeWf.result_summary && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border-[1.5px] border-emerald-400 text-xs text-emerald-950">
                  <span className="font-bold">Consolidated Report: </span>
                  {activeWf.result_summary}
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Execution Steps
                </h3>
                {(activeWf.steps || []).map((step) => (
                  <div key={step.id} className="p-3 rounded-lg border border-slate-300 bg-slate-50/70 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                        <Cpu className="w-3.5 h-3.5 text-emerald-700" />
                        Step {step.step_order}: {step.title}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#D8EEFE] border border-slate-900">
                          {step.agent_code}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-900">
                          {step.risk_level}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 border border-slate-900">
                          {step.status}
                        </span>
                      </div>
                    </div>
                    {step.depends_on_step && (
                      <div className="text-[11px] text-slate-500">
                        Depends on Step {step.depends_on_step}
                      </div>
                    )}
                    {step.error_message && (
                      <div className="text-[11px] text-red-700 font-medium">{step.error_message}</div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">Select a workflow to inspect steps.</div>
          )}
        </div>
      </div>

      <div className="os-card p-5 overflow-x-auto">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Agent Execution History</h2>
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-900 text-slate-600 uppercase text-[10px]">
              <th className="py-2 pr-3">Agent</th>
              <th className="py-2 pr-3">Phase</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Summary</th>
              <th className="py-2">Latency</th>
            </tr>
          </thead>
          <tbody>
            {executions.map((e) => (
              <tr key={e.id} className="border-b border-slate-200">
                <td className="py-2 pr-3 font-mono font-semibold text-emerald-800">{e.agent_code}</td>
                <td className="py-2 pr-3">{e.phase}</td>
                <td className="py-2 pr-3 font-mono">{e.action}</td>
                <td className="py-2 pr-3 font-semibold">{e.status}</td>
                <td className="py-2 pr-3 max-w-md truncate text-slate-600">{e.output_summary}</td>
                <td className="py-2 font-mono">{e.duration_ms}ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
