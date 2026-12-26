import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Gamepad2, Loader2, Pencil, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm } from "@/lib/dialogs";
import { notifyGamesChanged } from "@/lib/gameEvents";

// Settings, Privacy, Published games: the games this person published. Only their own, for admins too: "Delete all"
// must never reach anyone else's games (Monitor is where admins look after those).
export default function PublishedGames({ user, onBack }) {
  const navigate = useNavigate();
  const [games, setGames] = useState(null); // null: still loading
  const [err, setErr] = useState("");
  const [deletingAll, setDeletingAll] = useState(false);
  const [takenDown, setTakenDown] = useState(() => new Set()); // taken down by an admin (functions/page-status.js)
  const uid = user?.id;

  const load = useCallback(async () => {
    if (!uid) return;
    try {
      const list = await base44.entities.PublishedGame.filter({ created_by_id: uid }, "-updated_date", 200);
      setGames((list || []).filter((g) => g.created_by_id === uid));
    } catch (e) {
      setErr(e?.message || "Couldn't load your games. Please try again.");
      setGames((g) => g || []);
    }
  }, [uid]);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!games || !games.length) return undefined;
    let alive = true;
    Promise.all(
      games.map((g) =>
        base44.functions
          .invoke("page-status", { kind: "game", name: g.name })
          .then((r) => (r.data?.blocked ? g.name : null))
          .catch(() => null)
      )
    ).then((names) => alive && setTakenDown(new Set(names.filter(Boolean))));
    return () => {
      alive = false;
    };
  }, [games]);

  const attempt = async (what) => {
    setErr("");
    try {
      await what();
      await load();
      notifyGamesChanged();
    } catch (e) {
      setErr(e?.response?.data?.error || e?.message || "That didn't work. Please try again.");
    }
  };
  const edit = async (g) => {
    setErr("");
    try {
      const d = (await base44.functions.invoke("get-game-html", { name: g.name })).data || {};
      localStorage.setItem("infinity-ai-game-designer", JSON.stringify({
        gameName: g.name,
        title: d.title || g.title || "",
        genre: d.genre || g.genre || "io",
        messages: d.html ? [{ role: "ai", content: d.html }] : [],
        projectId: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
      }));
      navigate("/chat/game-designer", { replace: true });
    } catch (e) {
      setErr(e?.message || "Couldn't open that game. Please try again.");
    }
  };
  const toggleHidden = (g) => attempt(() => base44.entities.PublishedGame.update(g.id, { hidden: !g.hidden }));
  const remove = async (g) => {
    if (!(await askConfirm(`Delete "${g.title || g.name}"? Its ratings, comments and play count are deleted too. This can't be undone.`, { confirmLabel: "Delete", danger: true }))) return;
    await attempt(() => base44.entities.PublishedGame.delete(g.id));
  };
  const removeAll = async () => {
    if (!(await askConfirm(`Delete all ${games.length} game${games.length === 1 ? "" : "s"} you published? This can't be undone.`, { confirmLabel: "Delete all", danger: true }))) return;
    setDeletingAll(true);
    await attempt(async () => {
      for (const g of games) await base44.entities.PublishedGame.delete(g.id);
    });
    setDeletingAll(false);
  };

  return (
    <div className="p-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-slate-400 text-sm hover:text-slate-200 transition-colors mb-4">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-fuchsia-300" />
          <h3 className="text-lg font-semibold text-white">Published games</h3>
        </div>
        {games && games.length > 1 && (
          <button onClick={removeAll} disabled={deletingAll} className="flex items-center gap-1 text-xs text-red-300 hover:text-red-200 disabled:opacity-50 transition-colors">
            <Trash2 className="w-3.5 h-3.5" /> {deletingAll ? "Deleting…" : "Delete all"}
          </button>
        )}
      </div>
      {games === null ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : games.length === 0 ? (
        <p className="text-slate-500 text-sm py-6 text-center">{err ? "" : "You haven't published any games yet."}</p>
      ) : (
        <div className="space-y-2 max-h-[min(26rem,55dvh)] overflow-y-auto sidebar-scroll pr-1">
          {games.map((g) => (
            <div key={g.id} className="rounded-xl bg-slate-800 border border-slate-700/50 p-3">
              <p className="text-sm font-medium text-slate-100 truncate">{g.title || g.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{g.name} · {g.plays || 0} play{g.plays === 1 ? "" : "s"}{g.hidden ? " · unpublished" : ""}{g.featured ? " · featured" : ""}</p>
              {takenDown.has(g.name) && <p className="text-[11px] text-red-400">Taken down for breaking the rules: players see a "removed" message.</p>}
              <div className="flex items-center gap-1.5 mt-2">
                <button onClick={() => edit(g)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-700 text-slate-200 text-xs hover:bg-slate-600 transition-colors">
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button onClick={() => toggleHidden(g)} className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs transition-colors ${g.hidden ? "bg-emerald-700 text-[#fff] hover:bg-emerald-600" : "bg-slate-700 text-slate-200 hover:bg-slate-600"}`}>
                  {g.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />} {g.hidden ? "Republish" : "Unpublish"}
                </button>
                <button onClick={() => remove(g)} aria-label={`Delete ${g.title || g.name}`} className="flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-400 text-xs hover:bg-red-500/10 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {err && <p className="text-sm text-red-400 mt-3" role="alert">{err}</p>}
    </div>
  );
}
