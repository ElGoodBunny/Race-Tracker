// Details of Impressum and Datenschutz from the build environment (docs/decisions/2026-12-22-rechtliches.md).
import { describe, expect, it } from "vitest";
import { isDraft, legalDetails } from "../src/lib/legal";

const full = {
  LEGAL_NAME: "Vorname Nachname",
  LEGAL_STREET: "Straße 1",
  LEGAL_CITY: "00000 Ort",
  LEGAL_EMAIL: "mail@example.com",
  LEGAL_PHONE: "000",
  LEGAL_AUTHORITY: "Behörde",
  LEGAL_RETENTION: "4 Wochen",
};

describe("legalDetails", () => {
  it("is a draft until every detail is there", () => {
    expect(isDraft(legalDetails(full))).toBe(false);
    for (const key of Object.keys(full).filter((k) => k !== "LEGAL_PHONE")) expect(isDraft(legalDetails({ ...full, [key]: undefined })), key).toBe(true);
  });
  it("does without a phone number", () => {
    expect(isDraft(legalDetails({ ...full, LEGAL_PHONE: undefined }))).toBe(false);
  });
  it("treats blank values as missing", () => {
    expect(legalDetails({ ...full, LEGAL_STREET: "  " }).street).toBeNull();
  });
});
