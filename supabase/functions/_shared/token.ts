// Compares the secrets of the Edge Functions. No imports on purpose, like phone.ts.

const enc = new TextEncoder();
/** Compares hashes byte by byte, so the time does not tell how much of the token was right. */
export async function sameToken(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}
