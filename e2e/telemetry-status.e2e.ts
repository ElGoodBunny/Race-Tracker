// Telemetry status in the settings (docs/tasks/060-claude-telemetrie-status.md), with rows from the dev hook,
// so it runs with or without a Supabase project in the build.
import { expect, test } from "@playwright/test";

// Sun 14.03.2027, 09:30:00 in Barcelona.
const NOW = Date.parse("2027-03-14T08:30:00Z");
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

test("Telemetrie-Status zeigt die Zustände", async ({ page }) => {
  await page.goto("/barcelona-2027");
  // supabase-js loads after the load event (063). Its session check hides the signed-in block, so let it run before
  // the hook opens the block.
  await page.waitForLoadState("networkidle");
  // Polling instead of requestAnimationFrame: the 3D view on the same page can hold up frames (full run, 02.12.).
  await page.waitForFunction(() => (window as any).__telemetryStatus, null, { polling: 200 });
  const set = (rows: { recorded_at: string; source: string }[] | null) =>
    page.evaluate(([r, now]) => (window as any).__telemetryStatus.set(r, now), [rows, NOW] as const);
  const block = page.locator("#tstat");

  await set([]);
  await expect(block).toBeVisible();
  await expect(block.locator(".pill")).toHaveText("Noch nichts angekommen.");
  await expect(page.locator("#tstat-recent")).toHaveText("0");

  await set([
    { recorded_at: ago(40), source: "replay" },
    { recorded_at: ago(8), source: "livetrack" },
  ]);
  await expect(block.locator(".pill")).toHaveText("Kommt an.");
  await expect(block.locator(".pill")).toHaveClass(/\bok\b/);
  await expect(page.locator("#tstat-source")).toHaveText("Garmin LiveTrack");
  await expect(page.locator("#tstat-at")).toHaveText("09:29:52");
  await expect(page.locator("#tstat-age")).toHaveText("8 s");
  await expect(page.locator("#tstat-recent")).toHaveText("2");

  await set([{ recorded_at: ago(15 * 60), source: "livetrack" }]);
  await expect(block.locator(".pill")).toHaveText("Seit 09:15 Uhr kommt nichts mehr.");
  await expect(page.locator("#tstat-recent")).toHaveText("0");

  await set(null);
  await expect(block.locator(".pill")).toHaveText("Lässt sich gerade nicht abrufen.");
});
