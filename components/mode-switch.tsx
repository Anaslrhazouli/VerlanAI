import type { TranslateMode } from "@/lib/schemas/translate";

const MODES: Array<{ value: TranslateMode; label: string }> = [
  { value: "decode", label: "DÉCODE" },
  { value: "transform", label: "TRANSFORME" },
];

/**
 * Switch Decode / Transforme.
 * variant "inline" : segmente borde encre (ecran app).
 * variant "bar"    : deux onglets pleine largeur en tete de carte (landing).
 */
export function ModeSwitch({
  mode,
  onChange,
  disabled,
  variant = "inline",
}: {
  mode: TranslateMode;
  onChange: (mode: TranslateMode) => void;
  disabled?: boolean;
  variant?: "inline" | "bar";
}) {
  const isBar = variant === "bar";

  return (
    <div
      role="tablist"
      aria-label="Mode de traduction"
      className={isBar ? "flex border-b border-ink" : "inline-flex border border-ink"}
    >
      {MODES.map((entry, index) => {
        const active = entry.value === mode;
        return (
          <button
            key={entry.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            onClick={() => onChange(entry.value)}
            className={`min-h-11 font-mono tracking-[0.14em] transition-colors duration-[180ms] ${
              isBar
                ? `flex-1 px-4 py-4 text-xs ${index > 0 ? "border-l border-ink" : ""}`
                : "px-5 text-xs sm:px-6"
            } ${
              active
                ? "bg-ink text-paper"
                : "bg-transparent text-ink hover:bg-surface-2"
            }`}
          >
            {entry.label}
          </button>
        );
      })}
    </div>
  );
}
