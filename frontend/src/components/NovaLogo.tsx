import React from "react";

interface NovaLogoProps {
  size?: number;
  showWordmark?: boolean;
  layout?: "vertical" | "horizontal";
  theme?: "light" | "dark";
  className?: string;
}

export const NovaLogo: React.FC<NovaLogoProps> = ({
  size = 40,
  showWordmark = true,
  layout = "vertical",
  theme = "light",
  className = "",
}) => {
  return (
    <div
      className={`inline-flex items-center justify-center ${
        layout === "vertical" ? "flex-col gap-1" : "flex-row gap-2.5"
      } ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="NOVA OS Logo"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="novaGradMain" x1="20" y1="15" x2="80" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="48%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="novaOrbitGrad" x1="10" y1="75" x2="90" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        <path
          d="M 18 68 C 8 55, 22 33, 52 20 C 74 11, 90 14, 88 26"
          stroke="url(#novaOrbitGrad)"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M 27 78 L 27 28 L 39 28 L 62 63 L 62 78 L 51 78 L 38 56 L 38 78 Z"
          fill="url(#novaGradMain)"
        />
        <rect x="62" y="34" width="11" height="44" rx="2" fill="url(#novaGradMain)" />
        <circle cx="67.5" cy="22.5" r="5.8" fill="#10B981" />
        <path
          d="M 88 26 C 91 39, 68 62, 41 75 C 24 83, 13 80, 14 69"
          stroke="url(#novaOrbitGrad)"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <circle cx="21" cy="57" r="4.5" fill="#2563EB" />
        <circle cx="80" cy="40" r="3.4" fill="#10B981" />
      </svg>

      {showWordmark && (
        <span className="font-bold tracking-[0.12em] leading-none text-xs select-none">
          <span className={theme === "light" ? "text-slate-900" : "text-white"}>NOVA</span>{" "}
          <span className={theme === "light" ? "text-sky-700" : "text-sky-400"}>OS</span>
        </span>
      )}
    </div>
  );
};
