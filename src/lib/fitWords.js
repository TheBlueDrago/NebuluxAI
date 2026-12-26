// The start of a text that fits in `width`, ended at a whole word with "…" (CSS cuts in the middle of one). `measure`
// gives a text's width. "" when not even the first word fits.
export function fitWords(text, width, measure) {
  const t = String(text || "");
  if (measure(t) <= width) return t;
  const words = t.split(/\s+/);
  for (let n = words.length - 1; n > 0; n--) {
    const cut = words.slice(0, n).join(" ").replace(/[\s,;:.…-]+$/, "") + "…";
    if (measure(cut) <= width) return cut;
  }
  return "";
}
