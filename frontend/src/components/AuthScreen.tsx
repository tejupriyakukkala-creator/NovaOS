import React, { useState } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { api, setStoredToken } from "../api/client";
import type { User } from "../types/os";
import { DEFAULT_COUNTRIES } from "../utils/currency";

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

const ShieldStarEmblem: React.FC<{ size?: number }> = ({ size = 84 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="shieldGrad" x1="25" y1="20" x2="95" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="55%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#34D399" />
      </linearGradient>
    </defs>

    {/* Subtle orbital node ring */}
    <circle cx="60" cy="60" r="48" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 3" />
    {[
      [60, 12],
      [102, 36],
      [102, 84],
      [60, 108],
      [18, 84],
      [18, 36],
    ].map(([cx, cy], i) => (
      <circle key={i} cx={cx} cy={cy} r="2.6" fill={i % 2 === 0 ? "#93C5FD" : "#6EE7B7"} />
    ))}

    {/* Shield outline */}
    <path
      d="M60 22 L90 34 V58 C90 79 76 93 60 100 C44 93 30 79 30 58 V34 L60 22 Z"
      fill="white"
      fillOpacity="0.9"
      stroke="url(#shieldGrad)"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />

    {/* Stylized sweeping N inside shield */}
    <path
      d="M44 76 L46 46 L52 46 L68 70 L71 45"
      stroke="url(#shieldGrad)"
      strokeWidth="5.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M38 77 C44 77 48 73 50 68"
      stroke="#60A5FA"
      strokeWidth="4"
      strokeLinecap="round"
    />

    {/* Green rising star accent at top-right */}
    <path
      d="M89 14 L93 24 L104 24 L95 30 L98 40 L89 34 L80 40 L83 30 L74 24 L85 24 Z"
      fill="#34D399"
    />
  </svg>
);

const HexMeshCorner: React.FC<{ side: "left" | "right" }> = ({ side }) => {
  const isLeft = side === "left";
  return (
    <svg
      viewBox="0 0 420 420"
      fill="none"
      className={`pointer-events-none absolute ${
        isLeft ? "bottom-0 left-0" : "top-0 right-0"
      } w-[320px] md:w-[440px] opacity-55`}
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={`hex-${side}`}
          width="60"
          height="52"
          patternUnits="userSpaceOnUse"
        >
          <polygon
            points="30,2 56,16 56,42 30,50 4,42 4,16"
            stroke={isLeft ? "#93C5FD" : "#6EE7B7"}
            strokeWidth="1"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="420" height="420" fill={`url(#hex-${side})`} opacity="0.6" />
      <circle cx={isLeft ? 90 : 320} cy={isLeft ? 300 : 120} r="4" fill={isLeft ? "#60A5FA" : "#34D399"} />
      <circle cx={isLeft ? 180 : 230} cy={isLeft ? 240 : 180} r="3" fill={isLeft ? "#38BDF8" : "#10B981"} />
      <circle cx={isLeft ? 150 : 280} cy={isLeft ? 350 : 90} r="3.5" fill={isLeft ? "#93C5FD" : "#6EE7B7"} />
      <line
        x1={isLeft ? 90 : 320}
        y1={isLeft ? 300 : 120}
        x2={isLeft ? 180 : 230}
        y2={isLeft ? 240 : 180}
        stroke={isLeft ? "#60A5FA" : "#34D399"}
        strokeWidth="1.2"
        strokeOpacity="0.6"
      />
    </svg>
  );
};

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("alex@novaos.demo");
  const [password, setPassword] = useState("DemoPass123!");
  const [fullName, setFullName] = useState("");
  const [country, setCountry] = useState("US");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email, password)
          : await api.register(email, fullName, password, country);
      setStoredToken(res.access_token);
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen relative overflow-hidden flex flex-col justify-between px-6 py-5"
      style={{
        backgroundColor: "#ffffff",
        backgroundImage:
          "radial-gradient(circle at 12% 85%, rgba(147, 197, 253, 0.28) 0%, transparent 45%), radial-gradient(circle at 88% 18%, rgba(110, 231, 183, 0.26) 0%, transparent 45%)",
      }}
    >
      {/* Background Hexagonal Network Meshes */}
      <HexMeshCorner side="left" />
      <HexMeshCorner side="right" />

      {/* Top-Left Brand Header (matching splash image) */}
      <header className="relative z-10 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <ShieldStarEmblem size={36} />
          <span className="text-lg font-medium tracking-tight">
            <span className="text-sky-500">Nova</span>{" "}
            <span className="text-emerald-500">OS</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === "login"
                ? "bg-sky-100 text-sky-900 border border-sky-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setEmail("");
              setPassword("");
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === "register"
                ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Create Account
          </button>
        </div>
      </header>

      {/* Main Content: Left Nova OS Hero Splash + Right Glassmorphic Auth Card */}
      <main className="relative z-10 max-w-6xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Hero Splash Backdrop */}
        <div className="lg:col-span-7 flex flex-col items-center text-center px-4">
          <div className="relative flex flex-col items-center">
            <ShieldStarEmblem size={108} />
            <h1 className="text-5xl sm:text-6xl font-normal tracking-tight mt-3">
              <span className="text-sky-400">Nova</span>{" "}
              <span className="text-emerald-400">OS</span>
            </h1>
            <p className="text-lg sm:text-2xl text-emerald-600 font-normal mt-3 max-w-xl leading-snug">
              A Secure, Autonomous Personal Assistant Operating System
            </p>
            {/* Subtle blue-to-mint arc underline from splash image */}
            <div className="mt-6 w-72 h-1.5 rounded-full bg-gradient-to-r from-sky-400 via-teal-300 to-emerald-400 opacity-75 blur-[0.3px]" />
          </div>
        </div>

        {/* Translucent Auth Card sitting cleanly over the Nova OS background */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-full max-w-md rounded-2xl bg-white/85 backdrop-blur-md border border-slate-200/90 shadow-xl p-6 sm:p-7">
            <div className="flex gap-2 mb-5 p-1 bg-[#E0F2FE] rounded-xl border border-sky-200">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-xs border border-sky-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setEmail("");
                  setPassword("");
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-xs border border-sky-200"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-300 text-xs text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white/95 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-emerald-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Country & Local Currency
                    </label>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white/95 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-emerald-200"
                    >
                      {DEFAULT_COUNTRIES.map((c) => (
                        <option key={c.country_code} value={c.country_code}>
                          {c.country_name} ({c.currency} {c.symbol.trim()})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@novaos.demo"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white/95 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white/95 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-600 hover:to-emerald-600 text-sm font-bold text-white shadow-sm disabled:opacity-60 flex items-center justify-center gap-2 transition"
              >
                <KeyRound className="w-4 h-4" />
                {loading
                  ? "Authenticating..."
                  : mode === "login"
                    ? "Unlock Assistant OS"
                    : "Create Isolated OS"}
              </button>
            </form>

            {mode === "login" && (
              <div className="mt-4 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("alex@novaos.demo");
                    setPassword("DemoPass123!");
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-[#E0F2FE]/80 hover:bg-sky-100 border border-sky-200 text-xs font-semibold text-sky-900 flex items-center justify-center gap-1.5 transition"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  Fill Demo Credentials (alex@novaos.demo)
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Tagline (matching splash image) */}
      <footer className="relative z-10 text-center text-xs sm:text-sm text-slate-500 pb-1">
        Empowering Your Privacy. Elevating Your Life.
      </footer>
    </div>
  );
};
