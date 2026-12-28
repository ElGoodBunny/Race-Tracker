// Writing only with the invite link (docs/decisions/2026-12-28-einladungslink.md).
import { expect, test } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

const CODE = "0123456789abcdef0123456789abcdef";

test("Ohne Einladungslink: lesen ja, schreiben und Spot setzen nein", async ({ page }) => {
  const project = await fakeProject(page);
  project.functions.redeem_invite = false;
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#board-hint")).toHaveText("Zum Schreiben brauchst du den Einladungslink von Dima.", { timeout: 20_000 });
  await expect(page.locator("#mine-view")).toHaveText("Zum Eintragen brauchst du den Einladungslink von Dima.");
  for (const id of ["#msg-form", "#quick", "#spot-form"]) await expect(page.locator(id)).toBeHidden();
  await expect(page.locator("#spot-list .name")).toHaveText("Anna und Ben");
});

test("Mit Einladungslink: Felder da, der Code verschwindet aus der Adresse und geht nach der Anmeldung noch einmal mit", async ({ page }) => {
  const project = await fakeProject(page);
  project.functions.redeem_invite = true;
  await project.signIn("00000000-0000-4000-9000-000000000001");
  const sent: string[] = [];
  page.on("request", (r) => {
    const name = new URL(r.url()).pathname.split("/").pop()!;
    if (r.method() === "POST") sent.push(name === "redeem_invite" ? r.postDataJSON().invite : name);
  });
  await page.goto(`/${SLUG}#einladung=${CODE}`);
  await expect(page.locator("#msg-form")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#spot-form")).toBeVisible();
  await expect(page.locator("#board-hint")).toBeHidden();
  expect(new URL(page.url()).hash).toBe("");
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((s) => s === CODE)).toBe(true);

  sent.length = 0;
  await page.locator("#msg-text").fill("Hopp");
  await page.locator("#msg-text").press("Enter");
  await page.locator("#board-guest .guest-name").fill("Mara");
  await page.locator("#board-guest button[type=submit]").click();
  await expect.poll(() => sent).toEqual(["profiles", CODE, "messages"]);
});

test("Einstellungen: der Admin erstellt den Link, ein neuer fragt erst nach", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const project = await fakeProject(page);
  await project.signIn("00000000-0000-4000-9000-000000000001", { is_anonymous: false, email: "admin@example.org" });
  project.functions.is_admin = true;
  project.functions.new_invite = CODE;
  await page.goto(`/${SLUG}#einstellungen`);
  const create = page.locator("#invite-new");
  await expect(create).toHaveText("Einladungslink erstellen", { timeout: 20_000 });
  await expect(page.locator("#invite-hint")).toContainText("Gerade kann jeder schreiben");
  await expect(page.locator("#invite-link")).toBeHidden();
  await create.click();
  await expect(page.locator("#invite-link")).toHaveValue(new RegExp(`/${SLUG}#einladung=${CODE}$`));
  await expect(page.locator("#invite-copy")).toBeVisible();

  project.functions.new_invite = CODE.replace("0123", "ffff");
  await create.click();
  await expect(create).toHaveText("Wirklich ersetzen?");
  await expect(page.locator("#invite-hint")).toContainText("Der alte Link gilt dann nicht mehr");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator("#invite-link")).toHaveValue(new RegExp(`${CODE}$`));
  await create.click();
  await expect(page.locator("#invite-link")).toHaveValue(/einladung=ffff/);
});
