import React, { useEffect, useRef, useState } from "react";
import { Trophy, X, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { chosenName } from "../../cloudflare-lib/username.js";

// The leaderboards a game keeps (functions/.../game-board.js), shown from the game page's header
// so people can see them without playing. Only games listed here have boards.
export const BOARDS = {
  "sky-obby": [["stage", "Highest stage", (v) => `Stage ${v}`], ["time", "Fastest finish", (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`]],
  "fruit-seas": [["level", "Top levels", (v) => `Lv. ${v}`], ["money", "Richest", (v) => "$" + Number(v).toLocaleString()], ["bounty", "Bounty / merit", (v) => Number(v).toLocaleString()]],
  "bed-brawl": [["wins", "Most wins", String]],
  "brawl-blitz": [["wins", "Most wins", String]],
  "storm-royale": [["wins", "Most wins", String]],
  "villain-battlegrounds": [["kills", "Most K.O.s", String]],
  "midnight-manor": [["wins", "Most wins", String]],
  "block-factory-tycoon": [["money", "Most earned", (v) => "$" + Number(v).toLocaleString()], ["rebirths", "Most rebirths", String]],
  "block-tower-defense": [["wave", "Best wave", (v) => `Wave ${v}`]],
  "gem-mine-simulator": [["coins", "Most coins earned", (v) => Number(v).toLocaleString()]],
  "disaster-island": [["survivals", "Most rounds survived", String]],
  "block-kart-racers": [["wins", "Most wins", String], ["laptime", "Best lap", (v) => `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, "0")}`]],
  "hide-and-seek-town": [["wins", "Most rounds won", String]],
  "color-drop-party": [["wins", "Most wins", String]],
  "reel-rush-fishing": [["caught", "Most fish caught", String]],
  "parry-arena": [["wins", "Most wins", String]],
  "block-league-soccer": [["wins", "Most wins", String], ["goals", "Most goals", String]],
  "burger-rush-diner": [["coins", "Best shift", (v) => `${Number(v).toLocaleString()} coins`]],
  "block-school-escape": [["time", "Fastest escape", (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`]],
  "block-mini-golf": [["strokes", "Fewest strokes", (v) => `${v} strokes`]],
  "taxi-rush-city": [["fares", "Best shift", (v) => "$" + Number(v).toLocaleString()]],
  "block-rush-runner": [["distance", "Farthest run", (v) => `${Number(v).toLocaleString()} m`]],
  "block-farm-valley": [["earned", "Most coins earned", (v) => Number(v).toLocaleString()]],
  "treasure-dive": [["depth", "Deepest dive", (v) => `${v} m`]],
  "titan-raid": [["time", "Fastest win", (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`]],
  "block-builder-island": [["tallest", "Tallest build", (v) => `${v} high`]],
  "sky-glide": [["score", "Best flight", (v) => Number(v).toLocaleString()]],
  "snow-fort-clash": [["wins", "Most wins", String]],
  "block-bowling": [["score", "Best game", String]],
  "block-dash-race": [["wins", "Shows won", String], ["time", "Fastest Round 1", (v) => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, "0")}`]],
};

// The boards' tabs and top-10 list (also shown in the in-game menu, components/GameMenu.jsx).
export function BoardList({ name, open = true }) {
  const boards = BOARDS[name];
  const { user } = useAuth();
  const me = chosenName(user);
  const [tab, setTab] = useState(0);
  const [lists, setLists] = useState({});
  useEffect(() => {
    if (!open || !boards) return;
    const [board] = boards[tab];
    let alive = true;
    base44.functions
      .invoke("game-board", { action: "top", name, board })
      .then((r) => alive && setLists((l) => ({ ...l, [board]: r?.data?.top || [] })))
      .catch(() => alive && setLists((l) => ({ ...l, [board]: [] })));
    return () => {
      alive = false;
    };
  }, [open, tab, name, boards]);
  if (!boards) return <p className="py-8 text-center text-sm text-slate-400">This game has no leaderboard.</p>;
  const [board, , show] = boards[tab];
  const list = lists[board];
  return (
    <>
          {boards.length > 1 && (
            <div className="mt-3 flex gap-1 rounded-lg bg-white/5 p-1">
              {boards.map(([b, label], i) => (
                <button key={b} onClick={() => setTab(i)} className={`flex-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${i === tab ? "bg-amber-400/20 text-amber-200" : "text-slate-400 hover:text-white"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 min-h-[120px]">
            {!list ? (
              <div className="flex justify-center py-10 text-slate-500"><Loader2 className="w-5 h-5 animate-spin" /></div>
            ) : !list.length ? (
              <p className="py-8 text-center text-sm text-slate-400">No scores yet. Be the first!</p>
            ) : (
              <ol className="space-y-1">
                {list.map((r, i) => (
                  <li key={i} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${me && r.name === me ? "bg-amber-400/15" : ""}`}>
                    <span className={`w-5 text-center font-bold ${["text-amber-300", "text-slate-200", "text-orange-400"][i] || "text-slate-500"}`}>{i + 1}</span>
                    <span className="flex-1 truncate text-white">{r.name}</span>
                    <span className="font-semibold text-emerald-300">{show(r.score)}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
      <p className="mt-3 text-[11px] text-slate-500 text-center">{user ? "Play to get on the board." : "Sign in to get on the board."}</p>
    </>
  );
}

export default function GameBoards({ name }) {
  const boards = BOARDS[name];
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (e.key === "Escape" || (e.type === "pointerdown" && box.current && !box.current.contains(e.target))) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  if (!boards) return null;
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`p-2 rounded-lg transition-colors ${open ? "bg-amber-400/20 text-amber-300" : "text-slate-400 hover:bg-white/10 hover:text-amber-300"}`}
        title="Leaderboard"
        aria-label="Leaderboard"
        aria-expanded={open}
      >
        <Trophy className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 max-w-[calc(100vw-24px)] rounded-2xl bg-slate-900/95 backdrop-blur border border-amber-400/30 shadow-2xl shadow-black/50 p-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-300" />
            <span className="flex-1 font-semibold text-white">Leaderboard</span>
            <button onClick={() => setOpen(false)} className="p-1 rounded text-slate-400 hover:text-white" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
          <BoardList name={name} open={open} />
        </div>
      )}
    </div>
  );
}
