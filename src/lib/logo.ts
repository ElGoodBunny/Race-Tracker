// The logo: an R made of running track lanes, from the start line up, round the bend and out to the finish line
// (docs/decisions/2026-12-28-logo.md). Drawn on 1024 x 1024. public/favicon*.svg carry the same path, tests/logo.test.ts compares.

/** Colours a visitor can choose from. The first one is the default. Values in tokens.css (`--logo-bg`, `--logo-fg`). */
export const LOGOS = [
  { name: "blau", label: "Blau" },
  { name: "hell", label: "Hell" },
  { name: "schwarz", label: "Schwarz" },
] as const;
export type LogoName = (typeof LOGOS)[number]["name"];

/** End of the file names: favicon.svg, favicon-hell.svg, icon-512-schwarz.png, apple-touch-icon-hell.png, app-hell.webmanifest. */
export const logoSuffix = (name: LogoName) => (name === LOGOS[0].name ? "" : `-${name}`);

export const LOGO_PATHS = {
  /** From about 48 px on. */
  threeLanes: "M176.3 839.5L176.3 399.5A215 215 0 0 1 391.3 184.5L571.3 184.5A251 251 0 0 1 703.5 648.9L855.7 839.5L786.6 839.5L617 627.1A197 197 0 0 0 571.3 238.5L391.3 238.5A161 161 0 0 0 230.3 399.5L230.3 839.5ZM254.3 839.5L254.3 399.5A137 137 0 0 1 391.3 262.5L571.3 262.5A173 173 0 0 1 571.4 608.5L755.9 839.5L686.8 839.5L494.2 598.3A27 27 0 0 1 515.3 554.5L571.3 554.5A119 119 0 0 0 571.3 316.5L391.3 316.5A83 83 0 0 0 308.3 399.5L308.3 839.5ZM332.3 839.5L332.3 399.5A59 59 0 0 1 391.3 340.5L571.3 340.5A95 95 0 0 1 571.3 530.5L515.3 530.5A51 51 0 0 0 475.4 613.3L656.1 839.5L586.9 839.5L433.2 647A105 105 0 0 1 515.3 476.5L571.3 476.5A41 41 0 0 0 571.3 394.5L391.3 394.5A5 5 0 0 0 386.3 399.5L386.3 839.5Z",
  /** Below that the gaps between three lanes close. */
  twoLanes: "M176.3 839.5L176.3 399.5A215 215 0 0 1 391.3 184.5L571.3 184.5A251 251 0 0 1 703.5 648.9L855.7 839.5L740.5 839.5L546.5 596.5L571.3 596.5A161 161 0 0 0 571.3 274.5L391.3 274.5A125 125 0 0 0 266.3 399.5L266.3 839.5ZM296.3 839.5L296.3 399.5A95 95 0 0 1 391.3 304.5L571.3 304.5A131 131 0 0 1 571.3 566.5L515.3 566.5A15 15 0 0 0 503.6 590.9L702.1 839.5L586.9 839.5L433.2 647A105 105 0 0 1 515.3 476.5L571.3 476.5A41 41 0 0 0 571.3 394.5L391.3 394.5A5 5 0 0 0 386.3 399.5L386.3 839.5Z",
};
