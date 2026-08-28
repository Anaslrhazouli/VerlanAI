"use client";

import { useEffect, useRef, useState } from "react";

/** COPIER → COPIÉ ✓ pendant 2 s, puis retour (CLAUDE.md §22). */
export function CopyButton({ value, label = "COPIER" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard indisponible (permissions) : on n'affiche pas de faux succes.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-11 px-2 font-mono text-[10px] tracking-[0.1em] text-muted transition-colors duration-[120ms] hover:text-ink"
    >
      {copied ? "COPIÉ ✓" : label}
    </button>
  );
}
