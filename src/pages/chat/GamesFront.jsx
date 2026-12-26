import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { Sparkles as StardustIcon } from "lucide-react";
import { gameThumb } from "@/lib/gameThumbs";
import SocialPanel from "@/components/games/SocialPanel";
import FriendsRow from "@/components/games/FriendsRow";
import { motion, AnimatePresence } from "framer-motion";
import {
  Menu, Search, Plus, Shirt, Users, ShoppingBag, Settings, Gamepad2, Flame, Sparkles, Ghost, Crosshair,
  Puzzle, Car, Trophy, Sword, Compass, Brain, Zap, Play, Home as HomeIcon, Loader2,
} from "lucide-react";
import { useAppShell } from "@/components/AppShellContext";
import { base44 } from "@/api/base44Client";
import Sidebar from "@/components/Sidebar";
import ThemeToggle from "@/components/ThemeToggle";
import { onGamesChanged } from "@/lib/gameEvents";
import { builtInGameEntities } from "@/lib/builtInGames";
import { arcade, arcadeAddress, readArcadeAddress, findGames } from "@/lib/arcade";

const GENRES = [
  { id: "io", label: ".io", icon: Zap },
  { id: "shooting", label: "Shooting", icon: Crosshair },
  { id: "horror", label: "Horror", icon: Ghost },
  { id: "action", label: "Action", icon: Sword },
  { id: "arcade", label: "Arcade", icon: Gamepad2 },
  { id: "puzzle", label: "Puzzle", icon: Puzzle },
  { id: "racing", label: "Racing", icon: Car },
  { id: "sports", label: "Sports", icon: Trophy },
  { id: "adventure", label: "Adventure", icon: Compass },
  { id: "strategy", label: "Strategy", icon: Brain },
];
const GENRE_LABEL = Object.fromEntries(GENRES.map((g) => [g.id, g.label]));
const RAILS = [
  { id: "home", label: "Home", icon: HomeIcon },
  { id: "new", label: "New", icon: Sparkles },
  { id: "top", label: "Top", icon: Flame },
  ...GENRES,
];
const SECTIONS = RAILS.map((r) => r.id);

const THUMB = {
  io: "from-fuchsia-500 to-indigo-500",
  shooting: "from-red-500 to-orange-500",
  horror: "from-purple-700 to-slate-900",
  action: "from-amber-500 to-rose-500",
  arcade: "from-cyan-500 to-blue-500",
  puzzle: "from-emerald-500 to-teal-500",
  racing: "from-yellow-500 to-orange-500",
  sports: "from-green-500 to-emerald-600",
  adventure: "from-teal-500 to-cyan-600",
  strategy: "from-slate-500 to-slate-700",
};
const thumb = (g) => THUMB[g.genre] || "from-indigo-500 to-fuchsia-500";
const genreIcon = (g) => (GENRES.find((x) => x.id === g.genre) || {}).icon || Gamepad2;
// A game without a screenshot shows its kind's icon (no emoji pictures).
const GENRE_PIC = {};
function GenreArt({ g, big }) {
  const Icon = genreIcon(g), pic = GENRE_PIC[g.genre], shot = gameThumb(g.name);
  if (shot) return <img src={shot} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />;
  return pic ? (
    <span className={`${big ? "text-7xl" : "text-5xl"} drop-shadow-lg transition-transform duration-200 group-hover:scale-110`} aria-hidden="true">{pic}</span>
  ) : (
    <Icon className={`${big ? "w-20 h-20" : "w-12 h-12"} keep-color text-white/85 drop-shadow-lg transition-transform duration-200 group-hover:scale-110`} />
  );
}

// Every genre shares one gradient, so a genre row of same-genre games looked
// like the same tile repeated. Hashing the name into a hue shift gives each
// game its own tint of that genre's palette without needing real cover art.
function nameHue(name) {
  let h = 0;
  for (let i = 0; i < (name || "").length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 360;
}
const thumbStyle = (g) => ({ filter: `hue-rotate(${nameHue(g.name) - 180}deg)` });

const isNew = (g) => g.created_date && Date.now() - new Date(g.created_date).getTime() < 7 * 24 * 60 * 60 * 1000;

function NewBadge() {
  return (
    <span className="absolute z-10 top-2 left-2 px-1.5 py-0.5 rounded bg-emerald-500 text-[9px] font-bold uppercase tracking-wider text-white shadow">
      New
    </span>
  );
}

function GameCard({ g, onPlay }) {
  return (
    <button onClick={() => onPlay(g.name)} className="group text-left">
      <div
        className={`relative aspect-square rounded-xl bg-gradient-to-br ${thumb(g)} overflow-hidden ring-1 ring-white/10 transition-transform duration-200 group-hover:scale-[1.04] group-hover:ring-white/25`}
        style={thumbStyle(g)}
      >
        {isNew(g) && <NewBadge />}
        <div className="absolute inset-0 flex items-center justify-center">
          <GenreArt g={g} />
        </div>
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
          <div className="opacity-0 group-hover:opacity-100 transition-opacity w-10 h-10 rounded-full bg-white/90 flex items-center justify-center">
            <Play className="w-5 h-5 text-slate-900" />
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-xs font-medium text-slate-200 truncate">{g.title || g.name}</p>
      <p className="text-xs text-slate-400">{g.nowPlaying ? <span className="text-emerald-400 font-semibold">● {g.nowPlaying} playing · </span> : null}{GENRE_LABEL[g.genre] || "Game"} · {g.plays ? `${g.plays.toLocaleString()} play${g.plays === 1 ? "" : "s"}` : "New"}</p>
    </button>
  );
}

function FeaturedCard({ g, onPlay }) {
  return (
    <button onClick={() => onPlay(g.name)} className="group text-left w-full">
      <div
        className={`relative aspect-video rounded-2xl bg-gradient-to-br ${thumb(g)} overflow-hidden ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-[1.02]`}
        style={thumbStyle(g)}
      >
        <span className="absolute z-10 top-3 left-3 text-xs font-bold uppercase tracking-wider bg-black/40 px-2 py-1 rounded text-white/90">#1 Featured</span>
        <div className="absolute inset-0 flex items-center justify-center">
          <GenreArt g={g} big />
        </div>
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
          <div className="opacity-0 group-hover:opacity-100 transition-opacity w-16 h-16 rounded-full bg-white/90 flex items-center justify-center">
            <Play className="w-8 h-8 text-slate-900" />
          </div>
        </div>
        <div className="absolute bottom-3 left-3 right-3">
          <p className="text-2xl font-extrabold text-white drop-shadow truncate" style={{ color: "#fff" }}>{g.title || g.name}</p>
          <p className="text-xs text-white/80" style={{ color: "rgba(255,255,255,.85)" }}>{GENRE_LABEL[g.genre] || "Game"} · {g.plays ? `${g.plays.toLocaleString()} play${g.plays === 1 ? "" : "s"}` : "New"}</p>
        </div>
      </div>
    </button>
  );
}

function EmptyState({ onCreate }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-indigo-500 flex items-center justify-center mb-4">
        <Gamepad2 className="w-8 h-8 text-white" />
      </div>
      <h2 className="text-xl font-bold text-white">No games yet</h2>
      <p className="text-slate-500 text-sm mt-1">Be the first to create a game with AI.</p>
      <button
        onClick={onCreate}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition-opacity"
      >
        <Plus className="w-4 h-4" /> Create a game
      </button>
    </div>
  );
}

export default function GamesFront() {
  const shell = useAppShell();
  const { sidebarOpen, setSidebarOpen, openProfile, avatarInitial, lightMode, toggleLight, navigate, goGameDesigner, conv, credits, isAdmin } = shell;
  const [rawGames, setGames] = useState(arcade.games || []);
  const [loading, setLoading] = useState(!arcade.games);
  // The section and the search are in the address (lib/arcade.js), so coming back from a game shows them again.
  const location = useLocation();
  const { cat, q: askedQ } = readArcadeAddress(location.search, SECTIONS);
  const [q, setQ] = useState(askedQ);
  const mainRef = useRef(null);
  const written = useRef(location.search); // the address this page wrote itself
  const catRef = useRef(cat);
  catRef.current = cat;
  const write = (c, s) => {
    const to = arcadeAddress(c, s);
    const search = to.slice("/chat/games".length);
    if (search === window.location.search) return;
    written.current = search;
    navigate(to, { replace: true });
  };
  // Typing goes into the address a moment later, not on every letter (browsers limit that).
  useEffect(() => {
    const t = setTimeout(() => write(catRef.current, q), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  // The Back button or the menu changed the address: show what it says.
  useEffect(() => {
    if (location.search === written.current) return;
    written.current = location.search;
    setQ(readArcadeAddress(location.search, SECTIONS).q);
  }, [location.search]);
  // A section shows all of its games: a search typed before is over.
  const openSection = (id) => {
    setQ("");
    write(id, "");
    mainRef.current?.scrollTo({ top: 0 });
  };
  // Back from a game (its Leave button, or the browser's Back): where you were on the page.
  const back = useNavigationType() === "POP" || !!location.state?.back;
  useLayoutEffect(() => {
    if (back && arcade.scroll && mainRef.current) mainRef.current.scrollTop = arcade.scroll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [social, setSocial] = useState(null);
  // Your Stardust, shown in the top bar (refreshed when the Avatar/Shop/Friends panel closes).
  const [stardust, setStardust] = useState(null);
  useEffect(() => {
    if (!shell.currentUser || social) return;
    base44.functions.invoke("social", { action: "shop" }).then((r) => setStardust(r?.data?.nebux ?? null)).catch(() => {});
  }, [shell.currentUser, social]);
  // How many people are in each game right now (functions/.../social.js), shown on the tiles.
  const [nowPlaying, setNowPlaying] = useState(arcade.nowPlaying);
  useEffect(() => {
    const load = () => base44.functions.invoke("social", { action: "playingCounts" }).then((r) => setNowPlaying((arcade.nowPlaying = r?.data?.counts || {}))).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);
  const games = useMemo(() => rawGames.map((g) => ({ ...g, nowPlaying: nowPlaying[g.name] || 0 })), [rawGames, nowPlaying]); // "avatar" | "friends" panel

  // A failed load keeps the games that are already there and tries again a few seconds later.
  const again = useRef(0);
  const load = async (tries = 0) => {
    clearTimeout(again.current);
    const builtIns = builtInGameEntities();
    try {
      const [list, counts] = await Promise.all([
        base44.entities.PublishedGame.list("-plays", 500),
        // Plays to show and rank by: `totals` (functions/game-plays.js) counts on the server and
        // ignores the plays field owners can edit on their own game's record.
        base44.functions.invoke("game-plays").then((r) => r.data || {}).catch(() => ({})),
      ]);
      const real = (list || []).filter((g) => !g.hidden && !(counts.takenDown || []).includes(g.name)).map((g) => ({ ...g, plays: counts.totals ? counts.totals[g.name] || 0 : (g.plays || 0) + ((counts.plays || {})[g.name] || 0) }));
      const realNames = new Set(real.map((g) => g.name));
      arcade.games = [...builtIns.filter((g) => !realNames.has(g.name)), ...real];
      setGames(arcade.games);
    } catch {
      setGames(arcade.games || builtIns);
      if (tries < 3) again.current = setTimeout(() => load(tries + 1), 3000 * (tries + 1));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    const off = onGamesChanged(() => load());
    return () => {
      clearTimeout(again.current);
      off?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Games this account has saved progress in (functions/.../game-save.js), for "Continue playing". Back from a
  // game, the list from before shows meanwhile, and the new one waits a moment for that game's last save.
  const [progressIn, setProgressIn] = useState(arcade.progress || []);
  useEffect(() => {
    let t = 0, alive = true;
    const ask = (tries) =>
      base44.functions
        .invoke("game-save", { action: "names" })
        .then((r) => {
          if (!Array.isArray(r.data?.names)) return;
          arcade.progress = r.data.names;
          if (alive) setProgressIn(arcade.progress);
        })
        .catch((e) => {
          if (alive && tries < 3 && e?.response?.status !== 401) t = setTimeout(() => ask(tries + 1), 3000 * (tries + 1));
        });
    t = setTimeout(() => ask(0), arcade.progress ? 1200 : 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);
  const continuing = useMemo(() => progressIn.map((n) => games.find((g) => g.name === n)).filter(Boolean).slice(0, 6), [progressIn, games]);

  const inSection = useMemo(() => {
    if (cat === "new") return [...games].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
    if (cat === "top") return [...games].sort((a, b) => (b.plays || 0) - (a.plays || 0));
    if (GENRES.some((x) => x.id === cat)) return games.filter((x) => x.genre === cat);
    return games;
  }, [games, cat]);
  // Typing searches every game, whichever section is open. null: nothing typed.
  const found = useMemo(() => findGames(games, q, GENRE_LABEL), [games, q]);

  // Like other game platforms: the games with the most people in them right now first, then most played.
  const ranked = useMemo(() => [...games].sort((a, b) => b.nowPlaying - a.nowPlaying || (b.plays || 0) - (a.plays || 0)), [games]);
  // The top game by plays. (A record's own "featured" field isn't used: owners can set it on
  // their own games.)
  const featured = useMemo(() => ranked[0] || null, [ranked]);
  const mediumTop = useMemo(() => ranked.filter((g) => g.id !== (featured && featured.id)).slice(0, 5), [ranked, featured]);
  const showTop = cat === "home";
  const play = (name) => {
    write(cat, q);
    arcade.at = arcadeAddress(cat, q);
    arcade.scroll = mainRef.current?.scrollTop || 0;
    navigate(`/chat/game/${name}`);
  };
  // Enter: the only match opens; with more, the first one is picked, so Enter again opens it.
  const enter = (e) => {
    e.preventDefault();
    write(cat, q);
    if (!found) return;
    if (found.length === 1) return play(found[0].name);
    if (!found.length) return;
    mainRef.current?.scrollTo({ top: 0 });
    mainRef.current?.querySelector("[data-results] button")?.focus();
  };
  const searchBox = (
    <form onSubmit={enter} role="search" className="flex items-center gap-2 bg-white/5 border border-white/10 focus-within:border-white/40 rounded-lg px-3 h-9 transition-colors">
      <Search className="w-4 h-4 text-slate-400" />
      <input
        type="search"
        enterKeyHint="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search"
        aria-label="Search games"
        className="bg-transparent outline-none text-sm flex-1 min-w-0 h-full text-slate-100 placeholder:text-slate-500"
      />
    </form>
  );
  return (
    <div className="games-home h-[100dvh] flex flex-col bg-[#232527] text-slate-100 overflow-hidden relative">
      {sidebarOpen && <Sidebar />}

      {/* Top bar */}
      <header className="h-14 shrink-0 flex items-center gap-2 sm:gap-3 px-3 sm:px-4 border-b border-black/40 bg-[#191b1d] z-30">
        <button onClick={() => setSidebarOpen((o) => !o)} className="p-2 rounded-lg hover:bg-white/10 transition-colors" title="Menu" aria-label="Menu: chats and tools">
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-fuchsia-500 to-indigo-500 flex items-center justify-center">
            <Gamepad2 className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold tracking-tight hidden sm:inline">Nebulux <span className="text-fuchsia-400">Games</span></span>
        </div>
        {/* Phones: the search gets its own full-width row under the bar (in the bar it was squeezed to a sliver) */}
        <div className="flex-1 sm:hidden" />
        <div className="hidden sm:block flex-1 min-w-0 max-w-md mx-auto">{searchBox}</div>
        {shell.currentUser && stardust !== null && (
          <button onClick={() => setSocial("shop")} title="Stardust: open the Shop" className="shrink-0 inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold">
            <StardustIcon className="w-4 h-4" aria-hidden="true" /> {stardust.toLocaleString()}
          </button>
        )}
        {shell.currentUser && (
          <>
            <button onClick={() => setSocial("avatar")} title="Your avatar" className="shrink-0 hidden sm:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold">
              <Shirt className="w-4 h-4" /> <span className="hidden md:inline">Avatar</span>
            </button>
            <button onClick={() => setSocial("friends")} title="Friends" className="shrink-0 hidden sm:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold">
              <Users className="w-4 h-4" /> <span className="hidden md:inline">Friends</span>
            </button>
          </>
        )}
        <ThemeToggle light={lightMode} onToggle={toggleLight} />
        <button
          onClick={goGameDesigner}
          title="Create a game"
          className="shrink-0 inline-flex items-center gap-1.5 pl-2.5 pr-2.5 sm:pr-3 h-9 rounded-full bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Create</span>
        </button>
        <div className="relative shrink-0">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="keep-color w-9 h-9 rounded-full bg-gradient-to-br from-indigo-600 to-fuchsia-600 flex items-center justify-center text-sm font-bold text-white"
            title="Account" aria-label="Your profile and settings"
          >
            {avatarInitial}
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="absolute right-0 mt-2 w-48 bg-slate-900 border border-white/10 rounded-xl shadow-2xl py-1 z-50"
              >
                <button
                  onClick={() => { setMenuOpen(false); openProfile("main"); }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-white/10 transition-colors"
                >
                  <Settings className="w-4 h-4" /> Settings
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>
      <div className="sm:hidden shrink-0 px-3 py-2 border-b border-black/40 bg-[#191b1d]">{searchBox}</div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left rail */}
        <nav className="w-16 sm:w-52 shrink-0 border-r border-black/40 bg-[#191b1d] overflow-y-auto sidebar-scroll py-2">
          {shell.currentUser && (
            <div className="pb-2 mb-2 border-b border-white/10">
              {[
                ["avatar", "Avatar", Shirt],
                ["shop", "Shop", ShoppingBag],
                ["friends", "Friends", Users],
              ].map(([id, label, Icon]) => (
                <button key={id} onClick={() => setSocial(id)} title={label} aria-label={label} className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/5 transition-colors">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="hidden sm:inline font-medium">{label}</span>
                </button>
              ))}
            </div>
          )}
          {RAILS.map((r) => {
            const Icon = r.icon;
            const active = !found && cat === r.id;
            return (
              <button
                key={r.id}
                onClick={() => openSection(r.id)}
                title={r.label}
                aria-label={r.label}
                aria-pressed={active}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm transition-colors ${active ? "bg-white/10 text-white" : "text-slate-400 hover:text-slate-200 hover:bg-white/5"}`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="hidden sm:inline">{r.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main */}
        <main ref={mainRef} className="flex-1 overflow-y-auto sidebar-scroll p-4 sm:p-6">
          {loading ? (
            <div className="flex items-center justify-center h-full text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : games.length === 0 ? (
            <EmptyState onCreate={goGameDesigner} />
          ) : found ? (
            <section data-results>
              <h2 className="text-sm font-semibold text-slate-300 mb-3 break-words" role="status">
                {found.length ? `${found.length} game${found.length === 1 ? "" : "s"} for "${q.trim()}"` : `No games match "${q.trim()}"`}
              </h2>
              {found.length ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {found.map((g) => (
                    <GameCard key={g.id || g.name} g={g} onPlay={play} />
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 text-sm">Check the spelling, or try a kind of game, like racing or puzzle.</p>
              )}
              <button onClick={() => openSection(cat)} className="mt-5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-semibold text-slate-200 transition-colors">
                Clear search
              </button>
            </section>
          ) : (
            <>
              {showTop && shell.currentUser && <FriendsRow onAdd={() => setSocial("friends")} onPlay={play} />}
              {showTop && continuing.length > 0 && (
                <section className="mb-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300 mb-3">
                    <Play className="w-4 h-4 text-emerald-400" /> Continue playing
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {continuing.map((g) => (
                      <GameCard key={g.id || g.name} g={g} onPlay={play} />
                    ))}
                  </div>
                </section>
              )}
              {showTop && games.length > 0 && (
                <section className="mb-6">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300 mb-3">
                    <Flame className="w-4 h-4 text-orange-400" /> Top Games
                  </h2>
                  <div className="flex flex-col lg:flex-row gap-4">
                    {featured && (
                      <div className="lg:w-[42%]">
                        <FeaturedCard g={featured} onPlay={play} />
                      </div>
                    )}
                    <div className="lg:flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {mediumTop.map((g) => (
                        <GameCard key={g.id} g={g} onPlay={play} />
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {cat === "home" ? (
                GENRES.map((genre) => {
                  const list = games.filter((g) => g.genre === genre.id);
                  if (!list.length) return null;
                  const Icon = genre.icon;
                  return (
                    <section key={genre.id} className="mb-6">
                      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300 mb-3">
                        <Icon className="w-4 h-4" /> {genre.label}
                      </h2>
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                        {list.map((g) => (
                          <GameCard key={g.id} g={g} onPlay={play} />
                        ))}
                      </div>
                    </section>
                  );
                })
              ) : (
                <section>
                  <h2 className="text-sm font-semibold text-slate-300 mb-3">{RAILS.find((r) => r.id === cat)?.label} Games</h2>
                  {inSection.length ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                      {inSection.map((g) => (
                        <GameCard key={g.id} g={g} onPlay={play} />
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500 text-sm">No games here yet.</p>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>
      {social && <SocialPanel tab={social} onClose={() => setSocial(null)} onPlay={(name) => { setSocial(null); play(name); }} />}
    </div>
  );
}