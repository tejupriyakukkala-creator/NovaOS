import React, { useState } from "react";
import { Brain, Plus, Search, Trash2 } from "lucide-react";
import { api } from "../api/client";
import type { MemoryRecordItem, MemorySearchHit } from "../types/os";

interface MemoryCenterScreenProps {
  memories: MemoryRecordItem[];
  onRefresh: () => Promise<void>;
}

export const MemoryCenterScreen: React.FC<MemoryCenterScreenProps> = ({ memories, onRefresh }) => {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MemorySearchHit[] | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [memoryType, setMemoryType] = useState("preference");
  const [tagsText, setTagsText] = useState("preference");
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await api.searchMemories(query.trim());
    setSearchResults(res.results);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createMemory({
        title: title.trim(),
        content: content.trim(),
        memory_type: memoryType,
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setTitle("");
      setContent("");
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteMemory(id);
    if (searchResults) {
      setSearchResults(searchResults.filter((r) => r.memory_id !== id));
    }
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Personal Knowledge & Memory Center</h1>
        <p className="text-xs text-slate-600">
          PostgreSQL structured records + Qdrant semantic vector embeddings isolated strictly to your user ID.
        </p>
      </div>

      <div className="os-card p-5 space-y-3">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Semantic search across your memories (e.g., deep work schedule, subscriptions)..."
            className="flex-1 min-w-[220px] px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-200 hover:bg-emerald-300 border-[1.5px] border-slate-900 text-xs font-bold flex items-center gap-1.5"
          >
            <Search className="w-4 h-4" /> Semantic Search
          </button>
          {searchResults !== null && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchResults(null);
              }}
              className="px-3 py-2 rounded-lg bg-white border border-slate-900 text-xs font-semibold"
            >
              Clear
            </button>
          )}
        </form>

        {searchResults !== null && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-bold text-emerald-900">
              Vector Search Hits ({searchResults.length})
            </div>
            {searchResults.length === 0 ? (
              <div className="text-xs text-slate-500">No semantic matches found.</div>
            ) : (
              searchResults.map((hit) => (
                <div key={hit.memory_id} className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-xs">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{hit.title}</span>
                    <span className="font-mono text-emerald-800">score: {hit.score}</span>
                  </div>
                  <p className="text-slate-700 mt-1">{hit.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form onSubmit={handleCreate} className="os-card p-5 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-emerald-700" /> Store New Memory
          </h2>
          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-400 text-xs text-red-800">
              {error}
            </div>
          )}
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Memory title"
            className="w-full px-3 py-2 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <select
            value={memoryType}
            onChange={(e) => setMemoryType(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border-[1.5px] border-slate-900 bg-white"
          >
            <option value="preference">Preference</option>
            <option value="long_term">Long-Term Memory</option>
            <option value="decision">Decision History</option>
            <option value="conversational">Conversational Context</option>
            <option value="task_history">Task Execution History</option>
          </select>
          <textarea
            required
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Content (banking passwords, PINs, CVVs, and OTPs are automatically blocked)"
            className="w-full px-3 py-2 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Comma-separated tags"
            className="w-full px-3 py-2 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-[#D8EEFE] hover:bg-sky-200 border-[1.5px] border-slate-900 text-xs font-bold"
          >
            Save & Index in Vector DB
          </button>
        </form>

        <div className="lg:col-span-2 os-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Brain className="w-4 h-4 text-sky-700" /> Stored Memories ({memories.length})
          </h2>
          <div className="space-y-2.5">
            {memories.map((m) => (
              <div key={m.id} className="p-3.5 rounded-lg border border-slate-300 bg-slate-50/50 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{m.title}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#D8EEFE] border border-slate-900">
                        {m.memory_type}
                      </span>
                      {m.vector_indexed && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-900">
                          Qdrant Indexed
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(m.id)}
                    className="p-1.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-700"
                    title="Delete memory"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-700">{m.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
