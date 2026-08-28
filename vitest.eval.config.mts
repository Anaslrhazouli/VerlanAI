import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * Evals linguistiques (CLAUDE.md §25) : appellent la VRAIE API OpenAI.
 * Non deterministes, payants, lents — volontairement hors de `pnpm test` et de la CI.
 * Lancer a la demande avec `pnpm eval` quand le prompt change.
 */
export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: `${rootDir}` }],
  },
  test: {
    environment: "node",
    setupFiles: ["tests/evals/setup.ts"],
    include: ["tests/evals/**/*.eval.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    retry: 1,
  },
});
