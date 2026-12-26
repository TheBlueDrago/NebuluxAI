import React, { useLayoutEffect, useRef, useState } from "react";
import { fitWords } from "@/lib/fitWords";

let pen = null;
const widthIn = (font) => (t) => {
  pen = pen || document.createElement("canvas").getContext("2d");
  pen.font = font;
  return pen.measureText(t).width;
};

// One line of text that's cut at a whole word when there isn't room, also when the room changes (a chat's name in the
// sidebar gets less of it while the buttons beside it show). The whole text shows when you point at it.
export default function WordCut({ text, className = "" }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(text);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const s = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 1;
      if (room > 0) setShown(fitWords(text, room, widthIn(`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`)) || text);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [text]);
  return <span ref={ref} title={shown === text ? undefined : text} className={`truncate ${className}`}>{shown}</span>;
}
