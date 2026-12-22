// Details for Impressum and Datenschutz (docs/decisions/2026-12-22-rechtliches.md). They come from the build
// environment (.env or the build variables at Cloudflare) and not from the repo: the repo is public, and an address
// would stay in its history for good. Used only in Astro frontmatter, so at build time.
// Without a value the pages show a marked placeholder and a draft note.

const value = (v: string | undefined): string | null => v?.trim() || null;

// One by one: Astro fills in private variables only where they are named, not in import.meta.env as a whole.
const buildEnv: Record<string, string | undefined> = {
  LEGAL_NAME: import.meta.env.LEGAL_NAME,
  LEGAL_STREET: import.meta.env.LEGAL_STREET,
  LEGAL_CITY: import.meta.env.LEGAL_CITY,
  LEGAL_EMAIL: import.meta.env.LEGAL_EMAIL,
  LEGAL_PHONE: import.meta.env.LEGAL_PHONE,
  LEGAL_AUTHORITY: import.meta.env.LEGAL_AUTHORITY,
  LEGAL_RETENTION: import.meta.env.LEGAL_RETENTION,
};

export function legalDetails(env = buildEnv) {
  return {
    name: value(env.LEGAL_NAME),
    street: value(env.LEGAL_STREET),
    city: value(env.LEGAL_CITY),
    email: value(env.LEGAL_EMAIL),
    /** Optional, the line is left out without it. */
    phone: value(env.LEGAL_PHONE),
    /** Data protection authority of the federal state Dima lives in. */
    authority: value(env.LEGAL_AUTHORITY),
    /** How long entries and guest accounts stay after a race, as in "4 Wochen". */
    retention: value(env.LEGAL_RETENTION),
  };
}

export type LegalDetails = ReturnType<typeof legalDetails>;

export const isDraft = ({ phone, ...required }: LegalDetails) => Object.values(required).some((v) => v === null);
