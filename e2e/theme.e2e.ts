import { expect, test, type Page } from "@playwright/test";

type RGB = [number, number, number];

// Die Punkte wurden anhand der Barcelona-Szenenkoordinaten (Meer südlich der Küste, freie Fläche im Stadtgebiet)
// gewählt und über view.screenOf auf die Übersicht projiziert.
// Das Meer trägt --ocean (src/lib/view3d/sea.ts), nicht --water wie Teiche und Flüsse.
const WATER_POINT: [number, number] = [3000, -1000];
const GROUND_POINT: [number, number] = [4000, 7000];

async function pixelAt(page: Page, point: [number, number]): Promise<RGB> {
  const [x, y] = await page.evaluate(([wx, wy]) => (window as any).__live.view.screenOf(wx, wy), point);
  const image = await page.screenshot({ clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 } });
  return page.evaluate(async (base64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    const { data } = context.getImageData(0, 0, 1, 1);
    return [data[0], data[1], data[2]] as [number, number, number];
  }, image.toString("base64"));
}

function expectColor(layer: string, theme: string, actual: RGB, expected: RGB) {
  for (let channel = 0; channel < 3; channel++) {
    expect(Math.abs(actual[channel] - expected[channel]), `${layer}, ${theme}: erwartet rgb(${expected.join(", ")}), gelesen rgb(${actual.join(", ")})`).toBeLessThanOrEqual(3);
  }
}

test("Wasser und Boden folgen dem Systemthema", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dev/live?race=barcelona-2027");
  await page.waitForFunction(() => (window as any).__live?.view);
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    const live = (window as any).__live;
    live.pause();
    live.view.setMode("overview");
  });
  await page.waitForTimeout(2500);

  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const rgb = (name: string) => style.getPropertyValue(name).trim();
    return { water: rgb("--ocean"), ground: rgb("--ground") };
  });
  const colors = (hex: string): RGB => hex.match(/[0-9a-f]{2}/gi)!.slice(0, 3).map((part) => parseInt(part, 16)) as RGB;
  const read = async () => ({ water: await pixelAt(page, WATER_POINT), ground: await pixelAt(page, GROUND_POINT) });
  const check = (theme: string, actual: Awaited<ReturnType<typeof read>>, expected: { water: string; ground: string }) => {
    console.log(theme, JSON.stringify(actual));
    expectColor("Wasser", theme, actual.water, colors(expected.water));
    expectColor("Boden", theme, actual.ground, colors(expected.ground));
  };

  check("hell", await read(), tokens);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(250);
  check("dunkel", await read(), await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return { water: style.getPropertyValue("--ocean").trim(), ground: style.getPropertyValue("--ground").trim() };
  }));
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(250);
  check("hell nach Rückwechsel", await read(), tokens);
});
