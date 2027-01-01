// 48 hours after the race the accounts of the guests go (docs/decisions/2027-01-01-loeschfrist.md). A page that was
// open all along still has the old session: it asks for the name again, and the entry goes out with a new account.
import { expect, test, type Page } from "@playwright/test";
import { SLUG, fakeProject } from "./fake-project";

const OLD = "00000000-0000-4000-9000-000000000001";
const NEW = "00000000-0000-4000-9000-000000000002";
const NO_PROFILE = { code: "P0001", message: "profile required", details: null, hint: null };
const NO_ACCOUNT = { code: "23503", message: 'insert or update on table "profiles" violates foreign key constraint "profiles_id_fkey"', details: null, hint: null };

/** Signed in as Mara. Returns the writes that came through and the sign-ins, in order. `refuse` answers like the database, null lets the write through. */
async function mara(page: Page, refuse: (table: string, account: string) => object | null) {
  const project = await fakeProject(page);
  project.functions.redeem_invite = true;
  project.tables.profiles = [{ id: OLD, display_name: "Mara" }];
  await project.signIn(OLD);
  const done: string[] = [];
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  let account = OLD;
  await page.route("http://127.0.0.1:54321/auth/v1/signup*", (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    account = NEW;
    done.push("signup");
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return route.fulfill({ headers: cors, json: { access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: NEW, exp, role: "authenticated" })}.x`, refresh_token: "y", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: NEW, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: project.iso(0), is_anonymous: true } } });
  });
  await page.route(/\/rest\/v1\/(messages|spots|profiles)/, (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    const table = new URL(request.url()).pathname.split("/").pop()!;
    const error = refuse(table, account);
    if (error) return route.fulfill({ status: 400, headers: cors, json: error });
    done.push(table);
    return route.fulfill({ status: 201, headers: cors });
  });
  return done;
}
const gone = (table: string, account: string) => (account === NEW ? null : table === "profiles" ? NO_ACCOUNT : NO_PROFILE);
const session = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("sb-127-auth-token")!).user.id as string);

test("Pinnwand: gelöschtes Konto, die Seite fragt nach dem Namen und schickt die Nachricht dann ab", async ({ page }) => {
  const done = await mara(page, gone);
  await page.goto(`/${SLUG}`);
  const text = page.locator("#msg-text");
  await expect(text).toBeVisible({ timeout: 20_000 });
  await text.fill("Glückwunsch");
  await text.press("Enter");
  const name = page.locator("#board-guest .guest-name");
  await expect(name).toBeVisible();
  await expect(name).toHaveValue("Mara");
  expect(done).toEqual([]);
  await page.locator("#board-guest button[type=submit]").click();
  await expect.poll(() => done).toEqual(["signup", "profiles", "messages"]);
  await expect(text).toHaveValue("");
  await expect(page.locator("#board-guest")).toBeHidden();
  expect(await session(page)).toBe(NEW);
});

test("Spots: dasselbe", async ({ page }) => {
  const done = await mara(page, gone);
  await page.goto(`/${SLUG}`);
  await expect(page.locator("#spot-form")).toBeVisible({ timeout: 20_000 });
  await page.locator("#spot-name").fill("Port Vell");
  await page.locator("#spot-form button[type=submit]").click();
  const name = page.locator("#spot-guest .guest-name");
  await expect(name).toHaveValue("Mara");
  await page.locator("#spot-guest button[type=submit]").click();
  await expect.poll(() => done).toEqual(["signup", "profiles", "spots"]);
  await expect(page.locator("#spot-name")).toHaveValue("");
});

// supabase-js writes without a user while the session cannot be renewed, for example right after the phone wakes up.
test("Dieselbe Antwort bei einem Konto, das noch da ist: die Sitzung bleibt, und die Nachricht geht mit ihr raus", async ({ page }) => {
  let first = true;
  const done = await mara(page, (table) => (table === "messages" && first ? ((first = false), NO_PROFILE) : null));
  await page.goto(`/${SLUG}`);
  const text = page.locator("#msg-text");
  await expect(text).toBeVisible({ timeout: 20_000 });
  await text.fill("Hopp");
  await text.press("Enter");
  await expect(page.locator("#board-guest .guest-name")).toHaveValue("Mara");
  expect(await session(page)).toBe(OLD);
  await page.locator("#board-guest button[type=submit]").click();
  await expect.poll(() => done).toEqual(["profiles", "messages"]);
  expect(await session(page)).toBe(OLD);
});
