import React, { useEffect, useMemo, useState } from "react";
import { Bot, LogIn, LayoutDashboard, Database, Globe, Plug, ShieldCheck, KeyRound, KeySquare, History, Settings, ExternalLink, Check, Rocket, Inbox, Trash2, RotateCcw, EyeOff, Eye, AlertTriangle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm, showNotice } from "@/lib/dialogs";
import { siteUrl } from "@/lib/blackholeDomain";
import { siteAddress, typingAddress } from "@/lib/siteNaming";
import { sizeText } from "@/lib/siteVersions";
import { privateInfoOnPage } from "@/lib/privateInfo";
import CustomDomain from "@/components/designer/CustomDomain";
import DownloadZip from "@/components/designer/DownloadZip";
import GitHubPush from "@/components/designer/GitHubPush";
import BadgeToggle from "@/components/designer/BadgeToggle";
import SiteMessages from "@/components/designer/SiteMessages";
import SiteSignIns from "@/components/designer/SiteSignIns";
import SiteAI from "@/components/designer/SiteAI";
import SiteAIKeys from "@/components/designer/SiteAIKeys";
import SiteVariables from "@/components/designer/SiteVariables";
import ShareLink from "@/components/designer/ShareLink";
import QrDialog, { QrButton } from "@/components/designer/QrDialog";
import { PLANS_OPEN } from "@/lib/salesOpen";
import { pageHasAI } from "../../../cloudflare-lib/aiCompanies.js";

// The site's dashboard in the Website Designer, laid out like Base44's app dashboard: a menu of
// sections on the left and the section on the right. Everything here is real and works.
const SECTIONS = [
  ["overview", "Overview", LayoutDashboard],
  ["signin", "Sign in", LogIn],
  ["ai", "AI", Bot],
  ["aiapi", "AI API", KeySquare], // only for a website with AI in it (owner 2026-12-25), see showKeys
  ["data", "Data", Database],
  ["domains", "Domains", Globe],
  ["integrations", "Integrations", Plug],
  ["security", "Security", ShieldCheck],
  ["variables", "Variables", KeyRound],
  ["versions", "Versions", History],
  ["settings", "Settings", Settings],
];

const Card = ({ title, sub, children, right }) => (
  <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4">
    {(title || right) && (
      <div className={`flex items-start justify-between gap-3 ${children ? "mb-3" : ""}`}>
        <div>
          {title && <p className="text-[14px] font-semibold text-white">{title}</p>}
          {sub && <p className="text-[12.5px] text-slate-400 mt-0.5">{sub}</p>}
        </div>
        {right}
      </div>
    )}
    {children}
  </div>
);
const H = ({ children, sub }) => (
  <div className="mb-4">
    <h2 className="text-[19px] font-semibold text-white">{children}</h2>
    {sub && <p className="text-[13px] text-slate-400 mt-0.5">{sub}</p>}
  </div>
);
const Btn = ({ children, onClick, primary, danger, disabled }) => (
  <button disabled={disabled} onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium disabled:opacity-40 ${primary ? "bg-indigo-600 hover:bg-indigo-700 text-white" : danger ? "border border-red-500/40 text-red-400 hover:bg-red-500/10" : "border border-slate-600 text-slate-200 hover:bg-slate-800"}`}>
    {children}
  </button>
);

export default function SiteDashboard({ siteName, publishedAt, onRename, html, plan, onUpgrade, user, onPublish, builds, onRestore, onEdit, openTab = "overview" }) {
  const [tab, setTab] = useState(openTab);
  // The published website with this name: undefined while looking (or when that failed), null when there's none.
  const [found, setFound] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const [looks, setLooks] = useState(0);
  // Yours, or (admins) anyone's. Another account's website with this name isn't yours to set up.
  const site = !user ? undefined : found && found.created_by_id !== user.id && user.role !== "admin" ? null : found;
  const taken = !!found && site === null;
  const setSite = setFound;
  const [domainKey, setDomainKey] = useState(0);
  const [inbox, setInbox] = useState(null);
  const [showInbox, setShowInbox] = useState(false);
  const [qrUrl, setQrUrl] = useState(""); // the QR code is made on the device, never by an outside service
  const [newName, setNewName] = useState(siteName);
  const url = site && !site.hidden ? siteUrl(siteName) : "";

  useEffect(() => setNewName(siteName), [siteName]);
  useEffect(() => { setFound(undefined); setInbox(null); }, [siteName]);
  // Looked up by its address, and again after publishing.
  useEffect(() => {
    let off = false;
    setFailed(false);
    base44.entities.PublishedSite.filter({ name: siteName })
      .then((rows) => !off && setFound((rows || []).find((r) => r.created_by_id === user?.id) || (rows || [])[0] || null))
      .catch(() => !off && setFailed(true));
    return () => { off = true; };
  }, [siteName, publishedAt, looks, user?.id]);
  const siteId = site?.id;
  useEffect(() => {
    if (!siteId) return undefined;
    let off = false;
    base44.functions.invoke("site-form", { action: "count", site: siteName })
      .then((r) => !off && setInbox(r.data?.count ?? null))
      .catch(() => {});
    return () => { off = true; };
  }, [siteName, siteId]);

  // Its AI: on or off, what answers, and the owner's own keys. The AI and AI API pages share it.
  const [ai, setAi] = useState(null);
  const [aiErr, setAiErr] = useState("");
  const [aiLooks, setAiLooks] = useState(0);
  useEffect(() => {
    setAi(null);
    setAiErr("");
    if (!siteId) return undefined;
    let off = false;
    base44.functions.invoke("site-ai", { site: siteName })
      .then((r) => !off && setAi(r.data))
      .catch((e) => !off && setAiErr(e?.response?.data?.error || "Couldn't load this. Check your connection and try again."));
    return () => { off = true; };
  }, [siteName, siteId, aiLooks]);
  const withAI = useMemo(() => pageHasAI(html), [html]);
  // The AI API page is there when the website has AI in it, or already has keys. Only its owner can use it.
  const showKeys = ai?.mine !== false && (withAI || !!ai?.on || !!ai?.keys?.length || tab === "aiapi");
  const keyTrouble = !!ai?.on && !!ai.keys?.find((k) => k.id === ai.using)?.problem;
  const needsAI = (page) => (ai ? page : aiErr ? (
    <div className="space-y-3">
      <p role="alert" className="text-[13px] text-amber-300">{aiErr}</p>
      <Btn onClick={() => setAiLooks((n) => n + 1)}>Try again</Btn>
    </div>
  ) : <p className="text-[13px] text-slate-400" role="status">Loading…</p>);
  const useNebulux = () =>
    base44.functions.invoke("site-ai", { site: siteName, action: "set", source: "nebulux", on: ai.on, model: ai.model, instructions: ai.instructions })
      .then((r) => { setAi(r.data); setTab("ai"); })
      .catch((e) => showNotice(e?.response?.data?.error || "Couldn't change that. Please try again."));

  const secret = useMemo(() => (tab === "security" ? privateInfoOnPage(html) : ""), [tab, html]);
  const size = useMemo(() => sizeText(new Blob([html || ""]).size), [html]);

  const toggleHidden = async () => {
    if (!site) return;
    try { await base44.entities.PublishedSite.update(site.id, { hidden: !site.hidden }); setSite({ ...site, hidden: !site.hidden }); }
    catch { showNotice("Couldn't change that. Please try again."); }
  };
  const remove = async () => {
    if (!site || !(await askConfirm(`Delete the published ${siteName}? Its form messages, list of who signed in, variables, AI keys, connected domain and comments are deleted too. This can't be undone. Your project here stays, so you can publish it again. To take a break and keep everything, use Unpublish instead.`, { confirmLabel: "Delete", danger: true }))) return;
    try { await base44.entities.PublishedSite.delete(site.id); setSite(null); showNotice("The published website is deleted. Your project is still here."); }
    catch { showNotice("Couldn't delete it. Please try again."); }
  };
  // Offline for everyone but its owner, with nothing deleted. The same everywhere it says Unpublish.
  const offlineBtn = site ? <Btn onClick={toggleHidden}>{site.hidden ? <><Eye className="w-4 h-4" /> Republish</> : <><EyeOff className="w-4 h-4" /> Unpublish</>}</Btn> : null;

  const status = failed && !found ? "Couldn't check" : site === undefined ? "Checking…" : !site ? "Draft (not published)" : site.hidden ? "Offline (unpublished)" : "Live";
  const publish = <Btn primary onClick={onPublish} disabled={!html}><Rocket className="w-4 h-4" /> Publish</Btn>;
  const rename = <Btn onClick={() => setTab("settings")}>Change the name</Btn>;
  // Sign in, AI and Variables belong to the published website. Until it's there (or when another account has its
  // name), this says what to do first, instead of a form that can't save.
  const needsSite = (title, sub) => (
    <>
      <H sub={sub}>{title}</H>
      {failed && !found ? (
        <Card title="Couldn't check your website" sub="Look at your connection, then try again."><Btn onClick={() => setLooks((n) => n + 1)}>Try again</Btn></Card>
      ) : site === undefined ? (
        <p className="text-[13px] text-slate-400" role="status">Checking your website…</p>
      ) : taken ? (
        <Card title="That name is taken" sub={`Another account already has ${siteName}.nebuluxai.com. Give your website a different name, then publish it.`}>{rename}</Card>
      ) : (
        <Card title="Publish your website first" sub={html ? "This works on the published website. Publish it, then set this up here." : "This works on the published website. Build your website, publish it, then set this up here."}>{publish}</Card>
      )}
    </>
  );
  const body = {
    overview: (
      <>
        <H sub="Your site at a glance.">{siteName}</H>
        <div className="grid sm:grid-cols-3 gap-3 mb-3">
          <Card><p className="text-[12px] text-slate-400">Status</p><p className={`text-[16px] font-semibold mt-1 ${site && !site.hidden ? "text-emerald-400" : "text-slate-200"}`}>{status}</p></Card>
          <Card><p className="text-[12px] text-slate-400">Form messages</p><p className="text-[16px] font-semibold mt-1 text-slate-100">{inbox ?? "—"}</p></Card>
          <Card><p className="text-[12px] text-slate-400">Page size</p><p className="text-[16px] font-semibold mt-1 text-slate-100">{html ? size : "—"}</p></Card>
        </div>
        <Card title="Your address" sub={url ? "Anyone with the link can visit." : taken ? "Another account already has this address. Give your website a different name." : site ? "Unpublished: only you can open it." : "Publish to put it online."} right={url ? <div className="flex gap-1"><ShareLink url={url} title={siteName} className="bg-slate-800 hover:bg-slate-700 text-slate-200" /><QrButton onClick={() => setQrUrl(url)} className="bg-slate-800 hover:bg-slate-700" /></div> : null}>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-lg bg-slate-950 border border-slate-700/60 px-3 py-2 text-[13px] text-indigo-200">{siteName}.nebuluxai.com</code>
            {url && <Btn onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="w-4 h-4" /> Open</Btn>}
            {taken ? rename : <Btn primary onClick={onPublish} disabled={!html}><Rocket className="w-4 h-4" /> {site ? (site.hidden ? "Publish again" : "Publish changes") : "Publish"}</Btn>}
          </div>
        </Card>
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          <Card title="Edit visually" sub="Drag blocks, change text, colors and pictures."><Btn onClick={onEdit} disabled={!html}>Open the editor</Btn></Card>
          <Card title="Versions" sub={`${builds.length} saved version${builds.length === 1 ? "" : "s"}.`}><Btn onClick={() => setTab("versions")}>See versions</Btn></Card>
        </div>
      </>
    ),
    signin: site ? <SiteSignIns site={siteName} /> : needsSite("Sign in", "People who signed in to your published site with Google, and your own sign-in screen."),
    ai: site ? needsAI(<SiteAI site={siteName} ai={ai} setAi={setAi} onOpenKeys={() => setTab("aiapi")} />) : needsSite("AI for visitors", "Let people on your website chat with an AI."),
    aiapi: site ? needsAI(<SiteAIKeys key={siteName} site={siteName} html={html} ai={ai} setAi={setAi} onUseNebulux={PLANS_OPEN || ai?.billing?.agreed ? useNebulux : null} />) : needsSite("AI API", "Let your own AI key answer the visitors of this website: OpenAI, Anthropic, Google and others."),
    variables: site ? <SiteVariables site={siteName} /> : needsSite("Variables", "Values your website uses without putting them in its code."),
    data: (
      <>
        <H sub="What visitors send through the forms on your published site.">Data</H>
        <Card title="Form messages" sub={!site ? "Publish your site to collect messages." : inbox == null ? "Loading…" : `${inbox} message${inbox === 1 ? "" : "s"} so far.`} right={<Btn onClick={() => setShowInbox(true)} disabled={!site}><Inbox className="w-4 h-4" /> Open inbox</Btn>}>
          <p className="text-[12.5px] text-slate-400">Bookings, sign-ups and contact forms land here. You can download them as a spreadsheet from the inbox.</p>
        </Card>
      </>
    ),
    domains: (
      <>
        <H sub="Where people find your site.">Domains</H>
        <Card title="Free address" sub="Included with every site."><code className="text-[13px] text-indigo-200">{siteName}.nebuluxai.com</code></Card>
        <div className="mt-3"><Card title="Your own domain" sub="Use a name you own, like www.yourname.com.">
          {site ? (
            <>
              <Btn primary onClick={() => setDomainKey(Date.now())}><Globe className="w-4 h-4" /> Connect or manage a domain</Btn>
              <CustomDomain siteName={siteName} plan={plan} onUpgrade={onUpgrade} openKey={domainKey} />
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {taken ? rename : publish}
              <p className="text-[12.5px] text-slate-400">{failed && !found ? "Couldn't check your website. Try again in a moment." : site === undefined ? "Checking your website…" : taken ? "Another account already has this name." : "Publish your website first, then connect your domain here."}</p>
            </div>
          )}
        </Card></div>
      </>
    ),
    integrations: (
      <>
        <H sub="Take your site to other places.">Integrations</H>
        <div className="grid sm:grid-cols-2 gap-3">
          <Card title="GitHub" sub="Save the site's code to one of your repositories."><GitHubPush html={html} siteName={siteName} plan={plan} onUpgrade={onUpgrade} /></Card>
          <Card title="Download" sub="Get the files to host anywhere."><DownloadZip html={html} name={siteName} plan={plan} onUpgrade={onUpgrade} /></Card>
        </div>
      </>
    ),
    security: (
      <>
        <H sub="Keep your site and your visitors safe.">Security</H>
        <Card title="Private info check" sub="Looks for keys, passwords or personal details left on the page.">
          {secret ? (
            <p className="flex items-start gap-2 text-[13px] text-amber-300"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {secret}</p>
          ) : (
            <p className="flex items-center gap-2 text-[13px] text-emerald-400"><Check className="w-4 h-4" /> Nothing private found on the page.</p>
          )}
        </Card>
        <div className="mt-3">
          <Card title="Visibility" sub={site ? (site.hidden ? "Unpublished: only you can open it." : "Public: anyone with the link can visit.") : site === undefined ? "Checking…" : "Not published yet: only you can see it."} right={offlineBtn} />
        </div>
        <p className="text-[12px] text-slate-500 mt-3">Every site is served over HTTPS, and forms are checked for spam.</p>
      </>
    ),
    versions: (
      <>
        <H sub="The newest versions of this website (up to 20), kept on this device. Restoring one adds it as the newest version.">Versions</H>
        <div className="space-y-2">
          {builds.length === 0 && <p className="text-[13px] text-slate-400">No versions yet.</p>}
          {[...builds].reverse().map((b, i) => (
            <div key={b.index} className="flex items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-900/70 px-4 py-3">
              <History className="w-4 h-4 text-slate-400" />
              <div className="flex-1 min-w-0">
                <p className="text-[14px] text-slate-100">Version {builds.length - i}{i === 0 ? " · current" : ""}</p>
                <p className="text-[12px] text-slate-400 truncate">{b.label}</p>
              </div>
              {i > 0 && <Btn onClick={() => onRestore(b.content)}><RotateCcw className="w-4 h-4" /> Restore</Btn>}
            </div>
          ))}
        </div>
      </>
    ),
    settings: (
      <>
        <H sub="Name, badge and taking the site down.">Settings</H>
        <Card title="Site name" sub="Letters, numbers and hyphens. It's also your address.">
          <div className="flex gap-2">
            <input aria-label="New name" value={newName} onChange={(e) => setNewName(typingAddress(e.target.value))} className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-[13.5px] outline-none focus:border-indigo-500 text-white" />
            <Btn onClick={() => onRename(newName)} disabled={!siteAddress(newName) || siteAddress(newName) === siteName}>Save</Btn>
          </div>
        </Card>
        <div className="mt-3"><Card><BadgeToggle siteName={siteName} userId={user?.id} /></Card></div>
        <div className="mt-3">
          <Card title={site?.hidden ? "The site is offline" : "Take the site offline"} sub={site?.hidden ? "Only you can open it. Nothing was deleted, so you can bring it back any time." : site ? "Only you can open it then. Nothing is deleted, so you can bring it back any time." : "It isn't published, so it isn't online."} right={offlineBtn} />
        </div>
        {site && (
          <div className="mt-3">
            <Card title="Delete the published site" sub="Deletes the published copy, its messages, sign-ins, variables, AI keys, domain and comments for good. Your project stays here." right={<Btn danger onClick={remove}><Trash2 className="w-4 h-4" /> Delete</Btn>} />
          </div>
        )}
      </>
    ),
  }[tab];

  return (
    <div className="w-full h-full bg-slate-950 flex flex-col sm:flex-row">
      <nav className="sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-800 p-2 flex sm:flex-col gap-0.5 overflow-x-auto">
        {SECTIONS.filter(([k]) => k !== "aiapi" || showKeys).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={`shrink-0 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] text-left ${tab === k ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"}`}>
            <Icon className="w-4 h-4" /> {l}
            {k === "aiapi" && keyTrouble && <span role="img" aria-label="A key has a problem" className="w-2 h-2 rounded-full bg-amber-400" />}
          </button>
        ))}
      </nav>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">{body}</div>
      {showInbox && <SiteMessages site={siteName} onClose={() => setShowInbox(false)} />}
      <QrDialog url={qrUrl} title="Open my website" onClose={() => setQrUrl("")} />
    </div>
  );
}
