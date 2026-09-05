"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import { HistoryList } from "@/components/history-list";
import { ModeSwitch } from "@/components/mode-switch";
import { ResultPanel } from "@/components/result-panel";
import { MAX_INPUT_CHARS } from "@/lib/constants";
import { translateWithPatterns } from "@/lib/patterns/engine";
import {
  quotaCounterLabel,
  quotaResetCopy,
  type UsageStatus,
} from "@/lib/quota";
import { formatRetryDelay } from "@/lib/retry-delay";
import type {
  Intensity,
  LocaleHint,
  TranslateMode,
  TranslationResult,
} from "@/lib/schemas/translate";

const LOCALES: Array<{ value: LocaleHint; label: string }> = [
  { value: "auto", label: "AUTO" },
  { value: "dz", label: "DZ" },
  { value: "ma", label: "MA" },
  { value: "tn", label: "TN" },
  { value: "fr", label: "FR" },
];

const INTENSITIES: Array<{ value: Intensity; label: string }> = [
  { value: "familier", label: "FAMILIER" },
  { value: "argot", label: "ARGOT" },
  { value: "street", label: "STREET" },
];

const SAMPLES: Record<TranslateMode, string[]> = {
  decode: [
    "wsh reuf ce bail est chelou",
    "za3ma tu vas pas venir ?",
    "j'ai la khadma demain",
    "cimer reuf, la teuf était grave zarbi",
  ],
  transform: [
    "Merci mon frère, cette soirée était vraiment bizarre.",
    "Salut, tu es tranquille maintenant ?",
    "Apparemment ce travail est pénible.",
    "Cette histoire est louche, mon pote.",
  ],
};

const PLACEHOLDERS: Record<TranslateMode, string> = {
  decode: "Ex. wsh reuf za3ma tu vas tej la khadma mtn ?",
  transform: "Ex. Merci mon frère, cette soirée était vraiment bizarre.",
};

const ERRORS = {
  invalid: "Vérifie ton texte et réessaie.",
  upstream: "La traduction n'a pas pu être générée. Réessaie.",
  timeout: "La réponse prend trop de temps. Réessaie.",
  auth: "Ta session a expiré. Reconnecte-toi.",
} as const;

const TIMEOUT_MS = 60_000;

export type HistoryEntry = {
  id: string | null;
  input: string;
  output: string;
  at: string;
  vote?: 1 | -1 | null;
};

function Chip({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`min-h-11 border px-3 font-mono text-[10px] tracking-[0.1em] transition-colors duration-[120ms] ${
        active
          ? "border-ink bg-ink text-paper"
          : "border-line text-muted hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function Translator({
  variant,
  isAuthenticated = false,
  initialUsage = null,
  initialHistory = [],
  initialHistoryEnabled = false,
  initialExplanationsEnabled = false,
}: {
  variant: "landing" | "app";
  /** Faux => mode démo local par patterns, aucun appel réseau ni IA. */
  isAuthenticated?: boolean;
  initialUsage?: UsageStatus | null;
  /** Historique lu en base pour un compte connecté ; vide en mode démo. */
  initialHistory?: HistoryEntry[];
  initialHistoryEnabled?: boolean;
  initialExplanationsEnabled?: boolean;
}) {
  const isApp = variant === "app";
  const textareaId = useId();
  const router = useRouter();

  const [mode, setMode] = useState<TranslateMode>("decode");
  const [text, setText] = useState("");
  const [localeHint, setLocaleHint] = useState<LocaleHint>("auto");
  const [intensity, setIntensity] = useState<Intensity>("argot");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [analysedText, setAnalysedText] = useState("");
  const [resultIsDemo, setResultIsDemo] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>(initialHistory);
  const [usage, setUsage] = useState(initialUsage);
  const [historyEnabled, setHistoryEnabled] = useState(initialHistoryEnabled);
  const [explanationsEnabled, setExplanationsEnabled] = useState(
    initialExplanationsEnabled,
  );
  const [quotaReached, setQuotaReached] = useState(false);
  const [translationId, setTranslationId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const decode = mode === "decode";
  const count = text.length;
  const tooLong = count > MAX_INPUT_CHARS;
  const canSubmit = !loading && text.trim().length > 0 && !tooLong;

  function switchMode(next: TranslateMode) {
    if (next === mode) return;
    setMode(next);
    setResult(null);
    setError(null);
    setNotice(null);
  }

  function remember(input: string, output: string, id: string | null = null) {
    setHistory((entries) =>
      [
        {
          id,
          input,
          output,
          at: new Intl.DateTimeFormat("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date()),
        },
        ...entries,
      ].slice(0, 10),
    );
  }

  async function submit() {
    if (!canSubmit) return;

    setError(null);
    setNotice(null);

    const payload = decode
      ? { mode, text, localeHint }
      : { mode, text, localeHint, intensity };

    // Visiteur non connecté : dictionnaire local, dans le navigateur.
    // Aucun appel réseau, aucun token OpenAI consommé.
    if (!isAuthenticated) {
      const demo = translateWithPatterns(payload);
      setResult(demo);
      setAnalysedText(text);
      setResultIsDemo(true);
      // Aucun id : le mode démo n'écrit rien en base, donc rien à noter.
      setTranslationId(null);
      remember(text, demo.result);
      return;
    }

    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (response.status === 400) {
        setError(ERRORS.invalid);
        return;
      }
      if (response.status === 401) {
        setError(ERRORS.auth);
        return;
      }
      if (response.status === 429) {
        const body = await response.json().catch(() => null);
        if (body?.error === "QUOTA_EXCEEDED") {
          setQuotaReached(true);
          if (body?.used != null)
            setUsage({
              used: body.used,
              quota: body.quota,
              period: body.period,
            });
          router.refresh();
        } else {
          setNotice(
            `Trop de demandes depuis ta connexion. Réessaie dans ${formatRetryDelay(Number(response.headers.get("Retry-After")))}. Ton quota n'a pas été débité.`,
          );
        }
        return;
      }
      if (response.status === 503) {
        setNotice(
          "Le service est temporairement indisponible. Réessaie dans une minute. Ton quota n'a pas été débité.",
        );
        return;
      }
      if (!response.ok) {
        setError(ERRORS.upstream);
        return;
      }

      const data = (await response.json()) as TranslationResult & {
        translationId?: string | null;
        historyEnabled?: boolean;
        explanationsEnabled?: boolean;
        usage?: UsageStatus;
      };
      setResult(data);
      setAnalysedText(text);
      setResultIsDemo(false);
      setTranslationId(data.translationId ?? null);
      if (data.usage) setUsage(data.usage);
      setHistoryEnabled(data.historyEnabled === true);
      setExplanationsEnabled(data.explanationsEnabled === true);
      if (data.historyEnabled)
        remember(text, data.result, data.translationId ?? null);
      // Le compteur de l'en-tete est rendu cote serveur : sans ce refresh il
      // resterait fige sur la valeur du chargement de page.
      router.refresh();
    } catch {
      setError(controller.signal.aborted ? ERRORS.timeout : ERRORS.upstream);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void submit();
    }
  }

  const ctaLabel = loading
    ? decode
      ? "DÉCODAGE…"
      : "TRANSFORMATION…"
    : decode
      ? "DÉCODER"
      : "TRANSFORMER";

  const inputLabel = decode ? "Phrase à décoder" : "Phrase à transformer";

  const localeChips = (
    <div
      role="group"
      aria-label="Origine — indice linguistique, pas une affirmation d'identité"
      className="flex flex-wrap gap-2"
    >
      {LOCALES.map((locale) => (
        <Chip
          key={locale.value}
          active={localeHint === locale.value}
          disabled={loading}
          onClick={() => setLocaleHint(locale.value)}
        >
          {locale.label}
        </Chip>
      ))}
    </div>
  );

  const intensityChips = !decode ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[10px] tracking-[0.12em] text-muted">
        INTENSITÉ
      </span>
      <div role="group" aria-label="Intensité" className="flex flex-wrap gap-2">
        {INTENSITIES.map((entry) => (
          <Chip
            key={entry.value}
            active={intensity === entry.value}
            disabled={loading}
            onClick={() => setIntensity(entry.value)}
          >
            {entry.label}
          </Chip>
        ))}
      </div>
    </div>
  ) : null;

  const counter = (
    <span className={tooLong ? "text-error" : undefined}>
      {count} / {MAX_INPUT_CHARS}
    </span>
  );

  const statusRegion = (
    <div aria-live="polite">
      {loading ? (
        <p className="font-mono text-[11px] tracking-[0.12em] text-muted">
          {decode ? "DÉCODAGE EN COURS…" : "TRANSFORMATION EN COURS…"}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="border border-error px-4 py-3 text-[15px] text-error"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="border border-line bg-surface px-4 py-3 text-[15px] text-body"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );

  /* Bandeau non negociable : un resultat par patterns ne doit jamais pouvoir
     etre pris pour une reponse IA (CLAUDE.md §24). */
  const demoBanner = !isAuthenticated ? (
    <div className="grid gap-2 border border-ink bg-surface-2 p-4">
      <p className="font-mono text-[10px] tracking-[0.12em] text-ink">
        MODE DÉMO · DICTIONNAIRE LOCAL, SANS IA
      </p>
      <p className="text-[14px] leading-normal text-body">
        Substitution mot à mot. L&rsquo;analyse contextuelle par IA — le sens
        réel selon la phrase — demande un compte.
      </p>
      <a
        href="/signup"
        className="mt-1 inline-flex min-h-11 items-center justify-self-start bg-brand px-5 py-3 font-mono text-[11px] font-bold tracking-[0.14em] text-ink transition-colors duration-[120ms] hover:bg-ink hover:text-brand"
      >
        CRÉER UN COMPTE — 2 TRADUCTIONS IA
      </a>
    </div>
  ) : null;

  const quotaBanner = quotaReached ? (
    <div className="grid gap-2 border border-brand bg-surface p-4" role="alert">
      <p className="font-mono text-[10px] tracking-[0.12em] text-brand">
        QUOTA ATTEINT · {usage ? quotaCounterLabel(usage) : "LIMITE ATTEINTE"}
      </p>
      <p className="text-[14px] leading-normal text-body">
        {usage
          ? quotaResetCopy(usage.period)
          : "Ton quota IA est épuisé."} Le mode démo reste disponible.
      </p>
      <Link
        href="/pricing"
        className="inline-flex min-h-11 w-fit items-center font-mono text-[11px] font-bold underline underline-offset-4 hover:text-brand"
      >
        BESOIN DE PLUS ? VOIR LES OFFRES
      </Link>
    </div>
  ) : null;

  const emptyState =
    !result && !error && !loading ? (
      <p className="text-[15px] leading-normal text-muted">
        Décode du verlan, de l&apos;argot, des abréviations et du
        français-darija selon le contexte.
      </p>
    ) : null;

  const resultRegion = (
    <div aria-live="polite">
      {result ? (
        <ResultPanel
          data={result}
          sourceText={analysedText}
          mode={mode}
          isDemo={resultIsDemo}
          compact={!isApp}
          busy={loading}
          onRerun={isApp ? () => void submit() : undefined}
          translationId={translationId}
          showExplanations={explanationsEnabled}
        />
      ) : null}
    </div>
  );

  const cta = (
    <button
      type="button"
      onClick={() => void submit()}
      disabled={!canSubmit}
      aria-busy={loading}
      className="min-h-11 bg-brand p-4 font-mono text-[13px] font-bold tracking-[0.16em] text-ink transition-colors duration-[120ms] hover:bg-ink hover:text-brand disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-brand disabled:hover:text-ink sm:p-[17px]"
    >
      {ctaLabel}
    </button>
  );

  /* ---------------------------- Landing card ---------------------------- */
  if (!isApp) {
    return (
      <div className="border border-ink bg-surface">
        <ModeSwitch
          mode={mode}
          onChange={switchMode}
          disabled={loading}
          variant="bar"
        />
        <div className="grid gap-5 p-5 sm:p-6">
          <div className="grid gap-2">
            <label
              htmlFor={textareaId}
              className="font-mono text-[10px] tracking-[0.12em] text-muted"
            >
              {inputLabel.toUpperCase()}
            </label>
            <textarea
              id={textareaId}
              value={text}
              rows={3}
              maxLength={MAX_INPUT_CHARS + 100}
              placeholder={PLACEHOLDERS[mode]}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleKeyDown}
              className="w-full resize-y border border-line bg-paper p-4 text-[19px] leading-[1.45] font-semibold text-ink placeholder:text-muted/60"
            />
            <div className="flex justify-between font-mono text-[10px] text-muted">
              {counter}
              <span>FR · DZ · MA · TN</span>
            </div>
          </div>
          {intensityChips}
          {cta}
          {statusRegion}
          {quotaBanner}
          {emptyState}
          {resultRegion}
          {demoBanner}
        </div>
      </div>
    );
  }

  /* ------------------------------ App screen ---------------------------- */
  return (
    <div className="grid gap-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ModeSwitch mode={mode} onChange={switchMode} disabled={loading} />
        {localeChips}
      </div>

      {intensityChips}

      <div className="grid gap-2.5">
        <label htmlFor={textareaId} className="sr-only">
          {inputLabel}
        </label>
        <textarea
          id={textareaId}
          value={text}
          rows={4}
          maxLength={MAX_INPUT_CHARS + 100}
          placeholder={PLACEHOLDERS[mode]}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full resize-y border border-ink bg-surface p-5 text-[21px] leading-[1.4] font-semibold text-ink placeholder:text-muted/60 sm:p-6 sm:text-[27px]"
        />
        <div className="flex justify-between font-mono text-[11px] text-muted">
          {counter}
          <span className="hidden sm:inline">CTRL/⌘ + ↵ POUR ENVOYER</span>
        </div>
      </div>

      {cta}
      {statusRegion}
      {quotaBanner}
      {emptyState}
      {resultRegion}
      {demoBanner}

      <div className="grid gap-3.5 border-t border-line pt-7">
        <div className="font-mono text-[11px] tracking-[0.12em] text-muted">
          ESSAIE AVEC
        </div>
        <div className="flex flex-wrap gap-2.5">
          {SAMPLES[mode].map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => setText(sample)}
              className="min-h-11 border border-line bg-surface px-3.5 py-2.5 text-left text-[15px] transition-colors duration-[120ms] hover:border-ink"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {historyEnabled ? (
        <HistoryList key={history.length} entries={history} />
      ) : isAuthenticated ? (
        <div className="border-t border-line pt-7">
          <p className="font-mono text-[11px] tracking-[0.12em] text-muted">
            HISTORIQUE DISPONIBLE AVEC BASIC ET PRO
          </p>
          <Link
            href="/pricing"
            className="mt-3 inline-flex min-h-11 items-center font-mono text-[11px] font-bold underline underline-offset-4 hover:text-brand"
          >
            VOIR LES OFFRES
          </Link>
        </div>
      ) : null}
    </div>
  );
}
