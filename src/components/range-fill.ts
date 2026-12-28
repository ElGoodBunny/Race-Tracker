/** Share of the slider left of the thumb as --fill, for the coloured part of the track (global.css). Firefox draws it itself. */
export function rangeFill(input: HTMLInputElement) {
  const min = Number(input.min);
  input.style.setProperty("--fill", String((Number(input.value) - min) / (Number(input.max) - min)));
}
