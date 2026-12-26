import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { askConfirm } from "@/lib/dialogs";
import { collectMyData, downloadJson } from "@/lib/myData";
import { signOut } from "@/lib/signOut";
import { clearThisBrowser, noteSignedOut } from "@/lib/sessionOnly";
import { Btn, H, Row } from "@/components/settings/parts";

const TIPS = [
  "We'll never ask for your password, by email, phone or chat.",
  "Only sign in on nebuluxai.com. Check the address first.",
  "Use a password you don't use for anything else.",
  "On a shared or school computer, untick \"Remember me\" when you sign in, and sign out when you're done.",
  "Never type a password or card number into a site someone made. Report it instead.",
];
const Note = ({ children, bad }) => (children ? <p className={`pt-2 text-[13px] ${bad ? "text-red-400" : "text-[var(--cl-muted)]"}`} aria-live="polite">{children}</p> : null);

// Settings, Security: the password, two-step sign-in, signing out everywhere, and a copy of your data. The emails we
// send, the Terms and Privacy Policy and the Help assistant all say "Settings → Security", so keep the name.
export default function SecurityTab({ user, onTwoStep }) {
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState({}); // { password, everywhere, data }: what happened, shown under that row
  const say = (k, text, bad) => setNote((n) => ({ ...n, [k]: { text, bad } }));

  // The link to choose a new password goes to the account's email, so only its owner can use it.
  const changePassword = async () => {
    setBusy("password");
    say("password", "");
    try {
      await base44.auth.resetPasswordRequest(user?.email || "");
      say("password", `We sent a link to ${user?.email}. Open it to choose a new password. If you don't see it in a minute, check spam.`);
    } catch (e) {
      say("password", e?.message || "We couldn't send the email. Please try again in a minute.", true);
    } finally {
      setBusy("");
    }
  };

  // Forgot to sign out somewhere (a school or library computer, an old phone)? This ends every sign-in on the
  // account, this one included (cloudflare-lib/auth.js "logout-all").
  const signOutEverywhere = async () => {
    if (!(await askConfirm("Sign out on every device, including this one? You'll need your password (or Google) to sign back in.", { confirmLabel: "Sign out everywhere", danger: true }))) return;
    setBusy("everywhere");
    say("everywhere", "");
    try {
      const token = localStorage.getItem("base44_access_token");
      const res = await fetch("/api/apps/6a8b5eb7787b8a4d6a18f662/auth/logout-all", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error();
      noteSignedOut("signed-out");
      signOut("/login");
    } catch {
      say("everywhere", "Couldn't sign out everywhere. Please try again.", true);
      setBusy("");
    }
  };

  // A normal sign-out puts chats aside (src/lib/chatStash.js) but keeps projects and settings in the browser.
  const clearAndSignOut = async () => {
    if (!(await askConfirm("Sign out and remove your chats, projects and settings from this browser? Download anything you want to keep first.", { confirmLabel: "Sign out and clear", danger: true }))) return;
    clearThisBrowser();
    noteSignedOut("cleared");
    signOut();
  };

  // A copy of what we keep about the account (src/lib/myData.js, functions/my-data.js).
  const download = async () => {
    setBusy("data");
    say("data", "");
    try {
      const data = await collectMyData(user);
      downloadJson(data, `nebulux-my-data-${new Date().toISOString().slice(0, 10)}.json`);
      const missing = Object.values(data).some((v) => v && v.error);
      say("data", missing ? "Downloaded, but some parts couldn't be loaded (the file says which). Try again later for those." : "Downloaded.");
    } catch {
      say("data", "Couldn't make the file. Please try again.", true);
    } finally {
      setBusy("");
    }
  };
  const spin = (k, label) => (busy === k ? <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {label}</span> : label);

  return (
    <>
      <H first>Security</H>
      <Row title="Password" sub={<>We'll email you a link to set a new one.<Note bad={note.password?.bad}>{note.password?.text}</Note></>}>
        <Btn onClick={changePassword} disabled={!!busy || !user?.email}>{spin("password", "Change password")}</Btn>
      </Row>
      <Row title="Two-step sign-in" sub="A code from an app or by email when you sign in."><Btn onClick={onTwoStep}>Manage</Btn></Row>
      <Row title="Sign out on all devices" sub={<>If you forgot to sign out on another computer or phone, this signs you out everywhere at once.<Note bad={note.everywhere?.bad}>{note.everywhere?.text}</Note></>}>
        <Btn onClick={signOutEverywhere} disabled={!!busy}>{spin("everywhere", "Sign out everywhere")}</Btn>
      </Row>
      <Row title="On a shared computer?" sub="Signing out puts your chats away until you sign in here again, but your projects stay in this browser. This removes everything, so the next person can't see any of it.">
        <Btn onClick={clearAndSignOut} disabled={!!busy}>Sign out and clear</Btn>
      </Row>

      <H>Your data</H>
      <Row
        title="Download my data"
        sub={<>A copy of what we keep about your account: your details, plan and usage, chats, purchases, websites and games, game progress, friends and messages, comments and more.<Note bad={note.data?.bad}>{note.data?.text}</Note></>}
      >
        <Btn onClick={download} disabled={!!busy || !user?.id}>{spin("data", "Download")}</Btn>
      </Row>

      <H>Staying safe</H>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[14px] text-[var(--cl-muted)]">
        {TIPS.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
        <a href="/safety" target="_blank" rel="noopener" className="text-[var(--cl-text)] underline">Trust &amp; safety</a>
        <a href="/report" target="_blank" rel="noopener" className="text-[var(--cl-text)] underline">Report a page</a>
      </p>
    </>
  );
}
