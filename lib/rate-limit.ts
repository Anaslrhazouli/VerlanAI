/**
 * Abstraction de rate limiting (CLAUDE.md §18).
 *
 * En local et pour le MVP : toujours autorise. Avant un deploiement public,
 * remplacer le corps de cette fonction par une vraie implementation
 * (Vercel Firewall, @upstash/ratelimit + Redis, ...) sans toucher a la route.
 */
export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

export function checkRateLimit(identifier: string): RateLimitResult {
  void identifier;
  return { allowed: true };
}
