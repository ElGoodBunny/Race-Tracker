// Build time only: a race's own recording, for the result (ResultCourse.astro, Splits.astro).
import { existsSync, readFileSync } from "node:fs";
import type { ReplaySample } from "./replay";
import { replaySamples } from "./result";

/** Empty without an own one: the 3D view plays Hamburg on other courses, as a result that would be wrong. */
export function ownRecording(slug: string): ReplaySample[] {
  const file = `public/data/${slug}/replay.json`;
  return existsSync(file) ? replaySamples(JSON.parse(readFileSync(file, "utf8"))) : [];
}
