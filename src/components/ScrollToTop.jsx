import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { hit } from "@/lib/visits";

const getHashId = (hash) => {
  const rawId = hash.slice(1);

  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
};

export default function ScrollToTop() {
  const { pathname, hash, state } = useLocation();
  const navigationType = useNavigationType();
  const first = useRef(true);
  // one count per page opened (numbers only: src/lib/visits.js)
  useEffect(() => { hit(pathname); }, [pathname]);

  useEffect(() => {
    // Back, or Leave in a game: that page puts itself where it was. A page opened at a "#part" by its address counts as
    // POP too, but that one has to go to its part (Settings opens /privacy#team in a new tab).
    const opened = first.current && !!hash;
    first.current = false;
    if ((navigationType === "POP" && !opened) || state?.back) return;

    if (hash) {
      // The page may still be loading, so look for its part for a few seconds.
      const id = getHashId(hash);
      let tries = 0;
      const timer = window.setInterval(() => {
        const part = document.getElementById(id);
        if (part || ++tries > 80) window.clearInterval(timer);
        part?.scrollIntoView({ behavior: opened ? "instant" : "smooth" });
      }, 50);
      return () => window.clearInterval(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash, navigationType]);

  return null;
}
