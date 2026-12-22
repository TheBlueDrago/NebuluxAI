import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import usePageTitle from "@/hooks/usePageTitle";
import { LEGAL_UPDATED_TEXT } from "../../cloudflare-lib/legalDate.js";

// Public /terms and /privacy pages, linked from sign-up, log-in, billing and the
// report page. Plain language on purpose; keep them in step with what the app does.
// The date below is also the user agreement's version: changing the Terms or the Privacy Policy
// means a new LEGAL_UPDATED (and LEGAL_HASH) in cloudflare-lib/legalDate.js, and then everyone who
// accepted before is asked again ("Updated"); npm test fails until that's done (test-terms.mjs).
const UPDATED = LEGAL_UPDATED_TEXT;
// Optional: a support address to show instead of the contact form (/contact).
const CONTACT_EMAIL = "";

function Contact() {
  return CONTACT_EMAIL ? (
    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  ) : (
    <Link to="/contact">our contact form</Link>
  );
}

function LegalPage({ title, other, children }) {
  usePageTitle(title);
  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 px-4 py-10">
      <article className="max-w-2xl mx-auto text-sm leading-relaxed [&_h2]:text-white [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-2 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_li]:mb-1 [&_a]:text-indigo-300 [&_a]:underline">
        <Link to="/" className="tap-area !no-underline !text-slate-400 hover:!text-white inline-flex items-center gap-1.5 text-sm">
          <ArrowLeft className="w-4 h-4" /> Nebulux AI
        </Link>
        <h1 className="text-3xl font-bold text-white mt-6">{title}</h1>
        <p className="text-slate-400 mt-1 mb-6">Last updated {UPDATED}</p>
        {children}
        <p className="mt-10 pt-4 border-t border-slate-800 text-slate-400">
          See also: <Link to={other.to}>{other.label}</Link>
        </p>
        <p className="mt-3 text-xs text-slate-500">© {new Date().getFullYear()} Nebulux LLC. Nebulux AI is owned and operated by Nebulux LLC.</p>
      </article>
    </div>
  );
}

export function Terms() {
  return (
    <LegalPage title="Terms of Service" other={{ to: "/privacy", label: "Privacy Policy" }}>
      <p>
        Nebulux AI is owned and operated by <strong>Nebulux LLC</strong> ("Nebulux LLC", "we", "us" or "our"). These terms are an agreement between you and Nebulux LLC.
      </p>
      <p>
        These terms cover your use of Nebulux AI at nebuluxai.com, including its AI chat, Nebulux Code,
        the Website and Game Designers and the sites and games people publish with it. By
        creating an account or using Nebulux AI you agree to them. If you don't agree, please don't use it. If you choose "I don't agree" when we ask you to accept them, your account is removed: you're signed out on every device, and that email address can't be used to sign in or to make a new account again unless we restore it.
      </p>

      <h2>Who can use it</h2>
      <ul>
        <li>You must be at least 13 years old. If you're under 18, you need a parent or guardian's permission, especially before buying anything.</li>
        <li>Keep your login to yourself. You're responsible for what happens on your account.</li>
        <li>One account per person. Creating extra accounts to collect free credits, free trials or discounts isn't allowed.</li>
      </ul>

      <h2>Payments are turned off for now</h2>
      <ul>
        <li>Right now nothing can be bought anywhere on Nebulux AI, Nebulux Orbit or the sites people publish with them: no plans, usage credits, API funds or purchases on a site. Every buy button is switched off and no checkout opens, so nothing can be charged.</li>
        <li>We will never ask you to pay by email, chat, phone or a link that isn't on our own sites. If anyone asks you to pay for Nebulux, it's a scam: don't pay, and tell us.</li>
        <li>Before payments open we'll update these Terms. The parts below about paid plans, usage credits, API balances and selling on your site only apply once payments are open.</li>
      </ul>

      <h2>Plans and credits</h2>
      <ul>
        <li>Using the AIs counts toward usage limits that every AI shares: one that resets 5 hours after your first message and a weekly one that resets every Thursday at 8:00 AM Central time. Promo codes can give free credits, or a percentage off at checkout once payments open.</li>
        <li>Credits have no cash value, can't be sold or transferred, and may expire as described in the app.</li>
        <li>Paid plans are charged through our payment providers at the price shown before you pay. They save your card and charge it each month, or each year on a yearly plan, while your plan renews; we never see or store your card number. Your password is stored by us, scrambled (hashed) so it can't be read, not even by us; keep it secret, and you're responsible for what's done with your account.</li>
        <li>Usage credits are bought as an amount of money, from $5 to $500. They're used only when your 5-hour limit runs out, until it resets. They never extend the weekly limit, and what they pay for still counts toward it. You can set how much of them may be spent a day.</li>
        <li>Some promo codes give a discount instead of credits. Each person can use a discount code once, it only works on what it says it's for, and it may have an end date or a limited number of uses.</li>
        <li>Credits or rewards gained by cheating — fake sign-ups, exploiting bugs — can be removed, and the account can be suspended.</li>
      </ul>

      <h2>Free week of Pro</h2>
      <ul>
        <li>Enjoy a free week of Pro membership until we get our plans set up. Every new account gets a free week of Pro. No credit card is needed and nothing is charged.</li>
        <li>When the week ends, the account goes back to the Free plan, unless you choose to buy Pro.</li>
        <li>Websites and games you published during the week stay online. While you have more websites than the Free plan allows, you can't publish a new one, and Pro-only features, such as Nebulux Code, stop when the week ends.</li>
        <li>One free week per person. Each email address can get it only once, even if the account is deleted and made again.</li>
        <li>Payments are turned off for now, so paid plans and usage credits can't be bought yet.</li>
      </ul>

      <h2>Plan changes by our team</h2>
      <ul>
        <li>The Nebulux AI team can change a plan you didn't buy, at any time. That includes the Free plan, the free week of Pro, or a plan we gave you. Changing it can end a free week early.</li>
        <li>A plan you bought is never changed from our admin tools. It changes only when you change or cancel it, or when its payment fails or is refunded.</li>
        <li>Breaking these terms can still lead to a suspended or removed account, as described below.</li>
      </ul>

      <h2>Enterprise</h2>
      <ul>
        <li>The Enterprise plan is only for legally registered organizations. You apply with your organization's details, we check them, and we may decline an application.</li>
        <li>Enterprise is priced per seat. We send a quote before anything is charged, and turn the plan on once it's paid.</li>
        <li>The organization's credits are shared by everyone on it. The person who applied manages who is on it and is responsible for how those people use Nebulux AI.</li>
      </ul>

      <h2>AI answers</h2>
      <p>
        Answers, code, sites and games made by the AI can be wrong, incomplete or unsafe. Check anything important
        before relying on it, and don't use the AI for medical, legal, financial or safety decisions. You're
        responsible for how you use what it produces.
      </p>

      <h2>The Nebulux Browser</h2>
      <p>
        Nebulux Code has a built-in browser. <strong>The AI can see, read and act on whatever you open in the Nebulux
        Browser</strong>, and it searches the web there to answer your questions. If you sign in to a website or account
        inside the Nebulux Browser, the AI may be able to use that account the way you could. Only open pages and sign in
        to accounts there if you are OK with the AI using them, and never enter bank, card or other sensitive details in it.
        You are responsible for what happens on websites and accounts you use through it.
      </p>
      <p>
        <strong>Nebulux in Chrome</strong> (Pro and above) is an extension that lets the AI in your Nebulux Code chats use a
        window of your own browser, including sites you are signed in to. It asks you before it uses each website, and again
        before it sends, buys, posts or deletes something. The AI can make mistakes or be misled by what a page says, so
        watch what it does and press Stop if it goes wrong. You are responsible for what you allow it to do.
      </p>

      <h2>Cloud sessions in Nebulux Code</h2>
      <p>
        In a <strong>cloud session</strong>, your request is run on our servers, so it keeps going if you close the tab
        or go offline, and the reply is waiting when you come back. Replies are kept on our servers for about a day and
        then deleted. A <strong>local session</strong> runs while your tab is open and keeps the chat in your browser.
      </p>

      <h2>Sign-in on websites you publish</h2>
      <p>
        Websites you publish can let visitors <strong>sign in with Google</strong>. If you add it, you are responsible for
        how you use your visitors' information: tell them on your site what you use their name and email for, only ask
        people to sign in when your site needs it, and never use it for spam or anything unlawful. With Pro or higher you
        can use your own Google sign-in app; you're then also responsible for following Google's rules for it.
      </p>

      <h2>The Nebulux API and API billing</h2>
      <p>
        On the Nebulux Platform (nebuluxai.com/api) you can make API keys to use Nebulux AI from your own code, and turn on
        AI for visitors on your websites. These are <strong>paid separately from your plan</strong>, from prepaid balances:
      </p>
      <ul>
        <li><strong>You are charged every time</strong> a request is made with one of your API keys, <strong>including every message you send in the Playground</strong>, and every answer the AI gives on your websites if you turned on AI for visitors.</li>
        <li>Each AI has its own prepaid balance (Nebulux AI, Galaxy, Space and Nebula), and a request is paid from the balance of the AI it uses. Prices: Nebulux AI $0.10 per request plus $0.10 per credit of reply (one credit per started 10,000 characters, more on high effort); Galaxy 2x, Space 3x, Nebula 5x. The smallest amounts you can add are $2, $3, $4 and $5.</li>
        <li>You need to agree to API billing and add money before you can make a key or use the Playground, and turn on <strong>Settings → Usage → Use API key credits</strong> before your keys and website AI work.</li>
        <li>Money added to an API balance is not refundable, can't be moved between AIs and can't be turned into plan credits. Requests stop when a balance runs out.</li>
        <li>You are responsible for everything done with your keys. Keep them secret; if one leaks, delete it. Requests already made stay charged.</li>
        <li>You must be 18 or older, or have a parent or guardian's permission, to add money.</li>
      </ul>

      <h2>What you publish</h2>
      <ul>
        <li>You keep ownership of what you create. By publishing a site or game you let us host, show and copy it as needed to run Nebulux AI.</li>
        <li>You're responsible for what you publish. Only publish things you made or have permission to use.</li>
        <li>If someone makes a claim against Nebulux LLC because of something you published or did that breaks these terms or the law, you agree to cover the reasonable costs of that claim, including lawyers' fees.</li>
        <li>Published sites and games are public: anyone with the address can see them.</li>
        <li>If you sell things on your site, you are the seller and are responsible for delivering what you sell, for refunds to your buyers and for following the law. Nebulux AI keeps a platform fee from each sale, as shown when you set up selling.</li>
        <li>Payouts for your sales are sent after a waiting period, so that card disputes can come in first, and a payout can be held while we check a sale that looks like fraud (for example, buying from your own site). A sale that turns out to be fraudulent or is charged back isn't paid out.</li>
      </ul>

      <h2>Not allowed</h2>
      <p>You may not use Nebulux AI, or publish anything with it, that:</p>
      <ul>
        <li>tricks people into giving passwords, card numbers or other private information (phishing);</li>
        <li>scams people, sells things that don't exist, or pretends to be another person, company or brand;</li>
        <li>spreads malware or harmful downloads, or attacks other systems;</li>
        <li>is illegal, sexual content involving minors, hate, harassment, threats, or graphic violence;</li>
        <li>copies other people's work in a way that breaks their copyright or trademark;</li>
        <li>tries to get around credit limits, bans or other safety measures, or overloads the service.</li>
      </ul>

      <h2>Reports and removal</h2>
      <p>
        Anyone can report a published site or game with the Report link on it. We can take down content, remove
        credits, or suspend or delete accounts that break these terms, with or without warning. Content that was
        taken down can't be published again under the same name. If you think we made a mistake, tell us through
        the contact page and we'll look at it again.
      </p>

      <h2>Copyright complaints</h2>
      <p>
        If you think a site or game published with Nebulux AI copies your work without permission, you can flag it
        with its Report link (choose "Copyright or impersonation"). To have it taken down, send us a complaint
        through <Contact /> that includes:
      </p>
      <ul>
        <li>your name, postal address, phone number and email;</li>
        <li>the work you own, and the link to the site or game that copies it;</li>
        <li>a statement that you believe in good faith that the use isn't allowed by you, your agent or the law;</li>
        <li>a statement that what you sent is accurate and, under penalty of perjury, that you own the copyright or may act for its owner;</li>
        <li>your signature (typing your full name is enough).</li>
      </ul>
      <p>
        When a complaint has all of this, we take the site or game down and let the person who published it know.
        If they think it was taken down by mistake, they can send us a counter-notice the same way, with their name,
        postal address, phone number and email; the link that was taken down; a statement, under penalty of perjury,
        that they believe in good faith it was taken down by mistake; their agreement to the jurisdiction of the
        federal court for their address (or, outside the United States, any court where Nebulux LLC can be found)
        and to accept legal papers from the person who complained; and their signature. We send the counter-notice
        to the person who complained, and we may put the content back 10 to 14 business days later unless they tell
        us they've gone to court. We delete the accounts of people who repeatedly publish other people's work
        without permission. A complaint or counter-notice that knowingly says something false can make the person
        who sent it responsible for the harm it causes.
      </p>

      <h2>Other companies' names and logos</h2>
      <p>
        Nebulux AI shows the names and logos of other apps and websites, for example on the buttons that connect your
        Gmail, Slack or Spotify. They belong to their owners. We show them only so you can tell which app or website
        a button opens or connects to. That doesn't mean those companies are connected to Nebulux LLC or endorse
        Nebulux AI.
      </p>

      <h2>If something you paid for doesn't arrive</h2>
      <p>
        If you pay for something (a plan, usage credits, an API balance or anything else) and you don't get it in
        time, or don't get it at all, please contact support through <Contact /> and tell us the email on your
        account and what you bought. <strong>The best we can do is try to get it to you.</strong> We'll look into it and
        work to deliver it, but we can't guarantee 100% that you will get it, or that you'll get it by a certain time.
      </p>

      <h2>No warranty</h2>
      <p>
        Nebulux AI is provided "as is". We work to keep it running, but it may change, have errors or be
        unavailable, and features, plans and prices can change. To the fullest extent the law allows, we are not
        liable for any damages or losses of any kind that come from using (or not being able to use) Nebulux AI.
        If we're found liable anyway, our total liability for all claims is limited to what you paid us in the 12
        months before the claim. Nothing here limits rights you have by law that can't be limited.
      </p>

      <h2>Ending</h2>
      <p>
        You can stop using Nebulux AI and delete your account at any time from your profile. We may update these
        terms and the Privacy Policy. When we do, we ask everyone to accept the new version in the app, and you can't
        keep using Nebulux AI until you do. If you choose "I don't agree", your account is removed as described at the
        top. An account that hasn't accepted within 30 days of being asked counts as inactive, and we may delete it
        and everything in it.
      </p>

      <h2>Which law applies</h2>
      <p>
        Nebulux LLC is a Texas limited liability company. These terms, and any dispute about them or about Nebulux AI,
        are governed by the laws of the State of Texas and the United States federal laws that apply there, without
        regard to rules that would make another place's laws apply. Disputes will be heard in the state or federal
        courts located in Texas, and you and we agree to those courts. If you have a problem, please contact us first
        through <Contact /> so we can try to fix it. If the law where you live gives you rights that an agreement like
        this can't take away, you keep them. If a court finds that part of these terms can't be enforced, the rest of
        the terms still apply.
      </p>

      <h2>Contact</h2>
      <p>Questions about these terms? Contact us through <Contact />.</p>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy" other={{ to: "/terms", label: "Terms of Service" }}>
      <p>This explains what Nebulux AI collects, why, and who helps us run it. Nebulux AI is owned and operated by <strong>Nebulux LLC</strong> ("we", "us"), which is responsible for the information described here.</p>
      <div className="my-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
        <p className="font-semibold text-white">In short</p>
        <ul>
          <li>We never sell your information: not your birthday, your password or other sign-in details, your chats, or anything else about you. We don't show ads or use tracking cookies.</li>
          <li>If you're signed in, your chats are saved with your account so they show on all your devices. The website and game you are working on (even before you publish), published websites and games, and game progress are kept on our servers with your account.</li>
          <li>What you ask the AI goes to Google (or to Cloudflare's AI when Google's is busy) to get an answer. Our team doesn't read your chats or what you send the AI, and our admin tools can't show them: they show only how much you use it. If the AI's safety filter refuses a message, we're told who sent it and why, never the words. We only see a chat if you send it to us yourself, by reporting a reply.</li>
          <li>You can download a copy of your data or delete your account at any time.</li>
          <li>If you connect other apps (like Zoom, Slack or Gmail), Nebulux reads them only when you ask, never sells what it reads, and you can disconnect them at any time.</li>
          <li>We store your password, but only scrambled (hashed), so no one can read it, not even us. We never store your card: our payment providers keep it and charge it for renewals.</li>
        </ul>
      </div>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address, and your name and picture if you sign in with Google.</li>
        <li><strong>Birthday:</strong> the date you enter once after signing in, used only to check your account can use Nebulux AI and Nebulux Orbit. It's never shown to anyone, never sold and never shared.</li>
        <li><strong>Forms on sites people make:</strong> if you fill in a form on a site made with Nebulux AI (a booking, an RSVP, a sign-up), what you type is kept for that site's owner to read, up to their latest 200 messages. Password and card-number fields are never sent, and the owner can delete messages at any time.</li>
        <li><strong>What you make:</strong> the sites and games you publish, and the website and game you are working on.</li>
        <li><strong>Files you upload:</strong> pictures and ZIP files you add in the Website Designer are checked for anything harmful before they're used: dangerous file types are refused, and the AI (Google's Gemini) looks at the rest. If a file is refused as harmful, our team gets an email about it, with the file attached when that is safe, so we can look at it.</li>
        <li><strong>Your chats:</strong> if you're signed in, your chats (the messages you send and the AI's answers) are saved with your account so they appear on every device you sign in on. They're private to your account. Our admin tools never show anyone's chats or messages, and we don't read them unless the law requires it. A reply you choose to report is the exception: you send that one to us yourself (see "Messages" below). Pictures you attach aren't kept with your account. Deleting a chat deletes it from your account too. If you're not signed in, chats stay only in your browser.</li>
        <li><strong>Prompts:</strong> what you send the AI, including any images you attach in the chat, passes through our servers to Google (or Cloudflare's AI when Google's is busy) to get an answer. We count how many messages you send, which AI answered and the usage it took. We don't keep the words: apart from the chats saved with your account (above), we don't keep what you send, or any images. Since December 21, 2026, we no longer keep the start of your latest questions. Copies kept before then are hidden from our team.</li>
        <li><strong>Free week of Pro:</strong> enjoy a free week of Pro membership until we get our plans set up. It needs no credit card, so we collect no payment details for it. So each person gets the free week once, we keep a scrambled fingerprint of your email address (not the address itself). It stays even if you delete your account.</li>
        <li><strong>Connected apps:</strong> if you connect an app in Settings → Connectors (for example Zoom, Slack, Notion, Gmail or Google Calendar), you sign in on that company's own page and choose to allow it. We keep the permission the app gives us, encrypted, and the name of the account you connected (usually its email address or username). Nebulux AI and Nebulux Orbit share these connections, so you only connect once. We read an app only when you ask about it in a chat or open it in Connectors. For most apps that's what its page in Connectors shows under "What Nebulux sees" (for Zoom: your upcoming meetings' topic, start time and length). When you ask Notion or Dropbox about a topic, we search for it there: for Dropbox, the names of the matching files; for Notion, the matching pages and the text of the two best ones. What it reads is sent with your question to Google to write the answer; we don't keep a separate copy, and it stays only in the chat where you asked until you delete that chat. Nothing is sent, posted or added to an app unless you press Send or confirm it first.</li>
        <li><strong>WhatsApp:</strong> if you link your WhatsApp by sending a code to Nebulux's WhatsApp number, we keep your number (encrypted) and your last few messages with Nebulux AI there (up to six), so it can follow the conversation. What you send there goes to Google to write the answers, like any chat. Nebulux only messages your own number, only after you write to it or ask it to in a chat, and it can't see your other WhatsApp chats. Send STOP there, or press Disconnect in Connectors, to unlink: that deletes your number and those messages. Meta, which runs WhatsApp, handles the messages under WhatsApp's own privacy policy.</li>
        <li><strong>Usage:</strong> how many credits you use on each AI, your plan, and any promo code you redeem.</li>
        <li><strong>Payments:</strong> payments are turned off right now, so we collect no payment details. Once they open: what you bought, when, and whether it renewed. Your card is entered on our payment provider's checkout page and saved by them, not by us. That page also asks for your name and full billing address, which the payment provider keeps to process your payment. If your plan renews every month or every year, they charge the saved card and only tell us that it was paid. We never see or store your card number, and we don't keep your billing address.</li>
        <li><strong>Sign-in:</strong> your email address, and your password stored scrambled (hashed with a random salt) so it can't be read back, not even by us. We also keep which devices are signed in (as a scrambled token that expires after 60 days), and short-lived codes we email you to confirm your address or reset your password (they expire within an hour). To warn you if someone else signs in, we remember which kinds of devices you use (the browser, system and country, scrambled) and email you when a new one signs in. For two-step verification we keep the secret key for your authenticator app and the devices you chose to remember.</li>
        <li><strong>Messages:</strong> what you send through the contact form or to support@nebuluxai.com, with your email address so we can reply. Emails to support are read by the AI (Google's Gemini) so it can write a first reply, and a person on our team gets a copy too. If you report an AI reply, that reply and the question you asked just before it are sent to us too.</li>
        <li><strong>Email choices:</strong> if you stop announcement emails with the link in one, we keep your email address on a do-not-send list, so they don't start again, even if you make a new account. Emails about your account, like sign-in codes, still come.</li>
        <li><strong>Voice:</strong> if you use the microphone button, your browser turns what you say into text (Chrome and Edge do this on Google's or Microsoft's servers). We only receive the text you then send.</li>
        <li><strong>Enterprise applications:</strong> your organization's legal name, type, where it's registered, registration number or EIN, website, and your name, role, work email and phone. Only the Nebulux AI team sees them, to check the organization is real and send a quote.</li>
        <li><strong>Admin actions:</strong> when the Nebulux AI team changes an account's plan, credits, access or a promo code, or takes a page down, we record what changed, on which account, which team member did it and roughly where they were (city and country), to catch mistakes and misuse.</li>
        <li><strong>Sign-in safety:</strong> to stop people guessing passwords or sign-up codes, we briefly count sign-in tries for each email address and network. The counts are kept for at most an hour and aren't used for anything else.</li>
        <li><strong>Robot check:</strong> when you sign up or ask for a password reset, Cloudflare Turnstile checks that you're a person and not a bot. To do that, Cloudflare looks at your browser and connection (for example your IP address); it isn't used for ads and doesn't track you across websites.</li>
        <li><strong>AI on websites people make:</strong> if a website made with Nebulux AI has an AI chat and you use it, your messages pass through our servers to Google to get an answer. We don't keep what you wrote. The website's owner pays for each answer, so we record the cost and time (not the text), and we briefly count messages from each network so one visitor can't use it up.</li>
        <li><strong>Waitlist:</strong> if you leave your email on our "down for maintenance" page, we keep it only to tell you when Nebulux AI opens. Ask us through <Contact /> and we'll remove it.</li>
        <li><strong>Shared chats:</strong> when you press Share on a chat, we keep a copy of it (what's in it at that moment) and your first name, so the people you send the link to can read it. They need a Nebulux AI account to open it. We also note who opened a shared Nebulux Code chat and when, to give the sharer their reward if a friend upgrades.</li>
        <li><strong>Error reports:</strong> if something crashes in your browser, we get the error message, the page's address, your browser type and your account ID, never what you typed.</li>
        <li><strong>API and Playground:</strong> requests made with an API key or in the Playground pass through our servers to Google to get an answer. We keep which key was used, when, which AI and what it cost, not the text of the request or the answer.</li>
        <li><strong>Reports:</strong> when you report a site we keep your reason and note, plus a scrambled (hashed) form of your IP address so the same person can't report one page many times.</li>
        <li><strong>Game progress:</strong> if you're signed in, what a game saves (levels, scores, unlocks) is kept with your account so you can carry on later, until you delete it on the game's page or delete your account. Some games have leaderboards: when you play one signed in, your best score is shown on it with your username (not your email) for everyone to see.</li>
        <li><strong>Usage analytics:</strong> Cloudflare Web Analytics counts page visits (which pages are opened, how long they take to load, and which website sent you here) to help us see what's working. It uses no cookies, doesn't track you across other websites, and isn't used for ads.</li>
        <li><strong>Technical data:</strong> like any website, our hosting provider handles IP addresses and basic request logs to deliver pages and block attacks. Some of our pages load a font from Google Fonts, so your browser connects to Google, which sees your IP address.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and the features you use, and to count and enforce credits.</li>
        <li>To keep Nebulux AI safe: stopping abuse, reviewing reported content and preventing fraud.</li>
        <li>To handle payments and pay site owners for their sales.</li>
        <li>To check Enterprise applications.</li>
      </ul>
      <p>We never sell your personal information, including your birthday, your password and other sign-in details (credentials), your connected apps' data, your chats or what you make. We don't rent or trade it either, and we don't show you ads.</p>

      <h2>What our team can see</h2>
      <ul>
        <li>Our admin tools show your account (email, name, plan, when you joined), how much you use each AI (counts and times, never the words), and the websites and games you publish, so we can keep them safe and remove ones that break the rules.</li>
        <li>They never show your chats, the messages you send the AI or its answers. People's messages stay private, even from us: we don't read them unless the law requires it.</li>
        <li>If the AI's safety filter refuses a message, we get an email saying who sent it and the reason the filter gave (for example, safety), so we can stop abuse. It never includes the message itself.</li>
        <li>Our team can change a plan you didn't buy, like the Free plan, the free week or a plan we gave you. A plan you paid for can't be changed from our admin tools.</li>
      </ul>

      <h2>Who helps us run it</h2>
      <ul>
        <li><strong>Payment providers</strong> — run the checkout and handle your card once payments open (they're turned off right now). We never see or store your card number.</li>
        <li><strong>Resend</strong> — sends our emails (sign-up codes, a welcome email, password resets, two-step codes, low API balance alerts, support replies), and now and then an announcement about Nebulux AI, which you can stop with the link at the bottom of each one.</li>
        <li><strong>GitHub</strong> — only if you connect your GitHub account in Nebulux Code. Your GitHub token stays in your browser and is only sent to GitHub; the files you add to a chat are sent to the AI with your question.</li>
        <li><strong>The apps you connect</strong> — only the ones you connect in Settings → Connectors. We use the permission you gave to read what you ask about, or to send something you confirmed, and nothing else. Each app's own privacy policy covers what it does with your data.</li>
        <li><strong>DuckDuckGo and the websites you open</strong> — when you use the Nebulux Browser in Nebulux Code, your searches go to DuckDuckGo and the pages you open are fetched by our server. The AI can see, read and act on whatever you open there, including pages you are signed in to.</li>
        <li><strong>Nebulux in Chrome</strong> — only if you add it and allow a website: the text, buttons and sometimes a picture of the page in the AI's own window go to the AI with your question, so it can do what you asked. It doesn't read your other tabs or your history, and the list of websites you allowed stays in your browser.</li>
        <li><strong>Cloudflare</strong> — hosting and our database: accounts, sign-in, published pages, credits, drafts and game progress. Cloudflare Turnstile runs the robot check on sign-up and password reset. Cloud sessions in Nebulux Code run there and their replies are deleted after about a day. When Google's AI is busy or not working, Cloudflare's own AI (Workers AI) writes the answer instead, so your prompt and chat context go to Cloudflare then.</li>
        <li><strong>API keys and API billing</strong> — we keep your API keys only in scrambled form (we can't read them back), plus each key's name and when and how often it's used, your API balances, and a history of what was added and what each request cost.</li>
        <li><strong>Google sign-in on published websites</strong> — when you sign in to a website someone made with Nebulux AI, Google gives us your name, email address and profile picture. We keep them so <strong>that website's owner can see who signed in</strong> (and how often), and we sign you in to that site. The owner can remove you from their list, and you can ask us to delete it. If the owner uses their own Google sign-in app, Google's screen shows their app instead of ours.</li>
        <li>
          <strong>Google (Gemini API)</strong> — writes the AI answers, so your prompts and chat context are sent to
          Google. On the plan we use, Google may keep them and use them to improve its products, and people at
          Google may review them. It also checks files you upload, writes the first reply to support emails, and helps check
          published pages for safety. Wherever this policy says something is sent to Google to get an answer, it can go to
          Cloudflare's AI instead when Google's is busy.{" "}
          <strong>Don't put passwords, health information or other secrets into the AI.</strong>
        </li>
        <li><strong>When the law requires it</strong> — we share information with police, courts or other authorities only when the law requires it (for example, a valid court order), or when it's needed to protect someone from serious harm.</li>
      </ul>

      <h2>Google user data</h2>
      <p>
        You can sign in with Google on Nebulux AI, and on websites made with Nebulux AI that turn it on. Here's exactly
        what happens with the information Google gives us:
      </p>
      <ul>
        <li><strong>What we get:</strong> when you sign in with Google, your name, email address and profile picture (Google's "openid", "email" and "profile" permissions). Signing in doesn't give us your Gmail, Drive, contacts, calendar or anything else in your Google account. If you also connect a Google app in Settings → Connectors, we ask only for that app's permission, and only after you choose it: Gmail ("gmail.readonly", plus "gmail.send" if you turn on sending), Google Calendar ("calendar.events"), Google Drive ("drive.readonly"), Google Tasks ("tasks.readonly"), YouTube ("youtube.readonly") or Google Contacts ("contacts.readonly").</li>
        <li><strong>How we use it:</strong> to create your account and sign you in, show your name and picture in the app, and, when you sign in to a website made with Nebulux AI, sign you in to that website and show its owner who signed in. For a Google app you connected, only to show you what's in it and answer your questions about it when you ask. An email is sent or an event added only after you confirm it.</li>
        <li><strong>Who we share it with:</strong> for website sign-ins, only that website's owner. What a connected Google app shows is sent with your question to Google's Gemini API to write the answer (or to Cloudflare's AI, Workers AI, when Gemini is busy). Otherwise nobody, apart from Cloudflare, which stores our database for us. We never sell it, use it for ads, or use it to train AI models.</li>
        <li><strong>How it's kept safe:</strong> it's stored in our database on Cloudflare and only sent over secure (https) connections. Only the Nebulux AI team can look at accounts, and only to run the service, keep it safe or follow the law.</li>
        <li><strong>Keeping and deleting:</strong> we keep it while your account is open. Deleting your account deletes it, and disconnecting a Google app in Connectors deletes the permission we kept for it. For a website sign-in, it's kept until the website's owner removes you, the website is deleted, or you ask us to delete it through <Contact />. You can also remove Nebulux AI's access at any time at <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>.</li>
      </ul>
      <p>
        Nebulux AI's use and transfer of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.
      </p>

      <h2>What's public</h2>
      <p>
        Sites and games you publish are public, and so is anything you add to the gallery, and your username and best score on a game's leaderboard. Your chats and unpublished
        drafts are not shared with other users.
      </p>

      <h2>Stored on your device</h2>
      <p>
        We use your browser's storage for sign-in, settings such as your theme, and a copy of your chats, website projects and
        attached images (so they open fast and work offline). When you sign out, your chats are put aside on that device and come back when you sign in
        there again; Settings → Security can remove them completely. We don't use advertising or tracking cookies.
      </p>

      <h2>Keeping and deleting</h2>
      <p>
        We keep your data while your account is open. You can download a copy of it at any time (Settings → Security →
        Download my data). You can delete your account at any time from your profile;
        that also deletes your published sites and games, your drafts, your game progress, the chats saved with your
        account, your connected apps, and the chats and projects saved in that browser. We keep records we need for payments, fraud prevention or the law, and a
        copy of any page we took down for breaking the rules.
      </p>
      <p>
        To remove one connected app, open Settings → Connectors, pick the app and press Disconnect: we delete the permission we
        kept for it. You can also remove Nebulux's access from that app's own settings (for Zoom: App Marketplace → Manage →
        Added Apps → Remove).
      </p>

      <h2>Security</h2>
      <p>
        We protect your information with secure (https) connections, scrambled (hashed) passwords and limited team
        access, but no service can be 100% secure. If you pay for something and it
        arrives late or not at all, see the <Link to="/terms">Terms of Service</Link>: contact support through <Contact /> and
        we'll try to get it to you, though we can't guarantee 100% that you'll get it.
      </p>

      <h2>Children</h2>
      <p>Nebulux AI isn't for children under 13, and we don't knowingly collect their information.</p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy we'll update the date above, and tell you in the app for important changes.
        Questions or requests about your data: contact us through <Contact />.
      </p>
    </LegalPage>
  );
}
