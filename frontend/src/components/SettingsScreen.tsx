import React, { useEffect, useState } from "react";
import { RefreshCw, Save, Settings } from "lucide-react";
import { api } from "../api/client";
import type { CountryCurrencyOption } from "../types/os";
import { DEFAULT_COUNTRIES } from "../utils/currency";

interface SettingsScreenProps {
  onRefreshAll: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onRefreshAll }) => {
  const [fullName, setFullName] = useState("");
  const [country, setCountry] = useState("US");
  const [currency, setCurrency] = useState("USD");
  const [model, setModel] = useState("llama-3.3-70b-versatile");
  const [mediumPolicy, setMediumPolicy] = useState("REQUIRE_APPROVAL");
  const [focusHours, setFocusHours] = useState("09:00-12:00");
  const [budgetLimit, setBudgetLimit] = useState("2500");
  const [models, setModels] = useState<Array<{ id: string; label: string }>>([]);
  const [countries, setCountries] = useState<CountryCurrencyOption[]>([]);
  const [groqConfigured, setGroqConfigured] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadSettings = async () => {
    const data = await api.getSettings();
    setFullName(data.user.full_name);
    setCountry(data.preferences.country || "US");
    setCurrency(data.preferences.currency || "USD");
    setModel(data.preferences.preferred_llm_model || "llama-3.3-70b-versatile");
    setMediumPolicy(data.preferences.medium_risk_policy || "REQUIRE_APPROVAL");
    setFocusHours(data.preferences.focus_hours || "09:00-12:00");
    setBudgetLimit(data.preferences.monthly_budget_limit || "2500");
    setModels(data.available_models);
    setCountries(data.supported_countries || []);
    setGroqConfigured(data.groq_api_configured);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await api.updateSettings({
      full_name: fullName,
      country,
      preferred_llm_model: model,
      medium_risk_policy: mediumPolicy,
      focus_hours: focusHours,
      monthly_budget_limit: budgetLimit,
    });
    await loadSettings();
    await onRefreshAll();
    setSavedMsg("Settings & country currency adjustments saved.");
  };

  const countryList = countries.length ? countries : DEFAULT_COUNTRIES;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">User Settings & Model Configuration</h1>
        <p className="text-xs text-slate-600">
          Configure your country/currency localization, Groq LLM models, and security approval policies.
        </p>
      </div>

      <form onSubmit={handleSave} className="os-card p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-700" /> System Preferences
          </span>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D8EEFE] border border-slate-900">
            {groqConfigured ? "Groq API Key Detected" : "Mock Fallback Active (No Key Set)"}
          </span>
        </div>

        {savedMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-100 border border-emerald-500 text-xs font-semibold text-emerald-900">
            {savedMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">Full Name</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Country & Currency Region (Adjusts all financial amounts & budget automatically)
          </label>
          <select
            value={country}
            onChange={async (e) => {
              const nextCountry = e.target.value;
              setCountry(nextCountry);
              await api.updateSettings({ country: nextCountry });
              await loadSettings();
              await onRefreshAll();
              setSavedMsg(`Adjusted amounts and budget for ${nextCountry}.`);
            }}
            className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900 bg-white"
          >
            {countryList.map((c) => (
              <option key={c.country_code} value={c.country_code}>
                {c.country_name} ({c.currency} {c.symbol.trim()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Configurable LLM Engine (Groq / Local Fallback)
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900 bg-white"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-800 mb-1">
            Medium-Risk Action Policy (e.g. Schedule Modifications)
          </label>
          <select
            value={mediumPolicy}
            onChange={(e) => setMediumPolicy(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900 bg-white"
          >
            <option value="REQUIRE_APPROVAL">REQUIRE_APPROVAL (Recommended)</option>
            <option value="AUTO_ALLOW">AUTO_ALLOW</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">Deep Focus Hours</label>
            <input
              type="text"
              value={focusHours}
              onChange={(e) => setFocusHours(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Monthly Budget Limit ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border-[1.5px] border-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-emerald-200 hover:bg-emerald-300 border-[1.5px] border-slate-900 text-xs font-bold shadow-[2px_2px_0px_#0f172a] flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" /> Save Preferences
          </button>
          <button
            type="button"
            onClick={async () => {
              await api.resetDemo();
              await onRefreshAll();
              setSavedMsg("Demo workspace state verified.");
            }}
            className="px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 border-[1.5px] border-slate-900 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" /> Verify Demo Data
          </button>
        </div>
      </form>
    </div>
  );
};
