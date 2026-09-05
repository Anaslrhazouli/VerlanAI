import Link from "next/link";

import { LogoLockup } from "@/components/logo";
import { PermutationCycle } from "@/components/permutation-cycle";
import { Translator } from "@/components/translator";
import { createClient } from "@/lib/supabase/server";
import { UserMenu } from "@/components/user-menu";
import { readProfile } from "@/lib/supabase/profile";

const MONO_LINK =
  "font-mono text-[11px] tracking-[0.12em] transition-colors duration-[120ms] hover:text-brand";

const SOURCES = [
  "Verlan",
  "Darja DZ",
  "Argot",
  "Arabizi",
  "SMS",
  "Darja MA",
  "Internet",
  "Anglicismes",
  "Gen Z",
  "Darja TN",
];

const PRODUCT_CARDS = [
  {
    kicker: "01 · DÉCODE",
    title: "Complexe → clair",
    body: "Une phrase mélangée arrive : verlan, darija, abréviations. On rend le sens en français standard, et on explique chaque terme séparément.",
  },
  {
    kicker: "02 · TRANSFORME",
    title: "Standard → slang",
    body: "Le sens inverse. Tu écris proprement, on te renvoie la version qui se dit vraiment, avec le registre et la région choisis.",
  },
  {
    kicker: "03 · CONTEXTE",
    title: "Le sens dépend",
    body: "Un mot peut vouloir dire trois choses. On donne le sens le plus probable, puis les autres, sans trancher à ta place.",
  },
];

const LEXICON = [
  { word: "Za3ma", gloss: "Genre, soi-disant, comme si", src: "ARABIZI" },
  { word: "Chelou", gloss: "Bizarre, louche", src: "VERLAN" },
  { word: "Tej", gloss: "Jeter, laisser tomber, plaquer", src: "VERLAN" },
  { word: "Khadma", gloss: "Le travail, le boulot", src: "DARJA DZ" },
  { word: "Askip", gloss: "À ce qu'il paraît", src: "INTERNET" },
  { word: "Hchouma", gloss: "La honte, la gêne", src: "DARJA MA" },
  { word: "Barsha", gloss: "Beaucoup, énormément", src: "DARJA TN" },
  { word: "Oklm", gloss: "Au calme, tranquille", src: "SMS" },
];

const API_SAMPLE = `POST /api/translate

{
  "mode": "decode",
  "text": "wsh kho za3ma tu vas tej la khadma",
  "localeHint": "auto"
}

→ 200
{
  "result": "Salut frérot, genre, tu vas
             laisser tomber le travail",
  "terms": [
    { "source": "wsh",   "origin": "darija_dz" },
    { "source": "za3ma", "origin": "arabizi"   },
    { "source": "tej",   "origin": "verlan"    }
  ]
}`;

function MarqueeRow({ hidden = false }: { hidden?: boolean }) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className="flex w-1/2 flex-none gap-14 whitespace-nowrap px-7 py-5 font-display text-[26px] uppercase"
    >
      {SOURCES.map((source, index) => (
        <span
          key={source}
          className={index % 2 === 1 ? "text-brand" : undefined}
        >
          {source}
        </span>
      ))}
    </div>
  );
}

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedIn = Boolean(user);
  const profile = user ? await readProfile(user.id) : null;

  return (
    <div className="min-h-screen">
      {/* ------------------------------ Header ---------------------------- */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" aria-label="Verlan.ai — accueil">
            <LogoLockup size={22} />
          </Link>
          <nav
            className="hidden gap-7 md:flex"
            aria-label="Navigation principale"
          >
            <a href="#produit" className={MONO_LINK}>
              PRODUIT
            </a>
            <a href="#exemples" className={MONO_LINK}>
              EXEMPLES
            </a>
            <a href="#sources" className={MONO_LINK}>
              SOURCES
            </a>
            <a href="#api" className={MONO_LINK}>
              API
            </a>
            <Link href="/pricing" className={MONO_LINK}>
              OFFRES
            </Link>
          </nav>
          {user ? (
            <UserMenu email={user.email ?? ""} profile={profile} />
          ) : (
            <Link
              href={signedIn ? "/app" : "/signup"}
              className="inline-flex min-h-11 items-center bg-ink px-4 py-3 font-mono text-[11px] font-bold tracking-[0.14em] text-paper transition-colors duration-[120ms] hover:bg-brand hover:text-ink"
            >
              {signedIn ? "OUVRIR L’APP" : "CRÉER UN COMPTE"}
            </Link>
          )}
        </div>
      </header>

      {/* ------------------------------- Hero ------------------------------ */}
      <section className="mx-auto max-w-[1240px] px-5 pt-14 sm:px-8 sm:pt-[72px]">
        <div className="grid min-w-0 items-start gap-12 lg:grid-cols-2 lg:gap-14 [&>*]:min-w-0">
          <div className="grid gap-7 self-start lg:sticky lg:top-28">
            <p className="font-mono text-[11px] tracking-[0.14em] text-muted">
              VERLAN · ARGOT · DARJA · ARABIZI · SMS
            </p>
            {/*
              Display XL — DESIGN.md §4 : Anton, clamp fluide, line-height .92.
              Les lignes sont des blocs de grille plutôt que des <br> : la cédille
              du Ç de « FRANÇAIS » descend sous sa boîte de ligne et heurtait
              « D'AUJOURD'HUI ». On garde l'interlignage serré partout et on
              n'ouvre que le passage 2 → 3, juste assez pour laisser passer l'ink.
            */}
            <h1
              className="grid font-display uppercase leading-[0.92] tracking-[0.005em]"
              style={{
                fontSize: "clamp(44px, 6.4vw, 104px)",
                overflowWrap: "break-word",
              }}
            >
              <span>Comprends</span>
              <span className="pb-[0.34em]">le français</span>
              <span className="text-brand">d&rsquo;aujourd&rsquo;hui.</span>
            </h1>
            <p className="max-w-[460px] text-[19px] leading-normal text-body sm:text-[21px]">
              Colle une phrase, on te la décode. Ou écris en français standard,
              on te la retourne en slang. Verlan, argot, darija, Arabizi, SMS —
              au même endroit.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/app"
                className="inline-flex min-h-11 items-center bg-brand px-7 py-[18px] font-mono text-[13px] font-bold tracking-[0.16em] text-ink transition-colors duration-[120ms] hover:bg-ink hover:text-brand"
              >
                ESSAYER — GRATUIT
              </Link>
              <span className="font-mono text-[11px] tracking-[0.1em] text-muted">
                DÉMO LIBRE · IA SUR COMPTE, 5 / JOUR
              </span>
            </div>
          </div>

          {/* Même composant que l'app : démo par patterns si non connecté,
              vraie IA si connecté. Aucun faux résultat pré-écrit. */}
          <Translator variant="landing" isAuthenticated={signedIn} />
        </div>
      </section>

      {/* --------------------------- Marquee sources ----------------------- */}
      <section
        id="sources"
        className="mt-20 scroll-mt-20 overflow-hidden border-y border-line bg-surface"
      >
        <div className="flex w-[200%] animate-marquee">
          <MarqueeRow />
          <MarqueeRow hidden />
        </div>
      </section>

      {/* ------------------------------ Produit ---------------------------- */}
      <section
        id="produit"
        className="mx-auto max-w-[1240px] scroll-mt-20 px-5 py-20 sm:px-8 sm:py-24"
      >
        <div className="grid gap-11">
          <h2
            className="max-w-[800px] font-display uppercase leading-none"
            style={{ fontSize: "clamp(38px, 4.4vw, 60px)" }}
          >
            Deux gestes. Un seul champ.
          </h2>
          <div className="grid gap-px border border-line bg-line [grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))]">
            {PRODUCT_CARDS.map((card) => (
              <div
                key={card.kicker}
                className="grid gap-4 bg-surface p-7 sm:p-8"
              >
                <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
                  {card.kicker}
                </p>
                <p className="font-display text-[26px] uppercase leading-[1.05] sm:text-[30px]">
                  {card.title}
                </p>
                <p className="text-base leading-relaxed text-body">
                  {card.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------- Split ------------------------------ */}
      <section
        className="border-t border-line"
        aria-label="Exemple de décodage"
      >
        <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))]">
          <div className="grid justify-items-end gap-3.5 px-5 py-16 text-right sm:px-8 sm:py-[88px]">
            <div className="grid max-w-[440px] justify-items-end gap-3.5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-muted">
                CE QUE TU LIS
              </p>
              <p
                className="font-display uppercase leading-[1.02]"
                style={{ fontSize: "clamp(30px, 3.4vw, 46px)" }}
              >
                Wsh reuf ce bail est chelou
              </p>
            </div>
          </div>
          <div className="grid gap-3.5 bg-ink px-5 py-16 text-paper sm:px-8 sm:py-[88px]">
            <div className="grid max-w-[440px] gap-3.5">
              <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
                CE QUE ÇA VEUT DIRE
              </p>
              <p
                className="font-display uppercase leading-[1.02]"
                style={{ fontSize: "clamp(30px, 3.4vw, 46px)" }}
              >
                Salut frérot, cette histoire est louche
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ Exemples ---------------------------- */}
      <section
        id="exemples"
        className="mx-auto max-w-[1240px] scroll-mt-20 px-5 py-20 sm:px-8 sm:py-24"
      >
        <div className="grid gap-11">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2
              className="max-w-[700px] font-display uppercase leading-none"
              style={{ fontSize: "clamp(38px, 4.4vw, 60px)" }}
            >
              Les mots changent. On suit.
            </h2>
            <Link
              href="/app"
              className={`${MONO_LINK} border-b border-ink pb-1`}
            >
              TESTE-LES DANS L&rsquo;APP →
            </Link>
          </div>
          <ul className="grid gap-px border border-line bg-line [grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))]">
            {LEXICON.map((entry) => (
              <li
                key={entry.word}
                className="grid min-h-[180px] content-start gap-3 bg-surface p-6"
              >
                <span className="justify-self-start border border-line bg-paper px-2 py-1.5 font-mono text-[9px] tracking-[0.1em]">
                  {entry.src}
                </span>
                <span className="font-display text-[30px] uppercase leading-none sm:text-[34px]">
                  {entry.word}
                </span>
                <span
                  aria-hidden="true"
                  className="font-mono text-base text-brand"
                >
                  ↓
                </span>
                <span className="text-[17px] leading-snug text-body">
                  {entry.gloss}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* -------------------------------- API ------------------------------- */}
      <section id="api" className="scroll-mt-20 bg-ink text-paper">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-20 sm:px-8 sm:py-24 [grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))]">
          <div className="grid gap-5">
            <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
              API
            </p>
            <h2
              className="font-display uppercase leading-none"
              style={{ fontSize: "clamp(36px, 4vw, 56px)" }}
            >
              Branche le décodeur sur ton produit.
            </h2>
            <p className="max-w-[460px] text-lg leading-relaxed text-[#B9B0A6]">
              Modération, support client, sous-titres, analyse de commentaires.
              Une requête, une phrase décodée, les sources détectées.
            </p>
            <p className="font-mono text-[11px] tracking-[0.14em] text-brand">
              API PUBLIQUE — BIENTÔT
            </p>
          </div>
          <pre className="overflow-x-auto border border-[#302A24] bg-[#1C1714] p-6 font-mono text-[13px] leading-[1.7] text-[#D8D1C7]">
            {API_SAMPLE}
          </pre>
        </div>
      </section>

      {/* -------------------------------- CTA ------------------------------- */}
      <section className="bg-brand">
        <div className="mx-auto grid max-w-[1240px] justify-items-center gap-8 px-5 py-16 text-center sm:px-8 sm:py-[88px]">
          <PermutationCycle />
          <Link
            href="/app"
            className="inline-flex min-h-11 items-center bg-ink px-8 py-[19px] font-mono text-[13px] font-bold tracking-[0.16em] text-paper transition-colors duration-[120ms] hover:bg-paper hover:text-ink"
          >
            OUVRIR VERLAN.AI
          </Link>
        </div>
      </section>

      {/* ------------------------------- Footer ----------------------------- */}
      <footer className="border-t border-ink">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-5 py-11 pb-20 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <LogoLockup size={20} />
            <nav
              className="flex flex-wrap gap-7 text-muted"
              aria-label="Navigation pied de page"
            >
              <a href="#produit" className={MONO_LINK}>
                PRODUIT
              </a>
              <a href="#exemples" className={MONO_LINK}>
                EXEMPLES
              </a>
              <a href="#api" className={MONO_LINK}>
                API
              </a>
              <Link href="/app" className={MONO_LINK}>
                OUVRIR L&rsquo;APP
              </Link>
            </nav>
          </div>
          <p className="max-w-[620px] text-[13px] leading-normal text-muted">
            Confidentialité : en mode démo, rien ne quitte ton navigateur. Avec
            un compte, tes traductions sont enregistrées dans ton historique
            privé, que tu peux supprimer. Elles ne sont jamais conservées par le
            fournisseur du modèle ni utilisées pour l&rsquo;entraîner, et
            n&rsquo;apparaissent jamais dans nos journaux serveur.
          </p>
        </div>
      </footer>
    </div>
  );
}
