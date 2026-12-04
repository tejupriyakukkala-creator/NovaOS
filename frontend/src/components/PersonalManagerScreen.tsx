import React, { useState } from "react";
import { Calendar, CheckCircle2, Plus, Sparkles, Trash2 } from "lucide-react";
import { api } from "../api/client";
import type { CalendarEventItem, TaskItem } from "../types/os";

interface PersonalManagerScreenProps {
  tasks: TaskItem[];
  calendarEvents: CalendarEventItem[];
  onRefresh: () => Promise<void>;
  onRunScheduleOptimization: () => Promise<void>;
}

export const PersonalManagerScreen: React.FC<PersonalManagerScreenProps> = ({
  tasks,
  calendarEvents,
  onRefresh,
  onRunScheduleOptimization,
}) => {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");
  const [category, setCategory] = useState("personal");
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);

  const filteredTasks = tasks.filter((t) => (filter === "all" ? true : t.status === filter));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.createTask({ title: title.trim(), priority, category });
      setTitle("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (task: TaskItem) => {
    const next = task.status === "completed" ? "pending" : "completed";
    await api.updateTask(task.id, { status: next });
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    await api.deleteTask(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Personal Life Manager</h1>
          <p className="text-xs text-slate-600">
            Manage daily responsibilities, monitor deadlines, and optimize mock calendar conflicts.
          </p>
        </div>
        <button
          onClick={onRunScheduleOptimization}
          className="px-4 py-2 rounded-lg bg-emerald-200 hover:bg-emerald-300 border-[1.5px] border-slate-900 text-xs font-bold text-slate-900 shadow-[2px_2px_0px_#0f172a] flex items-center gap-1.5"
        >
          <Sparkles className="w-4 h-4" />
          Optimize Schedule with AI
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 os-card p-5 space-y-4">
          <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add new task or responsibility..."
              className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high" | "urgent")}
              className="px-3 py-2 text-xs font-semibold rounded-lg border-[1.5px] border-slate-900 bg-white"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-lg border-[1.5px] border-slate-900 bg-white"
            >
              <option value="personal">Personal</option>
              <option value="work">Work</option>
              <option value="finance">Finance</option>
              <option value="travel">Travel</option>
            </select>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="px-4 py-2 rounded-lg bg-[#D8EEFE] hover:bg-sky-200 border-[1.5px] border-slate-900 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          </form>

          <div className="flex gap-2 border-b border-slate-200 pb-3">
            {["all", "pending", "in_progress", "completed"].map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  filter === s
                    ? "bg-emerald-200 border-slate-900 text-slate-900"
                    : "bg-white border-slate-300 text-slate-600"
                }`}
              >
                {s.replace("_", " ")}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredTasks.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">No tasks match this filter.</div>
            ) : (
              filteredTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-lg border border-slate-300 hover:border-slate-900 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      onClick={() => handleToggle(t)}
                      className={`mt-0.5 w-5 h-5 rounded border-[1.5px] border-slate-900 flex items-center justify-center shrink-0 ${
                        t.status === "completed" ? "bg-emerald-300" : "bg-white"
                      }`}
                    >
                      {t.status === "completed" && <CheckCircle2 className="w-3.5 h-3.5 text-slate-900" />}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold ${
                          t.status === "completed" ? "line-through text-slate-400" : "text-slate-900"
                        }`}
                      >
                        {t.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t.category} · {t.priority}
                        {t.scheduled_start &&
                          ` · Scheduled: ${new Date(t.scheduled_start).toLocaleString()}`}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(t.id)}
                    className="p-1.5 rounded-md hover:bg-red-50 text-slate-500 hover:text-red-700"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="os-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-sky-700" />
              Schedule & Calendar
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#D8EEFE] border border-slate-900">
              MOCK ADAPTER
            </span>
          </div>
          <div className="space-y-2.5">
            {calendarEvents.map((ev) => (
              <div key={ev.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-bold text-slate-900">{ev.title}</div>
                <div className="text-[11px] font-mono text-slate-700">
                  {new Date(ev.start_time).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  –{" "}
                  {new Date(ev.end_time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ev.location} · {ev.is_flexible ? "Flexible" : "Fixed"}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
