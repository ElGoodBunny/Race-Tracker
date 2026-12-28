// FAQ of a race page (docs/tasks/033-claude-navigation.md). Questions and answers from the #faq part of
// legacy/hamburg-2026.html, rewritten where the legacy described what the page no longer does
// (Claude account, invitation, Garmin link for guests, simulation). Only facts from the content file.

export interface FaqItem {
  q: string;
  a: string;
}

/** "a, b und c", or with another separator "a; b und c" */
function list(xs: string[], sep = ", "): string {
  return xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(sep)} und ${xs.at(-1)}`;
}

/** km for a sentence: one decimal, whole km without ",0" ("5", "7,5"). Semicolons between them, so the decimal comma stays clear (Paket 064). */
const km = (k: number) => k.toLocaleString("de-DE", { maximumFractionDigits: 1 });

export function faqItems(waterKm: number[], seaKm: [number, number][] = [], done = false): FaqItem[] {
  const items: FaqItem[] = [
    {
      q: "Wie genau ist Dimas Position auf der Seite?",
      a: "Sie ist geschätzt. Grundlage sind die Zeit, zu der ich über die Startmatte gehe, und meine geplante Pace. Jede offizielle Zwischenzeit und jede Sichtung meiner Crew korrigiert die Schätzung.",
    },
    {
      q: "Warum zeigt Dimas Uhr eine andere Zeit als die offizielle?",
      a: "Die offizielle Zeit ist die Chipzeit von Matte zu Matte. Die Uhr misst per GPS, nimmt Kurven anders als die vermessene Ideallinie und kommt dadurch auf eine etwas andere Strecke und Zeit.",
    },
    {
      q: "Wie trage ich meinen Spot ein?",
      a: "Im Bereich „An der Strecke“ trägst du ein, wer da steht. Mit dem Regler wählst du deinen Kilometer. Dafür brauchst du den Einladungslink von mir. Beim ersten Mal fragt die Seite nach deinem Namen, ein Konto brauchst du nicht.",
    },
    {
      q: "Wer meldet, dass Dima vorbeigelaufen ist?",
      a: "Nur meine Crew an der Strecke. Eine Meldung verschiebt meine Position für alle, deshalb geht das nur mit freigeschalteter Anmeldung. Sie steht danach auch auf der Pinnwand.",
    },
    {
      q: "Wer sieht, was ich eintrage?",
      a: "Alle, die diese Seite öffnen, sehen die Namen der Spots und die Nachrichten auf der Pinnwand. Schreiben können nur die, die meinen Einladungslink haben. Löschen können du selbst und ich.",
    },
  ];
  if (waterKm.length === 1) {
    items.push({ q: "Wo sind die Erfrischungspunkte?", a: `Es gibt einen Erfrischungspunkt, bei km ${km(waterKm[0])}. Dort laufen alle langsamer, eine gute Stelle zum Anfeuern.` });
  } else if (waterKm.length > 1) {
    items.push({
      q: "Wo sind die Erfrischungspunkte?",
      a: `Es gibt ${waterKm.length} Erfrischungspunkte, bei km ${list(waterKm.map(km), "; ")}. Dort laufen alle langsamer, gute Stellen zum Anfeuern.`,
    });
  }
  // Stretches within 300 m of the OSM coastline (scripts/sea-km.ts, docs/tasks/035-claude-meer-budget.md).
  if (seaKm.length) {
    items.push({ q: "Wo läuft die Strecke am Meer?", a: `Am Meer laufe ich ${list(seaKm.map(([a, b]) => `von km ${km(a)} bis ${km(b)}`))}.` });
  }
  // After the race there is no spot to enter any more.
  return done ? items.filter((i) => i.q !== "Wie trage ich meinen Spot ein?") : items;
}
