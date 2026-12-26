import React, { useCallback, useEffect, useState } from "react";
import { askConfirm } from "@/lib/dialogs";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Globe, Loader2, Pencil, Trash2, Eye, EyeOff } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { siteLimit } from "@/lib/publishLimits";
import { loadDesignerHtmlIntoProject } from "@/lib/designerStore";

const PLAN_NAMES = { free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise", secret: "Secret" };

// Settings, Privacy, Published websites: this person's own (admins look after everyone's in Monitor). plan is ""
// while it isn't known yet.
export default function PublishedSites({ user, plan, onBack }) {
  const navigate = useNavigate();
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const uid = user?.id;
  const load = useCallback(async () => {
    if (!uid) return;
    setErr("");
    try {
      const list = await base44.entities.PublishedSite.filter({ created_by_id: uid }, "-updated_date", 200);
      setSites((list || []).filter((s) => s.created_by_id === uid));
    } catch (e) {
      setErr(e?.message || "Couldn't load your websites. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  const edit = async (s) => {
    let html = s.html || "";
    if (/^https?:\/\//.test(html)) {
      html = await base44.functions
        .invoke("get-site-html", { name: s.name })
        .then((r) => r.data?.html || "")
        .catch(() => "");
    }
    loadDesignerHtmlIntoProject(s.name, html, "published");
    navigate("/chat/designer/build", { replace: true });
  };

  const toggleHidden = async (s) => {
    try {
      await base44.entities.PublishedSite.update(s.id, { hidden: !s.hidden });
      load();
    } catch (e) {
      setErr(e?.message);
    }
  };

  const remove = async (s) => {
    if (!await askConfirm(`Delete "${s.name}"? Its form messages, list of who signed in, variables, AI keys, connected domain and comments are deleted too. This cannot be undone. To take a break and keep everything, use Unpublish instead.`)) return;
    try {
      await base44.entities.PublishedSite.delete(s.id);
      load();
    } catch (e) {
      setErr(e?.message);
    }
  };

  const lim = siteLimit(plan);

  return (
    <div className="p-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-slate-400 text-sm hover:text-slate-200 transition-colors mb-4">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="flex items-center gap-2 mb-1">
        <Globe className="w-5 h-5 text-sky-300" />
        <h3 className="text-lg font-semibold text-white">Published websites</h3>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        {plan && !loading ? `${sites.length} of ${lim} used on the ${PLAN_NAMES[plan] || plan} plan. Deleting one frees a place.` : "\u00a0"}
      </p>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : sites.length === 0 ? (
        <p className="text-slate-500 text-sm py-6 text-center">{err ? "" : "You haven't published any websites yet."}</p>
      ) : (
        <div className="space-y-2 max-h-[min(26rem,55dvh)] overflow-y-auto sidebar-scroll pr-1">
          {sites.map((s) => (
            <div key={s.id} className="rounded-xl bg-slate-800 border border-slate-700/50 p-3">
              <p className="text-sm font-medium text-slate-100 truncate">{s.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{s.name}.nebuluxai.com{s.hidden ? " · unpublished" : ""}</p>
              <div className="flex items-center gap-1.5 mt-2">
                <button onClick={() => edit(s)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-700 text-slate-200 text-xs hover:bg-slate-600 transition-colors">
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  onClick={() => toggleHidden(s)}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs transition-colors ${s.hidden ? "bg-emerald-700 text-[#fff] hover:bg-emerald-600" : "bg-slate-700 text-slate-200 hover:bg-slate-600"}`}
                >
                  {s.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {s.hidden ? "Republish" : "Unpublish"}
                </button>
                <button onClick={() => remove(s)} aria-label={`Delete ${s.name}`} className="flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-400 text-xs hover:bg-red-500/10 transition-colors">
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