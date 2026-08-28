import { existsSync } from "node:fs";

// Vitest ne charge pas .env.local : on le fait ici (Node >= 20.12).
if (!process.env.OPENAI_API_KEY && existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

if (!process.env.OPENAI_API_KEY) {
  throw new Error(
    "OPENAI_API_KEY manquante — les evals appellent la vraie API. Renseigne .env.local.",
  );
}
