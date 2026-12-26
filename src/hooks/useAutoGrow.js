import { useLayoutEffect, useRef } from "react";

// A message box gets taller as you type, up to its own max-height, and goes back when it's emptied.
// (Without this a long message was squeezed into one line.) A hint that needs two lines on a narrow
// screen gets them too, instead of being cut in half.
export function growBox(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.overflowY = "hidden";
  const full = el.scrollHeight;
  // Not on screen right now (a closed panel): there's nothing to measure, keep its normal size.
  if (!full) {
    el.style.overflowY = "";
    return;
  }
  el.style.height = `${full + el.offsetHeight - el.clientHeight}px`;
  // A scrollbar only once it has reached its tallest.
  el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? "auto" : "hidden";
}

// ref: the textarea. value and hint: whatever changes what it holds.
export function useAutoGrow(ref, value, hint = "") {
  const width = useRef(0);
  useLayoutEffect(() => {
    growBox(ref.current);
  }, [ref, value, hint]);
  // Turning the phone or opening a panel changes how the words wrap.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(() => {
      if (el.clientWidth === width.current) return;
      width.current = el.clientWidth;
      growBox(el);
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref]);
}
