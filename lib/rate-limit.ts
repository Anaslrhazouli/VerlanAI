import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; reason: "limited" | "unavailable"; retryAfterSeconds: number };

const localCounters = new Map<string, { count: number; expiresAt: number }>();
const RULES = {
  translate: [
    { limit: 20, windowSeconds: 60 },
    { limit: 100, windowSeconds: 86_400 },
  ],
  signup: [{ limit: 5, windowSeconds: 3_600 }],
};

export type RateLimitScope = keyof typeof RULES;

// EVAL vérifie toutes les fenêtres puis les incrémente en une seule opération.
// Redis fournit les TTL : aucune dépendance aux horloges des instances Vercel.
const CONSUME_WINDOWS = `
local retry = 0
for i, key in ipairs(KEYS) do
  local count = tonumber(redis.call('GET', key) or '0')
  local ttl = redis.call('PTTL', key)
  local window = tonumber(ARGV[i * 2]) * 1000
  if count > 0 and ttl < 0 then
    redis.call('PEXPIRE', key, window)
    ttl = window
  end
  if count >= tonumber(ARGV[i * 2 - 1]) then
    retry = math.max(retry, math.max(1, math.ceil(ttl / 1000)))
  end
end
if retry > 0 then return retry end
for i, key in ipairs(KEYS) do
  local count = redis.call('INCR', key)
  if count == 1 then redis.call('EXPIRE', key, tonumber(ARGV[i * 2])) end
end
return 0
`;

function unavailable(): RateLimitResult {
  return { allowed: false, reason: "unavailable", retryAfterSeconds: 60 };
}

export async function checkRateLimit(
  identifier: string | null,
  scope: RateLimitScope = "translate",
): Promise<RateLimitResult> {
  if (!identifier) return unavailable();
  const rules = RULES[scope];
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url || token) {
    if (!url || !token) return unavailable();
    try {
      const endpoint = new URL(url);
      if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) {
        return unavailable();
      }
      const hash = createHmac("sha256", token).update(identifier).digest("hex");
      const keys = rules.map((rule) =>
        `verlan:rate:v1:${scope}:{${hash}}:${rule.windowSeconds}`,
      );
      const response = await fetch(endpoint.toString(), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify([
          "EVAL", CONSUME_WINDOWS, keys.length, ...keys,
          ...rules.flatMap(({ limit, windowSeconds }) => [limit, windowSeconds]),
        ]),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(3_000),
      });
      if (!response.ok) return unavailable();
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("result" in data) ||
          typeof data.result !== "number" || !Number.isSafeInteger(data.result) ||
          data.result < 0 || data.result > 86_400) return unavailable();
      return data.result === 0
        ? { allowed: true }
        : { allowed: false, reason: "limited", retryAfterSeconds: data.result };
    } catch {
      // Ne jamais journaliser l'URL, le token, l'adresse ou l'erreur du fournisseur.
      return unavailable();
    }
  }
  if (process.env.NODE_ENV === "production") {
    return unavailable();
  }
  // Mémoire uniquement en développement/test, jamais en production serverless.
  const now = Date.now();
  for (const [key, counter] of localCounters) {
    if (counter.expiresAt <= now) localCounters.delete(key);
  }
  const counters = rules.map((rule) => {
    const key = `${scope}:${identifier}:${rule.windowSeconds}`;
    const counter = localCounters.get(key) ?? {
      count: 0, expiresAt: now + rule.windowSeconds * 1_000,
    };
    return { key, counter, rule };
  });
  const retryAfterSeconds = Math.max(0, ...counters.map(({ counter, rule }) =>
    counter.count >= rule.limit ? Math.ceil((counter.expiresAt - now) / 1_000) : 0,
  ));
  if (retryAfterSeconds > 0) {
    return {
      allowed: false,
      reason: "limited",
      retryAfterSeconds,
    };
  }
  for (const { key, counter } of counters) {
    counter.count++;
    localCounters.set(key, counter);
  }
  return { allowed: true };
}
/** Ne jamais faire confiance à un x-forwarded-for arbitraire. */
export function getRateLimitIdentifier(headers: Pick<Headers, "get">): string | null {
  if (process.env.VERCEL !== "1") {
    return process.env.NODE_ENV === "production" ? null : "local";
  }
  const address = headers.get("x-vercel-forwarded-for")?.trim();
  if (!address || !isIP(address) || address.includes("%")) return null;
  if (isIP(address) === 4) return address;

  // URL canonicalise aussi les IPv4 encapsulées dans IPv6 en groupes hexadécimaux.
  const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [left, right = ""] = canonical.split("::");
  const start = left ? left.split(":") : [];
  const end = right ? right.split(":") : [];
  const groups = canonical.includes("::")
    ? [...start, ...Array<string>(8 - start.length - end.length).fill("0"), ...end]
    : start;
  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    const high = parseInt(groups[6], 16);
    const low = parseInt(groups[7], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}
