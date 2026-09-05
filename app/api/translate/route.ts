import { NextResponse } from "next/server";

import { getModel, requestTranslation } from "@/lib/openai";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  translateRequestSchema,
  translationResultSchema,
} from "@/lib/schemas/translate";

type ErrorCode =
  | "INVALID_INPUT"
  | "AUTH_REQUIRED"
  | "QUOTA_EXCEEDED"
  | "UPSTREAM_ERROR";

/**
 * Journal serveur (CLAUDE.md §15) : jamais le texte brut, uniquement des
 * métadonnées techniques.
 */
function logRequest(entry: {
  request_id: string;
  mode: string | null;
  localeHint: string | null;
  text_length: number;
  latency_ms: number;
  status: number;
  token_usage?: unknown;
}) {
  console.log(
    JSON.stringify({
      ...entry,
      timestamp: new Date().toISOString(),
      model: getModel(),
    }),
  );
}

function fail(code: ErrorCode, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: code, ...extra }, { status });
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();
  const done = (status: number, tokens?: unknown) =>
    ({ latency_ms: Date.now() - startedAt, status, token_usage: tokens }) as const;

  /* --- 1. Entrée : refusée avant tout accès base ou réseau --------------- */
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    logRequest({
      request_id: requestId,
      mode: null,
      localeHint: null,
      text_length: 0,
      ...done(400),
    });
    return fail("INVALID_INPUT", 400);
  }

  const parsed = translateRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    logRequest({
      request_id: requestId,
      mode: null,
      localeHint: null,
      text_length: 0,
      ...done(400),
    });
    return fail("INVALID_INPUT", 400);
  }

  const payload = parsed.data;
  const meta = {
    request_id: requestId,
    mode: payload.mode,
    localeHint: payload.localeHint,
    text_length: payload.text.length,
  };

  const supabase = await createClient();

  /* --- 2. Le compte : c'est ICI que se joue « pas de compte, pas d'IA ».
         Le mode démo par patterns tourne dans le navigateur et n'atteint
         jamais cette route. Un client modifié ne peut pas contourner. ----- */
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    logRequest({ ...meta, ...done(401) });
    return fail("AUTH_REQUIRED", 401);
  }

  const rateLimit = await checkRateLimit(getRateLimitIdentifier(request.headers));
  if (!rateLimit.allowed) {
    const status = rateLimit.reason === "limited" ? 429 : 503;
    logRequest({ ...meta, ...done(status) });
    return NextResponse.json(
      {
        error: rateLimit.reason === "limited" ? "RATE_LIMITED" : "TEMPORARILY_UNAVAILABLE",
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      { status, headers: { "Retry-After": String(rateLimit.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }

  /* --- 3. Quota : incrément et vérification atomiques côté Postgres.
         La limite vient du plan de l'utilisateur, jamais du client. ------- */
  const { data: quotaRows, error: quotaError } = await supabase.rpc("consume_quota");

  if (quotaError) {
    logRequest({ ...meta, ...done(502) });
    return fail("UPSTREAM_ERROR", 502);
  }

  const quota = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;

  if (!quota?.allowed) {
    logRequest({ ...meta, ...done(429) });
    return fail("QUOTA_EXCEEDED", 429, {
      used: quota?.used ?? null,
      quota: quota?.quota ?? null,
      period: quota?.period ?? null,
    });
  }

  /* --- 4. Appel IA ------------------------------------------------------- */
  try {
    const explanationsEnabled = quota.explanations_enabled === true;
    const { outputText, usage } = await requestTranslation(
      payload,
      explanationsEnabled,
    );

    let modelJson: unknown;
    try {
      modelJson = JSON.parse(outputText);
    } catch {
      logRequest({ ...meta, ...done(502) });
      return fail("UPSTREAM_ERROR", 502);
    }

    const validated = translationResultSchema.safeParse(modelJson);
    if (!validated.success) {
      logRequest({ ...meta, ...done(502) });
      return fail("UPSTREAM_ERROR", 502);
    }

    const publicResult = explanationsEnabled
      ? validated.data
      : {
          ...validated.data,
          detectedRegisters: [],
          terms: [],
          contextNote: "",
        };

    /* --- 5. Historique : best-effort. Le quota est déjà consommé, donc un
           échec d'écriture ne doit jamais priver l'utilisateur du résultat
           qu'il vient de payer. ------------------------------------------ */
    // `translationId` sert a voter sur la traduction. S'il manque, l'UI masque
    // les boutons de vote — elle n'echoue pas.
    let translationId: string | null = null;

    if (quota.history_enabled === true) {
      try {
        const { data: inserted, error: insertError } = await supabase
          .from("translations")
          .insert({
            user_id: user.id,
            mode: payload.mode,
            locale_hint: payload.localeHint,
            intensity: payload.mode === "transform" ? payload.intensity : null,
            input_text: payload.text,
            result: validated.data,
          })
          .select("id")
          .single();

        if (insertError) {
          console.warn(
            JSON.stringify({
              request_id: requestId,
              event: "history_insert_failed",
              code: insertError.message,
            }),
          );
        } else {
          translationId = inserted?.id ?? null;
        }
      } catch {
        // Idem : on n'échoue jamais la requête pour l'historique.
      }
    }

    logRequest({ ...meta, ...done(200, usage) });
    return NextResponse.json({
      ...publicResult,
      translationId,
      historyEnabled: quota.history_enabled === true,
      explanationsEnabled,
      usage: { used: quota.used, quota: quota.quota, period: quota.period },
    });
  } catch {
    logRequest({ ...meta, ...done(502) });
    return fail("UPSTREAM_ERROR", 502);
  }
}
