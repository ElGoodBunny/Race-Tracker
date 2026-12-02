// Bib on the runner's shirt (docs/tasks/054-claude-startnummer.md): which number, and the canvas it is drawn on.

import { CanvasTexture, SRGBColorSpace, type Texture } from "three";

/**
 * The bib of the race. A value from Supabase wins over the race file as soon as it is set
 * (docs/decisions/2026-11-12-architektur.md). null means no bib, and then the shirt has no bib either.
 */
export function raceBib(file?: string | null, db?: string | null): string | null {
  return db?.trim() || file?.trim() || null;
}

/** Line "Startnummer …, Block …" of the HUD (058), empty without both. bib and block as raceBib returns them. */
export function hudWho(bib: string | null, block: string | null): string {
  return [bib && `Startnummer ${bib}`, block && `Block ${block}`].filter(Boolean).join(", ");
}

/** Canvas in about the aspect of the bib on the shirt: an arc of 1.4 rad on radius 4.48 (6.3 wide), 4 high. */
export const BIB_W = 256;
export const BIB_H = 160;
/** Digits in Geist Mono, weight 600 at most (docs/DESIGN.md). The page waits for this font before it sets a bib. */
export const BIB_FONT = '600 96px "Geist Mono Variable", ui-monospace, monospace';
/** Free space left and right of the number. */
const PAD = 20;

type BibContext = Pick<CanvasRenderingContext2D, "fillStyle" | "font" | "textAlign" | "textBaseline" | "fillRect" | "measureText" | "translate" | "scale" | "fillText">;

/** Draws the number centred on a BIB_W × BIB_H canvas, smaller when it is long. Returns the scale used. */
export function drawBib(ctx: BibContext, text: string, bg: string, ink: string): number {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, BIB_W, BIB_H);
  ctx.fillStyle = ink;
  ctx.font = BIB_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const scale = Math.min(1, (BIB_W - 2 * PAD) / ctx.measureText(text).width);
  // Digits sit a little high on "middle", a few pixels down centres them by eye.
  ctx.translate(BIB_W / 2, BIB_H / 2 + 6);
  ctx.scale(scale, scale);
  ctx.fillText(text, 0, 0);
  return scale;
}

/** The bib as a texture for createRunner. Needs a document, so it runs in the browser only. */
export function bibTexture(text: string, bg: string, ink: string): Texture {
  const c = document.createElement("canvas");
  c.width = BIB_W;
  c.height = BIB_H;
  drawBib(c.getContext("2d")!, text, bg, ink);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
