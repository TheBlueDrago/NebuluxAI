import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { askConfirm } from "@/lib/dialogs";
import { Btn } from "@/components/settings/parts";

// Settings, Privacy: the chats you've shared with a link (functions/chat-share.js), and a way to stop sharing each
// one. Stopping deletes the shared copy, so its link stops working; your own chat stays.
export default function SharedChats() {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let on = true;
    base44.functions
      .invoke("chat-share", { action: "mine" })
      .then((r) => on && setList(Array.isArray(r?.data?.shares) ? r.data.shares : []))
      .catch(() => on && setError("Couldn't load your shared chats. Try again in a moment."));
    return () => {
      on = false;
    };
  }, []);

  const stop = async (s) => {
    if (!(await askConfirm(`Stop sharing "${s.title || "Shared chat"}"? Its link stops working for everyone. Your own chat stays.`, { confirmLabel: "Stop sharing" }))) return;
    setBusy(s.id);
    setError("");
    try {
      const r = await base44.functions.invoke("chat-share", { action: "delete", id: s.id });
      setList(Array.isArray(r?.data?.shares) ? r.data.shares : (l) => l.filter((x) => x.id !== s.id));
    } catch {
      setError("That didn't work. Please try again.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="border-b border-[color-mix(in_srgb,var(--cl-border)_70%,transparent)] py-4">
      <p className="text-[15px] text-[var(--cl-text)]">Shared chats</p>
      <p className="mt-0.5 text-[13.5px] text-[var(--cl-muted)]">
        {error || (list === null ? "Loading…" : list.length ? "Anyone who has the link and is signed in to Nebulux AI can read these copies. Nebulux Code ones need Pro or higher too." : "You aren't sharing any chats.")}
      </p>
      {list && list.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--cl-border)] rounded-xl border border-[var(--cl-border)]">
          {list.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
              <a href={`/share/${s.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-[14px] text-[var(--cl-text)] hover:underline">
                {s.title || "Shared chat"}
              </a>
              <span className="hidden shrink-0 text-[12.5px] text-[var(--cl-faint)] sm:inline">{s.created_at ? new Date(s.created_at).toLocaleDateString() : ""}</span>
              <span className="shrink-0">
                <Btn onClick={() => stop(s)} disabled={busy === s.id} label={`Stop sharing ${s.title || "this chat"}`}>Stop sharing</Btn>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
