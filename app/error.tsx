"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-xl content-center gap-6 px-5 py-12">
      <h1 className="font-display text-5xl uppercase">Un petit contretemps.</h1>
      <p className="text-muted">
        Cette page n’a pas pu être chargée. Réessaie dans un instant.
      </p>
      <button
        onClick={reset}
        className="min-h-11 bg-brand px-5 py-4 font-mono text-sm"
      >
        RÉESSAYER
      </button>
      <Link href="/" className="inline-flex min-h-11 items-center underline">
        Revenir à l’accueil
      </Link>
    </main>
  );
}
