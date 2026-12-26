import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Loader2, Gamepad2, Flag, Wand2, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm } from "@/lib/dialogs";
import { loadGame } from "@/lib/loadGame";
import { useAppShell } from "@/components/AppShellContext";
import { findBuiltInGame } from "@/lib/builtInGames";
import { backToArcade } from "@/lib/arcade";
import PreviewFrame from "@/components/PreviewFrame";
import GameMenu from "@/components/GameMenu";
import ShareLink from "@/components/designer/ShareLink";
import GameBoards from "@/components/GameBoards";
import Reviews from "@/components/Reviews";

export default function GameView() {
  const { name } = useParams();
  const navigate = useNavigate();
  const { openProfile, avatarInitial } = useAppShell();
  const [html, setHtml] = useState("");
  const [title, setTitle] = useState(name);
  const [genre, setGenre] = useState("");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  // Progress is saved to the account for every game (components/PreviewFrame.jsx); only this deletes it.
  const deleteProgress = async () => {
    if (!(await askConfirm(`Delete your saved progress in ${title}? This can't be undone.`, { confirmLabel: "Delete", danger: true }))) return;
    await base44.functions.invoke("game-save", { action: "delete", name }).catch(() => {});
    setResetKey((k) => k + 1);
  };

  useEffect(() => {
    const builtIn = findBuiltInGame(name);
    if (builtIn) {
      setHtml(builtIn.html);
      setTitle(builtIn.title || name);
      setGenre(builtIn.genre || "");
      setLoading(false);
      return;
    }
    let done = false;
    (async () => {
      try {
        const d = await loadGame(name);
        if (!d || d.removed) {
          if (!done) { setNotFound(d?.removed || true); setLoading(false); }
          return;
        }
        setHtml(d.html);
        setTitle(d.title || name);
        setGenre(d.genre || "");
      } catch {
        if (!done) setNotFound(true);
      } finally {
        if (!done) setLoading(false);
        done = true;
      }
    })();
  }, [name]);

  return (
    <div className="h-[100dvh] flex flex-col bg-slate-950">
      <header className="h-12 shrink-0 flex items-center gap-3 px-4 border-b border-white/10">
        {/* Leave goes back to the section or search the game was opened from */}
        <GameMenu name={name} leaveTo={backToArcade("/chat/games")} onRespawn={() => setResetKey((k) => k + 1)} />
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <span className="font-semibold text-slate-100 truncate">{title}</span>
          {genre && <span className="text-xs text-slate-400 capitalize shrink-0">· {genre}</span>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {(findBuiltInGame(name) || html) && (
            <button
              onClick={() => navigate("/chat/game-designer", { state: findBuiltInGame(name) ? { fresh: true, remix: name } : { fresh: true, remixGame: { name, title, genre, html } } })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-fuchsia-600/80 text-white text-xs font-medium hover:bg-fuchsia-500 transition-colors"
              title="Open a copy of this game in the Game Designer and change it by chatting"
            >
              <Wand2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Remix</span>
            </button>
          )}
          {!loading && !notFound && <GameBoards name={name} />}
          {!loading && !notFound && <Reviews kind="game" item={name} title={title} className="p-2" />}
          {!loading && !notFound && (
            <ShareLink url={`${window.location.origin}/play/${name}`} title={title} className="bg-white/10 hover:bg-white/20 text-slate-200 py-1.5" iconOnlyOnPhone />
          )}
          {!loading && !notFound && (
            <button
              onClick={deleteProgress}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-red-300 transition-colors"
              title="Delete my saved progress in this game"
              aria-label="Delete my saved progress"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          {!findBuiltInGame(name) && !notFound && (
            <a
              href={`/report?${new URLSearchParams({ kind: "game", name: name || "" })}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-red-300 transition-colors"
              title="Report this game"
            >
              <Flag className="w-4 h-4" />
            </a>
          )}
          <button
            onClick={() => openProfile("main")}
            className="keep-color w-9 h-9 rounded-full bg-gradient-to-br from-indigo-600 to-fuchsia-600 flex items-center justify-center text-sm font-bold text-white hover:opacity-90 transition-opacity shrink-0"
            title="Account" aria-label="Your profile and settings"
          >
            {avatarInitial}
          </button>
        </div>
      </header>
      <div className="flex-1 relative bg-black">
        {loading ? (
          <div className="flex items-center justify-center h-full text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : notFound ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <Gamepad2 className="w-10 h-10 mb-2" />
            <p className="px-6 text-center">{typeof notFound === "string" ? notFound : "Game not found."}</p>
          </div>
        ) : (
          <PreviewFrame key={resetKey} html={html} title={title || name} saveName={name} />
        )}
      </div>
    </div>
  );
}