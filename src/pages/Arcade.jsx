import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { Gamepad2, Play, Search, Loader2, Sparkles, Circle, Target, Ghost, Swords, Puzzle, CarFront, Volleyball, Map as MapIcon, Crown } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { builtInGameEntities } from "@/lib/builtInGames";
import PublicLayout from "@/components/PublicLayout";
import { GAME_THUMBS } from "@/lib/gameThumbs";
import { featuredGame } from "@/lib/examples";
import { watchLiveGames, liveKey } from "@/lib/liveGames";
import { arcade, arcadeAddress, leftArcadeAt, findGames } from "@/lib/arcade";
import { useArcadeSearch } from "@/hooks/useArcadeSearch";

const GENRES = ["io", "shooting", "horror", "action", "arcade", "puzzle", "racing", "sports", "adventure", "strategy"];
const GENRE_LABEL = { io: ".io" };
const label = (g) => GENRE_LABEL[g] || g.charAt(0).toUpperCase() + g.slice(1);
const KINDS = Object.fromEntries(GENRES.map((g) => [g, label(g)]));
// A picture for each kind of game on its card.
const ICON = { io: Circle, shooting: Target, horror: Ghost, action: Swords, arcade: Gamepad2, puzzle: Puzzle, racing: CarFront, sports: Volleyball, adventure: MapIcon, strategy: Crown };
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


// Public arcade: our own games and the ones people make with Nebulux AI, playable without an account
// (each opens /play/<name>). Shared game links and search engines bring players here.
export default function Arcade() {
  const { isAuthenticated } = useAuth();
  const [games, setGames] = useState(arcade.games);
  // The kind of game and the search are in the address (lib/arcade.js), so coming back from a game shows them again.
  const { cat, q, setQ, write } = useArcadeSearch("/arcade", GENRES);
  const genre = cat === "home" ? "all" : cat;
  const setGenre = (id) => write(id === "all" ? "home" : id, q);
  const opened = () => {
    write(cat, q);
    leftArcadeAt(arcadeAddress(cat, q, "/arcade"), window.scrollY);
  };
  // Back from a game (its Leave button, or the browser's Back): where you were on the page.
  const { state } = useLocation();
  const back = useNavigationType() === "POP" || !!state?.back;
  useLayoutEffect(() => {
    if (back && arcade.scroll && arcade.at.startsWith("/arcade")) window.scrollTo(0, arcade.scroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // how many real players are in each game right now, from the game server
  const [live, setLive] = useState({});
  useEffect(() => watchLiveGames(setLive), []);
  const liveOf = (g) => live[liveKey(g.title)] || live[liveKey(g.name)] || 0;

  useEffect(() => {
    const builtIns = builtInGameEntities();
    Promise.all([
      base44.entities.PublishedGame.list("-plays", 500).catch(() => null),
      base44.functions.invoke("game-plays").then((r) => r.data || {}).catch(() => ({})),
    ]).then(([list, counts]) => {
      const real = (list || []).filter((g) => !g.hidden && !(counts.takenDown || []).includes(g.name)).map((g) => ({ ...g, plays: counts.totals ? counts.totals[g.name] || 0 : (g.plays || 0) + ((counts.plays || {})[g.name] || 0) }));
      const names = new Set(real.map((g) => g.name));
      const all = [...builtIns.filter((g) => !names.has(g.name)), ...real].sort((a, b) => (b.plays || 0) - (a.plays || 0));
      if (list) arcade.games = all; // not when the list couldn't be loaded
      setGames(list ? all : arcade.games || all);
    });
  }, []);

  const shown = useMemo(() => {
    const found = findGames(games || [], q, KINDS); // the closest match first; null when nothing is typed
    // Typing searches every game, whichever kind is picked. Games with real players in them right now come first,
    // so a newcomer can join them.
    return (found || (games || []).filter((g) => genre === "all" || g.genre === genre)).map((g, i) => [g, i]).sort((x, y) => liveOf(y[0]) - liveOf(x[0]) || x[1] - y[1]).map((x) => x[0]);
  }, [games, genre, q, live]);
  // Today's featured game (lib/examples.js): one of the games with a picture, a new one each day.
  const featured = useMemo(() => {
    const pick = featuredGame((games || []).filter((g) => GAME_THUMBS.has(g.name)).map((g) => g.name));
    return (games || []).find((g) => g.name === pick) || null;
  }, [games]);
  const genresInUse = useMemo(() => GENRES.filter((id) => (games || []).some((g) => g.genre === id)), [games]);

  const make = isAuthenticated ? "/chat/games" : "/register?returnTo=" + encodeURIComponent("/chat/game-designer");

  return (
    <PublicLayout title="Free games made with AI">
      <section className="text-center pt-8 pb-8">
        <h1 className="text-3xl sm:text-5xl font-bold text-white">Free games, made with AI</h1>
        <p className="mt-3 text-slate-400 max-w-xl mx-auto">
          Play in your browser on a phone or computer. No download, no account. Like one? Press Remix to copy it, then change it by chatting with Nebulux AI.
        </p>
      </section>

      {/* The box keeps its height while the list loads, so the page doesn't jump. */}
      <div className="mb-6 min-h-[7.5rem]" data-featured>
        {featured && (
          <Link to={`/play/${featured.name}`} onClick={opened} className="group flex items-center gap-4 rounded-2xl border border-fuchsia-500/40 bg-gradient-to-r from-fuchsia-500/15 to-indigo-500/15 p-3 sm:p-4 hover:border-fuchsia-400/70 transition-colors">
            <img src={`/game-thumbs/${featured.name}.jpg`} alt="" width="160" height="120" className="w-28 sm:w-40 aspect-[4/3] rounded-xl object-cover shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">Today's featured game</span>
              <span className="block text-lg sm:text-2xl font-bold text-white truncate">{featured.title || featured.name}</span>
              <span className="block text-sm text-slate-400">A new one every day. Sign in to save your progress and get on its leaderboard.</span>
            </span>
            <span className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white text-slate-900 text-sm font-semibold"><Play className="w-4 h-4" /> Play</span>
          </Link>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <label className="flex-1 flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl bg-slate-900/70 border border-slate-700/60 focus-within:border-indigo-400/70 transition-colors">
          <Search className="w-4 h-4 text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search games"
            aria-label="Search games"
            className="flex-1 min-h-[28px] bg-transparent outline-none text-sm text-slate-100 placeholder:text-slate-500"
          />
        </label>
        <div className="flex gap-2 overflow-x-auto py-1.5 -my-1.5">
          {["all", ...genresInUse].map((id) => (
            <button
              key={id}
              onClick={() => setGenre(id)}
              className={`shrink-0 px-3.5 py-3 rounded-full text-xs border transition-colors ${
                genre === id ? "bg-white text-slate-900 border-white" : "bg-slate-900/60 text-slate-300 border-slate-700/60 hover:text-white"
              }`}
            >
              {id === "all" ? "All" : label(id)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        <Link
          to={make}
          className="rounded-2xl border border-dashed border-fuchsia-400/50 bg-fuchsia-500/10 p-3 flex flex-col items-center justify-center text-center min-h-[11rem] hover:bg-fuchsia-500/20 transition-colors"
        >
          <Sparkles className="w-7 h-7 text-fuchsia-300" />
          <span className="mt-2 font-semibold text-white">Make your own</span>
          <span className="text-xs text-slate-400 mt-1">Describe a game and play it in minutes</span>
        </Link>
        {games &&
          shown.map((g) => (
            <Link
              key={g.id || g.name}
              to={`/play/${g.name}`}
              onClick={opened}
              className="group rounded-2xl bg-slate-900/60 border border-slate-700/50 p-3 hover:border-fuchsia-500/50 hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(217,70,239,.6)] transition-all"
            >
              <div className={`relative aspect-[4/3] overflow-hidden rounded-xl bg-gradient-to-br ${THUMB[g.genre] || "from-indigo-500 to-fuchsia-500"} flex items-center justify-center`}>
                {GAME_THUMBS.has(g.name) ? (
                  <img src={`/game-thumbs/${g.name}.jpg`} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
                ) : React.createElement(ICON[g.genre] || Gamepad2, { className: "w-12 h-12 text-white/90 drop-shadow-lg transition-transform group-hover:scale-110", "aria-hidden": true })}
                {liveOf(g) > 0 && (
                  <span className="absolute top-2 left-2 z-10 rounded-full bg-emerald-500/95 px-2 py-0.5 text-[11px] font-bold text-white shadow">{liveOf(g)} playing now</span>
                )}
                <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30 rounded-xl">
                  <Play className="w-8 h-8 text-white" />
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-white truncate">{g.title || g.name}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {/* a brand-new game says "New" instead of "0 plays" */}
                {g.genre ? label(g.genre) : "Game"} · {g.plays ? `${g.plays.toLocaleString()} play${g.plays === 1 ? "" : "s"}` : "New"}
              </p>
            </Link>
          ))}
      </div>
      {!games && (
        <div className="flex justify-center py-10 text-slate-500"><Loader2 className="w-6 h-6 animate-spin" /></div>
      )}
      {games && shown.length === 0 && <p className="text-center text-slate-400 text-sm py-10">{q.trim() ? `No games found for "${q.trim()}".` : "No games here yet."}</p>}
    </PublicLayout>
  );
}
