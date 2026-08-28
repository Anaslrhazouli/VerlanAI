import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * Suite unitaire : rapide, deterministe, gratuite.
 * N'appelle jamais la vraie API OpenAI — voir vitest.eval.config.ts pour les evals.
 */
export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: `${rootDir}` }],
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/evals/**", "node_modules/**", ".next/**"],
  },
});
