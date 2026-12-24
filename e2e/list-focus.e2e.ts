// Lists that draw themselves again while someone uses the keyboard: spots, pinboard and the entered splits keep their
// rows, so the focus on a delete button stays. After deleting it moves on instead of falling back to the page.
import { expect, test, type Page } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

const ME = "00000000-0000-4000-9000-000000000001";
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.id ?? null);

test("Spots: der Fokus bleibt auf dem Löschknopf und wandert nach dem Löschen weiter", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME);
  project.tables.spots = [project.spot(1, "Mein Erster", 15, ME), project.spot(2, "Mein Zweiter", 20, ME), project.spot(3, "Anna und Ben", 30), project.spot(4, "Mein Dritter", 40, ME)];
  await page.goto(`/${SLUG}`);
  const list = page.locator("#spot-list");
  const names = list.locator(".name");
  await expect(list.getByRole("button")).toHaveCount(3, { timeout: 20_000 });
  await list.getByRole("button", { name: "Spot Mein Zweiter löschen" }).focus();

  // The list refreshes its times every 15 s.
  await page.waitForTimeout(16_000);
  expect(await focused(page)).toBe("Spot Mein Zweiter löschen");

  // A new spot in front and the finish: a new row at its place, new texts in the old rows.
  project.change("spots", "INSERT", project.spot(5, "Neu dabei", 17));
  await expect(names).toHaveText(["Mein Erster", "Neu dabei", "Mein Zweiter", "Anna und Ben", "Mein Dritter"]);
  await expect(list.locator(".when").nth(2)).not.toContainText("vorbei");
  project.change("races", "UPDATE", { ...project.tables.races[0], finished_at: project.iso(3500) });
  await expect(list.locator(".when").nth(2)).toContainText("vorbei");
  expect(await focused(page)).toBe("Spot Mein Zweiter löschen");

  await page.keyboard.press("Enter");
  await expect(names).toHaveText(["Mein Erster", "Neu dabei", "Anna und Ben", "Mein Dritter"]);
  expect(await focused(page)).toBe("Spot Mein Dritter löschen");
  await page.keyboard.press("Enter");
  await expect(names).toHaveText(["Mein Erster", "Neu dabei", "Anna und Ben"]);
  expect(await focused(page)).toBe("Spot Mein Erster löschen");
  await page.keyboard.press("Enter");
  await expect(names).toHaveText(["Neu dabei", "Anna und Ben"]);
  expect(await focused(page)).toBe("list-h");
});

test("Spots: scheitert das Löschen, bleibt der Fokus auf dem Knopf", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME);
  project.tables.spots = [project.spot(1, "Mein Erster", 15, ME)];
  await page.goto(`/${SLUG}`);
  const x = page.locator("#spot-list").getByRole("button");
  await x.focus({ timeout: 20_000 });
  project.down = true;
  await page.keyboard.press("Enter");
  await expect(page.locator("#list-err")).toBeVisible();
  expect(await focused(page)).toBe("Spot Mein Erster löschen");
});

test("Pinnwand: eine neue Nachricht nimmt den Fokus nicht weg", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME);
  const msg = (n: number, body: string, by: string | null) => ({ id: `00000000-0000-4000-a000-00000000000${n}`, race_slug: SLUG, body, km: null, author_name: "Anna", created_by: by, created_at: project.iso(n) });
  project.tables.messages = [msg(1, "Erste", ME), msg(2, "Zweite", ME)];
  await page.goto(`/${SLUG}`);
  const board = page.locator("#board");
  await expect(board.getByRole("button")).toHaveCount(2, { timeout: 20_000 });
  await board.getByRole("button").first().focus();
  project.change("messages", "INSERT", msg(3, "Von jemand anderem", null));
  await expect(board.locator(".t")).toHaveText(["Von jemand anderem", "Zweite", "Erste"]);
  expect(await focused(page)).toBe("Nachricht löschen");
  await page.keyboard.press("Enter");
  await expect(board.locator(".t")).toHaveText(["Von jemand anderem", "Erste"]);
  expect(await focused(page)).toBe("Nachricht löschen");
  await page.keyboard.press("Enter");
  await expect(board.locator(".t")).toHaveText(["Von jemand anderem"]);
  expect(await focused(page)).toBe("board-h");
});

test("Einstellungen: der Fokus bleibt auf der eingetragenen Zeit und wandert nach dem Löschen weiter", async ({ page }) => {
  const project = await fakeProject(page);
  await project.signIn(ME, { is_anonymous: false, email: "crew@example.org" });
  project.functions.is_crew = true;
  const split = (n: number, km: number) => ({ id: `00000000-0000-4000-b000-00000000000${n}`, race_slug: SLUG, km, src: "official", net_sec: km * 300, seen_at: null, author_name: "Crew", created_by: ME, created_at: project.iso(km * 300) });
  project.tables.checkpoints = [split(1, 5), split(2, 10)];
  await page.goto(`/${SLUG}#einstellungen`);
  const list = page.locator("#cp-list");
  await expect(list.getByRole("button")).toHaveCount(2, { timeout: 20_000 });
  const label = await list.getByRole("button").first().getAttribute("aria-label");
  const next = await list.getByRole("button").nth(1).getAttribute("aria-label");
  await list.getByRole("button").first().focus();
  // Anything that changes in the race draws the section again, here a spot of a guest.
  project.change("spots", "INSERT", project.spot(9, "Neu dabei", 17));
  await expect(page.locator("#spot-list")).toContainText("Neu dabei");
  expect(await focused(page)).toBe(label);
  // Asks twice, see the next test.
  await page.keyboard.press("Enter");
  expect(await focused(page)).toMatch(/^Wirklich löschen\? Zeit bei /);
  await expect(list.getByRole("button")).toHaveCount(2);
  await page.keyboard.press("Enter");
  await expect(list.getByRole("button")).toHaveCount(1);
  expect(await focused(page)).toBe(next);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(list).toContainText("Noch keine offiziellen Zeiten eingetragen.");
  expect(await focused(page)).toBe("split-add-h");
});

test("Einstellungen: der Admin löscht eine falsche Sichtung, die Crew sieht dort keine", async ({ page, browser }) => {
  const rows = (iso: (sec: number) => string) => {
    const row = (n: number, km: number, more: object) => ({ id: `00000000-0000-4000-b000-00000000000${n}`, race_slug: SLUG, km, net_sec: null, seen_at: null, author_name: "Anna", created_by: null, created_at: iso(3000 + n), ...more });
    return [row(1, 5, { src: "official", net_sec: 1500, author_name: "Crew" }), row(2, 9.3, { src: "seen", seen_at: iso(3002) }), row(3, 38, { src: "seen", seen_at: iso(3003), author_name: "Ben" })];
  };
  const project = await fakeProject(page);
  await project.signIn(ME, { is_anonymous: false, email: "admin@example.org" });
  project.functions.is_admin = true;
  project.tables.checkpoints = rows(project.iso);
  await page.goto(`/${SLUG}#einstellungen`);
  const list = page.locator("#cp-list");
  await expect(list.getByRole("listitem")).toHaveCount(3, { timeout: 20_000 });
  await expect(list.getByRole("listitem").nth(1)).toHaveText(/^km 38,0gesehen von Ben, \d\d:\d\d$/);

  // The first tap only asks. A new sighting moves the list on, so a second tap at the same place meets another row.
  const x = list.getByRole("button", { name: "Sichtung von Ben bei km 38,0 löschen" });
  const sure = list.getByRole("button", { name: "Wirklich löschen? Sichtung von Ben bei km 38,0" });
  await x.scrollIntoViewIfNeeded();
  const box = (await x.boundingBox())!;
  const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await expect(sure).toHaveText("Wirklich löschen?");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  const row = project.tables.checkpoints[2];
  project.change("checkpoints", "INSERT", { ...row, id: "00000000-0000-4000-b000-000000000004", km: 12, author_name: "Clara", seen_at: project.iso(3004) });
  await expect(list.getByRole("listitem").nth(1)).toContainText("Clara");
  await tap();
  await expect(list.getByRole("button", { name: "Wirklich löschen? Sichtung von Clara bei km 12,0" })).toBeVisible();
  // Nobody confirms: after 4 s the buttons are back.
  await expect(x).toBeVisible({ timeout: 6_000 });
  await expect(sure).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(4);

  await x.focus();
  await page.keyboard.press("Enter");
  await expect(sure).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  expect(project.tables.checkpoints.map((c) => c.km)).toEqual([5, 9.3, 12]);
  expect(await focused(page)).toBe("Sichtung von Anna bei km 9,3 löschen");
  await expect(page.locator("#board")).not.toContainText("km 38,0");

  const other = await browser.newPage();
  const crew = await fakeProject(other);
  await crew.signIn(ME, { is_anonymous: false, email: "crew@example.org" });
  crew.functions.is_crew = true;
  crew.tables.checkpoints = rows(crew.iso);
  await other.goto(`/${SLUG}#einstellungen`);
  await expect(other.locator("#cp-list").getByRole("listitem")).toHaveCount(1, { timeout: 20_000 });
  await expect(other.locator("#cp-list")).not.toContainText("gesehen");
  await other.close();
});
