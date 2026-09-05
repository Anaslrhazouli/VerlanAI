"use client";

import { useCallback, useState } from "react";

import { ShareDialog } from "@/components/share-dialog";
import type { ShareCardInput } from "@/lib/share-card-layout";

export function ShareButton({ input }: { input: ShareCardInput }) {
  const [snapshot, setSnapshot] = useState<ShareCardInput | null>(null);
  const close = useCallback(() => setSnapshot(null), []);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setSnapshot({ ...input })}
        className="inline-flex min-h-11 items-center gap-1.5 px-2 font-mono text-[10px] tracking-[0.1em] text-ink transition-colors duration-[120ms] hover:text-brand"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 16V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2" /></svg>
        PARTAGER
      </button>
      {snapshot ? <ShareDialog input={snapshot} onClose={close} /> : null}
    </>
  );
}
