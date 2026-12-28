// Status card "Wo ist Dima?" (docs/tasks/027-claude-statuskarte.md). Texts and order from renderStatus() in
// legacy/hamburg-2026.html. Pure, so every phase is tested. The page sets everything with textContent.
import type { Phase } from "../estimate";
import { fmtAgo, fmtClock, fmtDay, fmtDur, fmtKm, fmtPace } from "../format";
import type { LiveEstimate } from "./live-estimate";

export interface StatusView {
  /** "live" blinks, "done" is green, "" is neutral. */
  tone: "live" | "done" | "";
  phaseText: string;
  /** Heading of the card. After the finish nobody asks where the runner is. */
  title: string;
  big: string;
  unit: string;
  stats: [label: string, value: string][];
  chip: { kind: "plan" | "official" | "seen" | "live"; text: string };
  /** One sentence, bold parts marked. */
  basis: { text: string; bold?: boolean }[];
  /** Share of the distance, 0 to 1. */
  progress: number;
}

interface Options {
  now: number;
  tz: string;
  targetSec: number;
  distanceKm: number;
  runner: string;
}

/** Whose race it is: "Dimas", "Jonas’". */
export const ownerOf = (runner: string) => (/[sßxz]$/.test(runner) ? `${runner}’` : `${runner}s`);

const pad = (n: number) => String(n).padStart(2, "0");

export function statusView(est: LiveEstimate, { now, tz, targetSec, distanceKm, runner }: Options): StatusView {
  const clock = (ms: number) => fmtClock(ms, tz);
  const pace = (s: number) => `${fmtPace(s)} /km`;
  const title = `Wo ist ${runner}?`;

  if (est.phase === "pre") {
    const u = Math.max(0, est.untilMs ?? est.t0 - now);
    const d = Math.floor(u / 86400000);
    const h = Math.floor((u % 86400000) / 3600000);
    const m = Math.floor((u % 3600000) / 60000);
    const s = Math.floor((u % 60000) / 1000);
    const countdown = h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
    return {
      tone: "",
      phaseText: d > 0 ? `Start in ${d} T ${h} Std` : `Start in ${countdown}`,
      title,
      big: d > 0 ? String(d) : countdown,
      unit: d > 0 ? (d === 1 ? "Tag" : "Tage") : "bis Start",
      stats: [["Start", clock(est.t0)], ["Pace (Plan)", pace(est.pace)], ["Ziel ca.", clock(est.finishAt)]],
      chip: { kind: "plan", text: "Plan" },
      basis: [{ text: "Zielzeit " }, { text: fmtDur(targetSec), bold: true }, { text: ". Am Renntag läuft die Schätzung ab der Startmatte." }],
      progress: 0,
    };
  }

  if (est.phase === "done") {
    return {
      tone: "done",
      phaseText: "Im Ziel",
      title: `${ownerOf(runner)} Ergebnis`,
      big: fmtDur(est.netSec),
      unit: "netto",
      stats: [["Zieleinlauf", clock(est.finishAt)], ["Ø Pace", pace(est.pace)], ["Distanz", `${fmtKm(distanceKm)} km`]],
      chip: { kind: "official", text: "Ziel" },
      basis: [{ text: `Geschafft. Glückwunsch an ${runner}.` }],
      progress: 1,
    };
  }

  // No checkpoint for hours. The estimate still counts, but its km and times would be made up.
  if (est.phase === "stale") {
    return {
      tone: "",
      phaseText: "Keine Daten",
      title,
      big: "k. A.",
      unit: "",
      stats: [["Start am", fmtDay(est.t0, tz)], ["Startzeit", clock(est.t0)], ["Zielzeit", fmtDur(targetSec)]],
      chip: { kind: "plan", text: "Plan" },
      basis: [{ text: "Gerade kommt nichts von der Strecke an. Sobald etwas da ist, steht es hier." }],
      progress: 0,
    };
  }

  const forecast = `Prognose ${fmtDur(est.netSec)}.`;
  if (est.live) {
    const { measured, km, at } = est.live;
    return {
      tone: "live",
      phaseText: est.phase === "arriving" ? "Gleich im Ziel" : measured ? "Live · gemessen" : "Live · geschätzt",
      title,
      big: fmtKm(est.km),
      unit: "km",
      stats: [["Laufzeit", fmtDur(est.elapsedSec ?? 0)], ["Ø Pace", pace(est.pace)], ["Ziel ca.", clock(est.finishAt)]],
      chip: { kind: "live", text: measured ? "Live-Daten" : "Live-Daten unterbrochen" },
      basis: measured
        ? [{ text: "Letzte Messung " }, { text: fmtAgo(now - at), bold: true }, { text: `. ${forecast}` }]
        : [{ text: "Zuletzt gemessen bei " }, { text: `km ${fmtKm(km)}`, bold: true }, { text: `, ${fmtAgo(now - at)}. ${forecast}` }],
      progress: Math.min(1, Math.max(0, est.km / distanceKm)),
    };
  }

  const last = est.last;
  return {
    tone: "live",
    phaseText: est.phase === "arriving" ? "Gleich im Ziel" : "Live · geschätzt",
    title,
    big: fmtKm(est.km),
    unit: "km",
    stats: [["Laufzeit", fmtDur(est.elapsedSec ?? 0)], ["Pace", pace(est.pace)], ["Ziel ca.", clock(est.finishAt)]],
    chip: last ? (last.src === "official" ? { kind: "official", text: "Offizielle Zwischenzeit" } : { kind: "seen", text: "Sichtung" }) : { kind: "plan", text: "Plan" },
    basis: last
      ? [{ text: "Zuletzt bestätigt bei " }, { text: `km ${fmtKm(last.km)}`, bold: true }, { text: `, ${fmtAgo(now - last.t)}. ${forecast}` }]
      : [{ text: `Noch keine Bestätigung von der Strecke, geschätzt aus der Zielzeit ${fmtDur(targetSec)}.` }],
    progress: Math.min(1, Math.max(0, est.km / distanceKm)),
  };
}

/** Main action of the hero (docs/tasks/029-claude-hero.md). The legacy page knew only before, live and done, "stale" counted as before. */
export function heroAction(phase: Phase): { label: string; href: string } {
  if (phase === "run" || phase === "arriving") return { label: "Live verfolgen", href: "#live" };
  if (phase === "done") return { label: "Zeiten ansehen", href: "#ergebnis" };
  return { label: "Spot setzen", href: "#spots" };
}

/** Title and line of the closing section per phase, from the legacy page (docs/tasks/033-claude-navigation.md). Live without "geschätzte": the position can be measured. */
export function finalText(phase: Phase): { title: string; sub: string } {
  if (phase === "run" || phase === "arriving") return { title: "Ich bin gerade unterwegs", sub: "Meine Position und die Zeit bis zu deinem Spot stehen ganz oben." };
  if (phase === "done") return { title: "Danke fürs Anfeuern", sub: "Alle Zwischenzeiten und die Strecke findest du weiter oben." };
  return { title: "Wir sehen uns an der Strecke", sub: "Setz deinen Spot, dann weißt du auf die Minute, wann ich bei dir bin." };
}
