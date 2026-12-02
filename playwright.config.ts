// Browser checks from the roadmap that need a real page ("Labels kleben"). Run with `npm run e2e`.
// Uses the installed Google Chrome, no browser download. The page is built and served by astro preview.
import { defineConfig } from "@playwright/test";

const PORT = 4331;

// The bundle check needs supabase-js in the build, so a Supabase URL (docs/decisions/2026-12-02-bundle-supabase.md).
// Always a placeholder that nothing listens on, also where a real .env exists: the checks must not depend on the rows
// in the real project (a spot entered from a phone made "Als Nächstes" visible, revision 02.12.) and must not write there.
// Vite prefers process.env over .env, so this wins over a real .env. Set in process.env of the runner, so the build and
// the test workers (e2e/privacy.e2e.ts allows this host) see the same.
const PLACEHOLDERS = { PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", PUBLIC_SUPABASE_ANON_KEY: "x" };
Object.assign(process.env, PLACEHOLDERS);

export default defineConfig({
  testDir: "e2e",
  // Not *.test.ts or *.spec.ts, so vitest does not pick these up.
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    // WebGL on the GPU in headless Chrome on the Mac. Without it Chrome may fall back to software or to no WebGL.
    launchOptions: { args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : [] },
  },
  // --ignore-lock: a preview server of another session may already run in this folder.
  webServer: {
    command: `npm run build && npx astro preview --ignore-lock --host 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/dev/live`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
