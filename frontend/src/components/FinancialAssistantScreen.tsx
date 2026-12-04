import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  DollarSign,
  Globe,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { api } from "../api/client";
import { DEFAULT_COUNTRIES, formatLocalizedMoney } from "../utils/currency";
import type { FinanceOverview, FinancialRecordItem } from "../types/os";

interface FinancialAssistantScreenProps {
  overview: FinanceOverview | null;
  records: FinancialRecordItem[];
  onRefresh: () => Promise<void>;
  onRunSpendingAudit: () => Promise<void>;
}

export const FinancialAssistantScreen: React.FC<FinancialAssistantScreenProps> = ({
  overview,
  records,
  onRefresh,
  onRunSpendingAudit,
}) => {
  const [countryBusy, setCountryBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState<string>("");
  const [newMerchant, setNewMerchant] = useState("");
  const [newCategory, setNewCategory] = useState("groceries");
  const [newType, setNewType] = useState<"expense" | "bill" | "subscription" | "income">("expense");
  const [newAmount, setNewAmount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  if (!overview) {
    return <div className="text-sm text-slate-500 p-6">Loading financial overview...</div>;
  }

  const fmt = (val: number) =>
    formatLocalizedMoney(val, overview.currency, overview.currency_locale, overview.decimals);

  const countries = overview.supported_countries?.length
    ? overview.supported_countries
    : DEFAULT_COUNTRIES;

  const categories = Object.entries(overview.by_category).sort((a, b) => b[1] - a[1]);

  const handleCountryChange = async (countryCode: string) => {
    setCountryBusy(true);
    try {
      await api.updateSettings({ country: countryCode });
      await onRefresh();
    } finally {
      setCountryBusy(false);
    }
  };

  const handleSaveAmount = async (id: string) => {
    const parsed = Number(editAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    await api.updateFinanceRecord(id, { amount: parsed });
    setEditingId(null);
    await onRefresh();
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = Number(newAmount);
    if (!newMerchant.trim() || !Number.isFinite(parsed) || parsed <= 0) {
      setFormError("Enter a valid merchant and positive amount.");
      return;
    }
    try {
      await api.createFinanceRecord({
        record_type: newType,
        merchant: newMerchant.trim(),
        category: newCategory,
        amount: parsed,
        is_recurring: newType === "subscription" || newType === "bill",
      });
      setNewMerchant("");
      setNewAmount("");
      await onRefresh();
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Financial Life Assistant</h1>
          <p className="text-xs text-slate-600">
            Amounts automatically adjust to your country ({overview.country_name} · {overview.currency}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D8EEFE] border-[1.5px] border-slate-900">
            <Globe className="w-4 h-4 text-slate-900" />
            <label htmlFor="country-currency-select" className="text-xs font-bold text-slate-900">
              Country:
            </label>
            <select
              id="country-currency-select"
              disabled={countryBusy}
              value={overview.country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="text-xs font-bold bg-white border border-slate-900 rounded px-2 py-1 focus:outline-none"
            >
              {countries.map((c) => (
                <option key={c.country_code} value={c.country_code}>
                  {c.country_name} ({c.currency} {c.symbol.trim()})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={onRunSpendingAudit}
            className="px-4 py-2 rounded-lg bg-emerald-200 hover:bg-emerald-300 border-[1.5px] border-slate-900 text-xs font-bold text-slate-900 shadow-[2px_2px_0px_#0f172a] flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Run AI Spending & Bill Audit
          </button>
        </div>
      </div>

      {/* Security & Mock Banner */}
      <div className="p-3.5 rounded-xl bg-[#D8EEFE] border-[1.5px] border-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-900">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div>
            <span className="font-bold">Security Boundary Active: </span>
            {overview.security_notice}
          </div>
        </div>
        <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded bg-white border border-slate-900">
          1 USD = {overview.exchange_rate_from_usd} {overview.currency}
        </span>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="os-card p-4">
          <div className="text-xs font-semibold text-slate-500">Mock Monthly Income</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{fmt(overview.total_income)}</div>
        </div>
        <div className="os-card p-4">
          <div className="text-xs font-semibold text-slate-500">Total Expenses & Bills</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{fmt(overview.total_expenses)}</div>
          <div className="text-[11px] text-slate-600 mt-1">
            {overview.budget_utilization_pct}% of {fmt(overview.monthly_budget_limit)} budget
          </div>
        </div>
        <div className="os-card p-4 bg-emerald-50">
          <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" /> Potential Savings
          </div>
          <div className="text-2xl font-bold text-emerald-900 mt-1">
            {fmt(overview.potential_monthly_savings)}/mo
          </div>
          <div className="text-[11px] text-emerald-800 mt-1">
            {overview.unnecessary_subscriptions.length} flagged subscription(s)
          </div>
        </div>
        <div className="os-card p-4">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <DollarSign className="w-3.5 h-3.5" /> Net Cashflow
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{fmt(overview.net_cashflow)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="os-card p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Spending by Category ({overview.currency})</h2>
          <div className="space-y-2.5">
            {categories.map(([cat, amount]) => {
              const pct =
                overview.total_expenses > 0
                  ? Math.min(100, (amount / overview.total_expenses) * 100)
                  : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="capitalize text-slate-800">{cat}</span>
                    <span className="font-mono text-slate-900">{fmt(amount)}</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full border border-slate-900 overflow-hidden">
                    <div className="h-full bg-emerald-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Agent Recommendations
            </h3>
            {overview.insights.map((insight, i) => (
              <div
                key={i}
                className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-slate-800"
              >
                {insight}
              </div>
            ))}
          </div>
        </div>

        <div className="os-card p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Upcoming Payment Deadlines (Mock)</h2>
          <div className="space-y-2">
            {overview.upcoming_bills.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-lg bg-amber-50 border border-amber-300 flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{b.merchant}</div>
                  <div className="text-[11px] text-slate-600">
                    Due {b.due_date ? new Date(b.due_date).toLocaleDateString() : "Soon"}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-slate-900">{fmt(b.amount)}</span>
              </div>
            ))}
          </div>

          <h2 className="text-sm font-bold text-slate-900 pt-2">Flagged Unnecessary Subscriptions</h2>
          <div className="space-y-2">
            {overview.unnecessary_subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-300 flex items-start justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                    {sub.merchant}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{sub.notes}</div>
                </div>
                <span className="font-mono text-xs font-bold text-slate-900">{fmt(sub.amount)}/mo</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Local Mock Record + Editable Ledger Table */}
      <div className="os-card p-5 space-y-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Mock Financial Ledger ({overview.currency})
          </h2>
          <span className="text-[11px] text-slate-600">
            Click edit on any row to adjust amount directly in {overview.currency}
          </span>
        </div>

        <form onSubmit={handleCreateRecord} className="flex flex-wrap gap-2 pb-3 border-b border-slate-200">
          <input
            type="text"
            value={newMerchant}
            onChange={(e) => setNewMerchant(e.target.value)}
            placeholder="Merchant / Description (Mock)"
            className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as "expense" | "bill" | "subscription" | "income")}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border-[1.5px] border-slate-900 bg-white"
          >
            <option value="expense">Expense</option>
            <option value="bill">Bill</option>
            <option value="subscription">Subscription</option>
            <option value="income">Income</option>
          </select>
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Category"
            className="w-28 px-2.5 py-1.5 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            placeholder={`Amount (${overview.currency_symbol.trim()})`}
            className="w-32 px-2.5 py-1.5 text-xs rounded-lg border-[1.5px] border-slate-900"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-[#D8EEFE] hover:bg-sky-200 border-[1.5px] border-slate-900 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add ({overview.currency})
          </button>
        </form>
        {formError && <div className="text-xs text-red-700">{formError}</div>}

        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-900 text-slate-600 uppercase text-[10px]">
              <th className="py-2 pr-3">Merchant</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Adjusted Amount ({overview.currency})</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} className="border-b border-slate-200">
                <td className="py-2 pr-3 font-semibold text-slate-900">{r.merchant}</td>
                <td className="py-2 pr-3 capitalize">{r.record_type}</td>
                <td className="py-2 pr-3 capitalize">{r.category}</td>
                <td className="py-2 pr-3 font-mono font-semibold">
                  {editingId === r.id ? (
                    <input
                      type="number"
                      step="0.01"
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="w-28 px-2 py-1 rounded border border-slate-900 font-mono text-xs"
                    />
                  ) : (
                    fmt(r.amount)
                  )}
                </td>
                <td className="py-2 pr-3">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-semibold">
                    {r.status}
                  </span>
                </td>
                <td className="py-2">
                  {editingId === r.id ? (
                    <button
                      onClick={() => handleSaveAmount(r.id)}
                      className="px-2 py-1 rounded bg-emerald-200 border border-slate-900 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Save
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingId(r.id);
                        setEditAmount(String(r.amount));
                      }}
                      className="p-1 rounded hover:bg-slate-100 text-slate-600"
                      title="Adjust amount"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
