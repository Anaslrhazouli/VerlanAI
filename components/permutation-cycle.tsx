"use client";

import { useEffect, useState } from "react";

/**
 * Dispositif signature « Permutation » (DESIGN.md §5) : mot, flèche, retourné.
 * Cycle toutes les 2,4 s ; fige sur la première paire si reduced motion.
 */
const PAIRS: Array<[string, string]> = [
  ["MERCI", "CIMER"],
  ["BIZARRE", "ZARBI"],
  ["LOURD", "RELOU"],
  ["FÊTE", "TEUF"],
];

export function PermutationCycle() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(
      () => setIndex((value) => (value + 1) % PAIRS.length),
      2400,
    );
    return () => clearInterval(timer);
  }, []);

  const [top, bottom] = PAIRS[index];

  return (
    <div
      className="grid justify-items-center gap-2.5 font-display uppercase leading-none text-ink"
      style={{ fontSize: "clamp(40px, 5vw, 66px)" }}
    >
      <div>{top}</div>
      <div aria-hidden="true" className="text-[0.52em]">
        ↓
      </div>
      <div>{bottom}</div>
    </div>
  );
}
