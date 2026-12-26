import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { arcadeAddress, readArcadeAddress } from "@/lib/arcade";

// The Arcade's section and search, kept in the address, so the Back button, or leaving a game, shows the same ones
// again. Used by the Arcade in the app (pages/chat/GamesFront.jsx, base "/chat/games") and the public one
// (pages/Arcade.jsx, base "/arcade").
export function useArcadeSearch(base, sections) {
  const navigate = useNavigate();
  const location = useLocation();
  const { cat, q: asked } = readArcadeAddress(location.search, sections);
  const [q, setQ] = useState(asked);
  const written = useRef(location.search); // the address this page wrote itself
  const catRef = useRef(cat);
  catRef.current = cat;
  const write = (c, s) => {
    const search = arcadeAddress(c, s, base).slice(base.length);
    if (search === window.location.search) return;
    written.current = search;
    navigate(base + search, { replace: true });
  };
  // Typing goes into the address a moment later, not on every letter (browsers limit that).
  useEffect(() => {
    const t = setTimeout(() => write(catRef.current, q), 400);
    return () => clearTimeout(t);
  }, [q]);
  // The Back button or the menu changed the address: show what it says.
  useEffect(() => {
    if (location.search === written.current) return;
    written.current = location.search;
    setQ(readArcadeAddress(location.search, sections).q);
  }, [location.search]);
  return { cat, q, setQ, write };
}
