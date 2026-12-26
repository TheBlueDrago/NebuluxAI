import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import usePageTitle from "@/hooks/usePageTitle";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_LINK, POSTAL_ADDRESS, DMCA_AGENT } from "@/lib/company";
import { LEGAL_UPDATED_TEXT } from "../../cloudflare-lib/legalDate.js";

// Public /terms and /privacy pages, linked from sign-up, log-in, billing and the
// report page. Plain language on purpose; keep them in step with what the app does.
// The date below is also the user agreement's version: changing the Terms or the Privacy Policy
// means a new LEGAL_UPDATED (or LEGAL_REV) and LEGAL_HASH in cloudflare-lib/legalDate.js, and then everyone who
// accepted before is asked again ("Updated"); npm test fails until that's done (test-terms.mjs).
const UPDATED = LEGAL_UPDATED_TEXT;
// The support address is in every Terms of Service and Privacy Policy (owner + Vidish 2026-12-23), with the contact form
// (/contact) as the other way. The phone number is the one in the site's footer. The contact details count for the
// fingerprint above too (src/lib/company.js), so filling in the postal address asks everyone again.

function Contact() {
  return (
    <>
      <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> (or <Link to="/contact">our contact form</Link>)
    </>
  );
}
const Mail = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
const Phone = () => <a href={CONTACT_PHONE_LINK}>{CONTACT_PHONE}</a>;
function Reach() {
  return (
    <ul>
      <li><strong>Company:</strong> Nebulux LLC, a Texas limited liability company</li>
      {POSTAL_ADDRESS && <li><strong>Mail:</strong> {POSTAL_ADDRESS}</li>}
      <li><strong>Email:</strong> <Mail /></li>
      <li><strong>Phone:</strong> <Phone /></li>
      <li><strong>Form:</strong> <Link to="/contact">our contact form</Link></li>
    </ul>
  );
}

function LegalPage({ title, other, children }) {
  usePageTitle(title);
  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 px-4 py-10">
      <article className="max-w-2xl mx-auto text-sm leading-relaxed [&_h2]:text-white [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:scroll-mt-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_li]:mb-1 [&_a]:text-indigo-300 [&_a]:underline">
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
        creating an account or using Nebulux AI you agree to them. If you don't agree, please don't use it. If you choose "I don't agree" when we ask you to accept them, your account is removed: you're signed out on every device, and that email address can't be used to sign in or to make a new account again for 12 months, unless we restore it. After 12 months the removed account and everything in it is deleted.
      </p>

      <h2>Who can use it</h2>
      <ul>
        <li>You must be at least 13 years old. If you're under 18, you need a parent or guardian's permission, especially before buying anything.</li>
        <li>Enter your real birthday. Entering a false birthday breaks these terms, and the account will be removed.</li>
        <li>If the birthday entered is under 13, the account and its information are deleted right away. A parent or guardian who thinks their child under 13 has an account can email <Mail /> to have the child's information removed (see "Children" in the <Link to="/privacy">Privacy Policy</Link>).</li>
        <li>Keep your login to yourself. You're responsible for what happens on your account. We store your password only scrambled (hashed), so no one can read it, not even us.</li>
        <li>One account per person. Making extra accounts to get more free use, more free weeks or more discounts isn't allowed.</li>
        <li>Other people can see your username, for example in games and next to your comments. Pick one that isn't rude and doesn't pretend to be someone else or our team, and don't use your full real name.</li>
      </ul>

      <h2>Payments are turned off for now</h2>
      <ul>
        <li>Right now nothing can be bought anywhere on Nebulux AI, Nebulux Orbit or the sites people publish with them: no plans, usage credits, API funds or purchases on a site. Every buy button is switched off and no checkout opens, so nothing can be charged.</li>
        <li>We will never ask you to pay by email, chat, phone or a link that isn't on our own sites. If anyone asks you to pay for Nebulux, it's a scam: don't pay, and tell us.</li>
        <li>Before payments open we'll update these Terms. The parts below about paid plans, usage credits, API balances and selling on your site only apply once payments are open.</li>
      </ul>

      <h2 id="plans">Plans and usage limits</h2>
      <p>These are Nebulux AI's plans, with prices in US dollars. Pro and Team can't be bought yet, because payments are turned off, and you always see the price before you pay.</p>
      <ul>
        <li><strong>Free:</strong> $0. Nebulux AI, our everyday AI, and up to 3 published websites.</li>
        <li><strong>Pro:</strong> $15 a month, or $144 a year. All four AIs (Nebulux AI, Galaxy, Space and Nebula), Nebulux Code, Nebulux in Chrome and up to 10 published websites.</li>
        <li><strong>Team:</strong> $20 a month, or $192 a year, for up to 3 people. Everyone on it gets what Pro has (see "The Team plan" below).</li>
        <li><strong>Enterprise:</strong> a price for each seat, which we quote, for registered organizations. It's paused right now (see "Enterprise" below).</li>
        <li><strong>Nebulux Orbit</strong> has plans of its own: Orbit Free ($0), Orbit Starter ($5.99 a month) and Orbit Expert ($14.99 a month). The paid ones can't be bought yet either.</li>
      </ul>
      <p>How much you can use them:</p>
      <ul>
        <li>Every AI on Nebulux AI shares two usage limits: <strong>100,000 tokens every 5 hours</strong>, counted from your first message, and <strong>1,000,000 tokens a week</strong>, which starts again every Thursday at 8:00 AM Central time. A token is about 4 characters. Right now the limits are the same on every plan. When one runs out, the AIs wait until it starts again.</li>
        <li>What counts is your message, any picture in it, the AI's reply and a quarter of its thinking, not the earlier messages in the chat. The stronger AIs use the limits up faster: Galaxy counts 1.5 times, Space 2 times and Nebula 3 times. Settings → Usage shows how much you've used.</li>
        <li><strong>Nebulux Orbit has its own limit and its own plans.</strong> Orbit has only a 5-hour limit, not a weekly one: 50 credits every 5 hours on Orbit Free. In Orbit, one credit is 2,000 tokens of what the AI writes and thinks, so 50 credits are the same 100,000 tokens. Orbit's paid plans, Orbit Starter (150 credits every 5 hours) and Orbit Expert (400 credits every 5 hours), can't be bought right now. Using Orbit doesn't use up your Nebulux AI limits, and Nebulux AI's plans (Free, Pro, Team and Enterprise) don't change Orbit's.</li>
        <li>Once payments open, a promo code can take a percentage off a plan. It never works on usage credits. Each person can use a code once, only on the plans it says it's for, and it may have an end date or a limited number of uses.</li>
        <li>On the Free plan you can use Nebulux AI. The stronger AIs, Galaxy, Space and Nebula, come with Pro and above, including the free week of Pro.</li>
        <li>Usage credits have no cash value and can't be sold or moved to another account. If we can't deliver usage credits you paid for, we refund them (see "If we can't deliver something you paid for" below).</li>
        <li>Once payments open, paid plans are charged through Stripe, our payment company, at the price shown before you pay. Stripe saves your card and charges it each month, or each year on a yearly plan, until you cancel. You can change your card or cancel at any time in Settings → Billing. After you cancel you aren't charged again, and the account goes back to the Free plan when the paid plan ends. If a payment fails, Stripe tries again, and the plan ends if it still can't be paid. We never see or store your card number.</li>
        <li>Usage credits are bought as an amount of money, from $5 to $500. They're used only when your 5-hour limit runs out, until it resets. They never extend the weekly limit, and what they pay for still counts toward it. You can set how much of them may be spent a day.</li>
        <li>Anything gained by cheating, such as fake sign-ups or using a bug on purpose, can be taken away, and the account can be suspended.</li>
      </ul>

      <h2>Free week of Pro</h2>
      <ul>
        <li>Enjoy a free week of Pro membership until we get our plans set up. Every new account gets a free week of Pro. No credit card is needed and nothing is charged.</li>
        <li>The week is 7 days, counted from when your account is made. Then the account goes back to the Free plan by itself: nothing is charged and nothing renews. Buying Pro will be possible once payments open.</li>
        <li>We won't end your free week early, and changing your plan doesn't end it. The only exceptions are if you break these terms or abuse the offer, for example by making extra accounts to get more free weeks.</li>
        <li>Websites and games you published during the week stay online. While you have more websites than the Free plan allows, you can't publish a new one, and Pro-only features stop when the week ends, such as Galaxy, Space, Nebula and Nebulux Code.</li>
        <li>One free week per person. If you delete your account and make a new one with the same email address within 12 months, the new account doesn't get another free week.</li>
        <li>Payments are turned off for now, so paid plans and usage credits can't be bought yet.</li>
      </ul>

      <h2>The Team plan</h2>
      <ul>
        <li>Team is one plan for up to 3 people: the person who buys it (the owner) and up to 2 more. The price is the same however many of the places are used, and only the owner pays.</li>
        <li>The owner adds people by their email address in Settings → Billing → Subscription and team, and can remove them there at any time. We don't email them: the plan works for them as soon as they sign in to a Nebulux AI account with that address.</li>
        <li>Everyone on a team has their own account, chats and usage limits. Nobody on it, the owner included, can see another person's chats or projects.</li>
        <li>People on a team have its plan only while the owner has it. When the owner's plan ends, or the owner removes someone, their account goes back to its own plan. Anyone can leave a team right away, and can be on only one team at a time.</li>
      </ul>

      <h2 id="monitor">Monitor, and plan changes by our team</h2>
      <p>
        <strong>Monitor</strong> is the admin page our team uses to run Nebulux AI and Nebulux Orbit. Only our admins can
        open it. It shows accounts, plans, how much people use the AI, and the websites and games they publish.{" "}
        <strong>It never shows anyone's chats or messages.</strong> Everything it shows is listed in the{" "}
        <Link to="/privacy#team">Privacy Policy</Link>.
      </p>
      <ul>
        <li>Our team can change a plan you didn't buy at any time, such as the Free plan or a plan we gave you.</li>
        <li>Our team can't end your free week of Pro early, and a plan change doesn't end it. It ends early only if you break these terms or abuse the offer.</li>
        <li>A plan you bought can't be changed from Monitor. It changes only when you change or cancel it, or when its payment fails or is refunded.</li>
        <li>Paying for a plan doesn't protect an account that breaks these terms. Any account, paid or free, can be suspended, banned or removed for the reasons in "Suspension and removal" below.</li>
      </ul>

      <h2>Enterprise (paused right now)</h2>
      <ul>
        <li>Enterprise is paused right now, like payments. Nobody can apply for it, buy it or be given it, and we aren't taking applications, until we turn it back on. When we do, we'll update these terms, and the rest of this section applies.</li>
        <li>The Enterprise plan is only for legally registered organizations. You apply with your organization's details, we check them, and we may decline an application.</li>
        <li>Enterprise is priced per seat. We send a quote before anything is charged, and turn the plan on once it's paid.</li>
        <li>Each person on it has their own usage limits. The person who applied manages who is on it and is responsible for how those people use Nebulux AI.</li>
      </ul>

      <h2>AI answers</h2>
      <p>
        Answers, code, sites and games made by the AI can be wrong, incomplete or unsafe. Check anything important
        before relying on it, and don't use the AI for medical, legal, financial or safety decisions. You're
        responsible for how you use what it produces.
      </p>
      <p>
        Nebulux AI doesn't search the web to answer questions. Its answers come from what it learned, which can be out of
        date, so for news, scores, the weather or prices, check a source you trust.
      </p>

      <h2>The Nebulux Browser</h2>
      <ul>
        <li>The Nebulux Browser is a simple web browser beside your chats on a computer, for opening web pages in tabs. Pages are loaded through our servers without their own scripts, and it isn't signed in to any website, so you can't sign in to accounts in it.</li>
        <li>Searching in it uses <strong>Nebulux Search</strong>, our own search. It finds websites, not answers: its results come from Wikipedia and Wikidata and lead to a topic's official website and its Wikipedia article (Wikipedia's text is shared under the CC BY-SA 4.0 license). Only the words you search for are sent to them, never who searched.</li>
        <li><strong>While it's open, the page you're looking at is sent to the AI with your message</strong>, so the AI can help with it. In a normal chat the AI only reads the page: it can't click or type anything there.</li>
        <li>In Nebulux Code (Pro and above), when you ask the AI to do something on a website, it can use the Nebulux Browser for you: open pages, find a website's address with Nebulux Search, click and type. It doesn't use the browser to look up answers to your questions. It asks you first before it sends, buys, posts or deletes anything.</li>
        <li>Never type passwords, bank or card numbers or other private details into it. The AI can make mistakes or be misled by what a page says, so check what it did. You're responsible for what you ask it to do.</li>
      </ul>
      <p>
        <strong>Nebulux in Chrome</strong> (Pro and above) is an extension that lets the AI in your Nebulux Code chats use a
        window of your own browser, including sites you are signed in to. It asks you before it uses each website, and again
        before it sends, buys, posts or deletes something. The AI can make mistakes or be misled by what a page says, so
        watch what it does and press Stop if it goes wrong. You are responsible for what you allow it to do.
      </p>

      <h2 id="connected-apps">Connected apps</h2>
      <ul>
        <li>You can connect other apps, such as Gmail, Google Calendar, Slack or Notion, in Settings → Connectors. It's your choice: you allow each one on that company's own page. Connect only accounts that are yours, or that you're allowed to use.</li>
        <li>Nebulux AI reads a connected app only when you ask about it or open it in Connectors. It sends, posts or adds something there only after you press Send or confirm it, and you're responsible for what you confirm. Nebulux Orbit shares these connections, and it can also check your Gmail and Google Calendar on its own for the alerts it sends you, until you turn that off.</li>
        <li><strong>Only Cloudflare's AI writes answers about your connected apps, never Google Gemini,</strong> and what's in your apps is never used to train AI models. The <Link to="/privacy#connected-apps">Privacy Policy</Link> explains all of this in one place.</li>
        <li>Each app's own terms still apply to how you use it. An app can change, or stop working with Nebulux, without us having a say in it.</li>
        <li>You can disconnect an app at any time in Settings → Connectors. That deletes the permission we kept, in Nebulux AI and Nebulux Orbit alike.</li>
      </ul>

      <h2>Cloud sessions in Nebulux Code</h2>
      <p>
        In a <strong>cloud session</strong>, your request is run on our servers, so it keeps going if you close the tab
        or go offline, and the reply is waiting when you come back. Replies are kept on our servers for about a day and
        then deleted. A <strong>local session</strong> runs while your tab is open. Both kinds of chats are saved with your
        account, like your other chats.
      </p>

      <h2>Sign-in on websites you publish</h2>
      <p>
        Websites you publish can let visitors <strong>sign in with Google</strong>. If you add it, you are responsible for
        how you use your visitors' information: tell them on your site what you use their name and email for, only ask
        people to sign in when your site needs it, and never use it for spam or anything unlawful. With Pro or higher you
        can use your own Google sign-in app; you're then also responsible for following Google's rules for it.
      </p>

      <h2>AI on websites you publish</h2>
      <p>
        A website you publish can have an AI chat for its visitors. One of <strong>your own AI keys</strong> can answer them:
        add it in the website's dashboard, under AI API.
      </p>
      <ul>
        <li>Your account with that AI company stays yours. It charges you for every answer, and that is between you and that company. Set a spending limit there too.</li>
        <li>That company's rules apply to you. Some only let people 18 or older use their API, or don't allow it on websites made for children, so check before you add a key. Only add keys that are yours or that you have permission to use.</li>
        <li>You choose which key answers and how many answers a day it may give, and you can stop it or delete the key at any time. You are responsible for what your website does with the answers.</li>
        <li>Tell your visitors that the chat is an AI and which company it uses, because what they write goes to that company.</li>
        <li>Never put a key in a page's code: anyone could copy it and spend your money. We don't publish a page when we find an AI key in its code.</li>
      </ul>

      <h2>The Nebulux API and API billing (payments are turned off right now)</h2>
      <p>
        On the Nebulux Platform (nebuluxai.com/api) you can make API keys to use Nebulux AI from your own code, and turn on
        AI for visitors on your websites. These are <strong>paid separately from your plan</strong>, from prepaid balances.
        Payments are turned off right now, so no money can be added and nothing is charged yet. Once payments open:
      </p>
      <ul>
        <li><strong>You are charged every time</strong> a request is made with one of your API keys, <strong>including every message you send in the Playground</strong>, and every answer Nebulux AI gives on your websites if you turned on AI for visitors (answers from your own AI key aren't paid from this balance).</li>
        <li>Each AI has its own prepaid balance (Nebulux AI, Galaxy, Space and Nebula), and a request is paid from the balance of the AI it uses. Prices: Nebulux AI $0.10 per request plus $0.10 per credit of reply (one credit per started 10,000 characters, more on high effort); Galaxy 2x, Space 3x, Nebula 5x. The smallest amounts you can add are $2, $3, $4 and $5.</li>
        <li>You need to agree to API billing and add money before you can make a key or use the Playground, and turn on <strong>Settings → Usage → Use API key credits</strong> before your keys work and before Nebulux AI answers on your websites (your own AI keys don't need this).</li>
        <li>Money added to an API balance can't be moved between AIs or turned into usage credits, and requests stop when a balance runs out. We don't refund it just because you changed your mind, unless the law says we have to.</li>
        <li><strong>If we can't deliver an API balance you paid for, we refund the part you didn't get.</strong> For example, if we stop the API or one of its AIs while you still have money in that balance, or you were charged for a request that got no answer.</li>
        <li>You are responsible for everything done with your keys. Keep them secret; if one leaks, delete it. Requests already made stay charged.</li>
        <li>You must be 18 or older, or have a parent or guardian's permission, to add money.</li>
      </ul>

      <h2>What you publish</h2>
      <ul>
        <li>You own what you make with Nebulux AI, such as your websites, games, code and text, as far as the law allows. Some parts can belong to others, such as fonts, stock pictures, icons, open-source code and the apps and services you connect. You don't own those parts: you can use them under their own licenses.</li>
        <li>By publishing a site or game you let us host, show and copy it as needed to run Nebulux AI.</li>
        <li>You're responsible for what you publish. Only publish things you made or have permission to use.</li>
        <li>If someone makes a claim against Nebulux LLC because of something you published or did that breaks these terms or the law, you agree to cover the reasonable costs of that claim, including lawyers' fees.</li>
        <li>Published sites and games are public: anyone with the address can see them. If you unpublish one, only you and our team can still open it, and nothing is deleted, so you can publish it again. Deleting one is different: it can't be undone.</li>
        <li><strong>Remixing:</strong> anyone signed in can remix a public game. They get their own copy, which they can change and publish, and yours stays as it is. A website can be remixed only if you add it to the Gallery and allow it when you're asked. By publishing a game, or allowing remixes of a website, you let other people do this, so don't publish a game you don't want copied.</li>
        <li>If you sell things on your site, you are the seller and are responsible for delivering what you sell, for refunds to your buyers and for following the law. Nebulux AI keeps a platform fee from each sale, as shown when you set up selling.</li>
        <li>Payouts for your sales are sent after a waiting period, so that card disputes can come in first, and a payout can be held while we check a sale that looks like fraud (for example, buying from your own site). A sale that turns out to be fraudulent or is charged back isn't paid out.</li>
      </ul>

      <h2>Games, friends and chat</h2>
      <ul>
        <li>You can play games by yourself or online with other people, add friends and message them, and rate and comment on games and websites. Be kind, and don't share personal details such as your full name, address, school or phone number.</li>
        <li>Messages between friends, comments and game chat are filtered, but a filter can't catch everything. You can report a comment with the Report button next to it. For anything else, tell us at <Contact />.</li>
        <li>Stardust, coins, trophies and other things you earn in our games are only for playing. They aren't real money, and they can't be bought with money or sold.</li>
        <li>Nebula Royale and Nebula Brawl have a player account of their own: a player name and a password you choose, which work in both games. It's separate from your Nebulux AI account, so deleting one doesn't delete the other.</li>
      </ul>

      <h2>Not allowed</h2>
      <p>You may not use Nebulux AI, or publish anything with it, that:</p>
      <ul>
        <li>tricks people into giving passwords, card numbers or other private information (phishing);</li>
        <li>scams people, sells things that don't exist, or pretends to be another person, company or brand;</li>
        <li>spreads malware or harmful downloads, or attacks other systems;</li>
        <li>is illegal, sexual content involving minors, hate, harassment, threats, or graphic violence;</li>
        <li>copies other people's work in a way that breaks their copyright or trademark;</li>
        <li>cheats in online games or spoils them for other people on purpose;</li>
        <li>tries to get around usage limits, bans or other safety measures, or overloads the service.</li>
      </ul>
      <p>The same rules cover your username, your comments, your messages to friends and what you write in game chat.</p>

      <h2>Suspension and removal</h2>
      <p>We can suspend, ban or remove any account, paid or free, that breaks these terms, with or without warning. That means:</p>
      <ul>
        <li>doing or publishing anything listed under "Not allowed" above;</li>
        <li>having more than one account, or making extra accounts to get more free use, free weeks or discounts;</li>
        <li>entering a false birthday;</li>
        <li>cheating, such as fake sign-ups or using a bug on purpose to get something you shouldn't have;</li>
        <li>publishing other people's work again and again without their permission (see "Copyright complaints" below).</li>
      </ul>
      <p>What each one does:</p>
      <ul>
        <li><strong>Suspended:</strong> the account is blocked until a set date. Until then it can't use the AIs, publish, share chats, comment, rate, message friends or get on leaderboards, and its websites, games and shared chats are offline. They come back when the suspension ends.</li>
        <li><strong>Banned:</strong> the same, with no end date.</li>
        <li><strong>Removed:</strong> the account is signed out on every device, its websites and games go offline, and its email address can't be used to sign in or to make a new account again for 12 months, unless we restore it. After 12 months the account and everything in it is deleted.</li>
      </ul>
      <p>
        Nebulux Orbit uses the same account, so an account that's suspended, banned, removed or on hold here can't use
        Orbit either, or connect and use apps. You can still disconnect your apps, and delete your account or your
        Orbit data.
      </p>
      <p>
        Deleting a suspended or banned account doesn't end the block. The same email address can't make a new account until
        the suspension would have ended or, after a ban, for 12 months, unless we lift it.
      </p>
      <p>
        To stop people from making lots of accounts, a new account made on an internet connection that has already made
        several accounts recently is held until we check it. That isn't a punishment: if it happens to you, tell us and
        we'll look at it.
      </p>
      <p>
        Anyone can report a published website or game on our <Link to="/report">Report a page</Link> page, and games also
        have a Report link on them. We can take down a website or game that breaks these terms, and one that was taken
        down can't be published again under the same name.
      </p>
      <p>If you think we made a mistake, tell us at <Contact /> and we'll look at it again.</p>

      <h2>Copyright complaints</h2>
      <p>
        If you think a site or game published with Nebulux AI copies your work without permission, you can flag it on
        our <Link to="/report">Report a page</Link> page or with the Report link on a game (choose "Copyright or
        impersonation"). To have it taken down, send a complaint to Nebulux LLC, Copyright complaints, at <Mail /> (or use{" "}
        <Link to="/contact">our contact form</Link>; you can also call <Phone />).
        {DMCA_AGENT && <> Our agent for these complaints, registered with the US Copyright Office, is {DMCA_AGENT}.</>} It needs to
        include:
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

      <h2>If we can't deliver something you paid for</h2>
      <p>
        If you pay for something (a plan, usage credits, an API balance or anything else) and you don't get it in
        time, or don't get it at all, contact support at <Contact /> and tell us the email on your account and what you
        bought. We'll look into it and work to deliver it. <strong>If we can't deliver something you paid for, we refund
        what you paid for the part you didn't get.</strong> Payments are turned off right now, so nothing can be bought yet.
      </p>

      <h2>No warranty</h2>
      <p>
        Nebulux AI is provided "as is". We work to keep it running, but it may change, have errors or be
        unavailable, and features, plans and prices can change. To the fullest extent the law allows, we are not
        liable for any damages or losses of any kind that come from using (or not being able to use) Nebulux AI.
        If we're found liable anyway, our total liability for all claims is limited to what you paid us in the 12
        months before the claim, or 100 US dollars, whichever is more. Nothing here limits rights you have by law that
        can't be limited.
      </p>

      <h2>Ending</h2>
      <p>
        You can stop using Nebulux AI and delete your account at any time in Settings → Account. We may update these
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
        at <Contact /> so we can try to fix it. If the law where you live gives you rights that an agreement like
        this can't take away, you keep them. If a court finds that part of these terms can't be enforced, the rest of
        the terms still apply.
      </p>

      <h2>Contact</h2>
      <p>Questions about these terms? You can reach us here:</p>
      <Reach />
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
          <li>Your chats are saved with your account, so they show on all your devices. So are the websites and games you publish, your game progress, and the latest website and the latest game you're working on. Your other projects stay only in the browser where you made them.</li>
          <li>What you ask the AI goes to Google Gemini, or Cloudflare's AI when Gemini is busy, to get an answer. Answers about your connected apps are the exception: only Cloudflare's AI writes those. Our team doesn't read your chats or what you send the AI, and Monitor, our admin page, can't show them: for the AI, it shows only how much you use it. If the AI's safety filter refuses a message, we're told who sent it and why, never the words. We only see a chat if you send it to us yourself, by reporting a reply.</li>
          <li>In games, comments and shared chats, other people see the username you pick, never your email address or the name from your Google account.</li>
          <li>You can download a copy of your data or delete your account at any time (see <a href="#rights">Your rights</a>).</li>
          <li>If you connect other apps (like Zoom, Slack or Gmail), Nebulux AI reads them only when you ask. If you also use Nebulux Orbit, it checks your connected Gmail and Google Calendar on its own, so it can alert you, until you turn that off. What's in them is never sent to Google Gemini, never sold and never used to train AI, and you can disconnect them at any time (see <a href="#connected-apps">Connected apps</a>).</li>
          <li>We store your password, but only scrambled (hashed), so no one can read it, not even us. Payments are turned off, so we have no card details at all. Once they open, Stripe keeps your card, not us.</li>
        </ul>
      </div>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address, the username you pick, when you joined and, if you sign in with Google, the name Google gives us. Until you pick a username, other people see "Player", "Anonymous" or no name, never the name from your email address or Google.</li>
        <li><strong>Birthday:</strong> the date you enter once after signing in, used only to check your account can use Nebulux AI and Nebulux Orbit. The date is never shown to anyone, not even our team, and it's never sold or shared. The most our admins can see is whether you're 13 or older (see <a href="#team">What our team can see</a>). It's deleted when your account is deleted. If it's under 13, the account is deleted right away (see "Children" below).</li>
        <li><strong>Forms on sites people make:</strong> if you fill in a form on a site made with Nebulux AI (a booking, an RSVP, a sign-up), what you type is kept for that site's owner to read, up to their latest 200 messages. Password and card-number fields are never sent, and the owner can delete messages at any time.</li>
        <li><strong>What you make:</strong> the websites and games you publish, and the latest website and the latest game you're working on, so you can carry on from another device. Pictures you add to a website or game are part of it, so they're kept with it. Your other projects are kept only in your browser.</li>
        <li><strong>Files you upload:</strong> pictures and ZIP files you add in the Website Designer are checked for anything harmful before they're used: dangerous file types are refused, and the AI (Google Gemini) looks at the rest. If a file is refused as harmful, our team gets an email about it, with the file attached when that is safe, so we can look at it.</li>
        <li><strong>Your chats:</strong> you need an account to talk to the AI. Your chats (the messages you send and the AI's answers) are saved with your account so they appear on every device you sign in on. They're private to your account. Monitor, our admin page, never shows anyone's chats or messages, and we don't read them unless the law requires it. A reply you choose to report is the exception: you send that one to us yourself (see "Messages" below). Pictures you attach to a chat go to the AI for that one answer and aren't kept, not by us and not in your browser: only the file's name stays in the chat. Deleting a chat deletes it from your account too.</li>
        <li><strong>Prompts:</strong> what you send the AI, including any images you attach in the chat, passes through our servers to Google Gemini, or Cloudflare's AI when Gemini is busy, to get an answer. We count how many messages you send, which AI answered and the usage it took. We don't keep the words: apart from the chats saved with your account (above), we don't keep what you send, or any images you attach to it. Since December 21, 2026, we no longer keep the start of your latest questions. Copies kept before then were deleted on December 23, 2026.</li>
        <li><strong>Free week of Pro:</strong> enjoy a free week of Pro membership until we get our plans set up. It needs no credit card, so we collect no payment details for it. So each person gets the free week once, we keep a scrambled fingerprint of your email address (not the address itself) while your account is open and for 12 months after it's deleted. Then we delete it.</li>
        <li><strong>Connected apps:</strong> the permission an app gives us when you connect it, encrypted, and the name of the account you connected. Everything else about them, such as when they're read and which AI sees what's in them, is in one place: <a href="#connected-apps">Connected apps</a>, below.</li>
        <li><strong>WhatsApp:</strong> if you link your WhatsApp by sending a code to Nebulux's WhatsApp number, we keep your number (encrypted) and your last six messages to Nebulux AI there with its answers, so it can follow the conversation. What you send there goes to Google Gemini, or Cloudflare's AI when Gemini is busy, to write the answers, like any chat. Nebulux only messages your own number, only after you write to it or ask it to in a chat, and it can't see your other WhatsApp chats. Send STOP there, or press Disconnect in Connectors, to unlink: that deletes your number and those messages. Meta, which runs WhatsApp, handles the messages under WhatsApp's own privacy policy.</li>
        <li><strong>Usage:</strong> how much of your usage limits you've used, how many messages you send to each AI and when (never the words), your plan, and any promo code you use.</li>
        <li><strong>Payments:</strong> payments are turned off right now, so we collect no payment details. Once they open, we'll keep what you bought, when, and whether it renewed. You'll enter your card on the checkout page of Stripe, our payment company, and Stripe will save it, not us. That page will also ask for your name and full billing address, which Stripe keeps to process your payment. If your plan renews every month or every year, Stripe charges the saved card and only tells us that it was paid. We'll never see or store your card number, and we won't keep your billing address.</li>
        <li><strong>Sign-in:</strong> your email address, and your password stored scrambled (hashed with a random salt) so it can't be read back, not even by us. We also keep which devices are signed in (as a scrambled token that expires after 60 days), and short-lived codes we email you to confirm your address or reset your password (they expire within an hour). To warn you if someone else signs in, we remember which kinds of devices you use (the browser, system and country, scrambled) and email you when a new one signs in. For two-step verification we keep the secret key for your authenticator app and the devices you chose to remember.</li>
        <li><strong>Messages:</strong> what you send through the contact form or to support@nebuluxai.com, with your email address so we can reply. Emails to support are read by the AI (Google Gemini, or Cloudflare's AI when Gemini is busy) so it can write a first reply, and a person on our team gets a copy too. If you report an AI reply, that reply and the question you asked just before it are sent to us too.</li>
        <li><strong>Email choices:</strong> if you stop announcement emails with the link in one, we keep your email address on a do-not-send list, so they don't start again, even if you make a new account. Emails about your account, like sign-in codes, still come.</li>
        <li><strong>Voice:</strong> if you use the microphone button, your browser turns what you say into text (Chrome and Edge do this on Google's or Microsoft's servers). We only receive the text you then send.</li>
        <li><strong>Enterprise applications:</strong> Enterprise is paused right now, so we aren't taking applications and collect nothing for it. When it opens again, an application includes your organization's legal name, type, where it's registered, registration number or EIN, website, and your name, role, work email and phone. Only the Nebulux AI team sees them, to check the organization is real and send a quote. Deleting your account deletes your application too.</li>
        <li><strong>Admin actions:</strong> when the Nebulux AI team changes an account's plan, usage limits, access or a promo code, deletes an under-13 account, or takes a page down, we record what changed, on which account, which team member did it and roughly where they were (city and country), to catch mistakes and misuse.</li>
        <li><strong>Sign-in safety:</strong> to stop people guessing passwords or sign-up codes, we briefly count sign-in tries for each email address and network. The counts are kept for at most an hour and aren't used for anything else. To stop people from making lots of accounts, we also remember for 30 days which new accounts were made from the same internet address.</li>
        <li><strong>Robot check:</strong> when you sign up or ask for a password reset, Cloudflare Turnstile checks that you're a person and not a bot. To do that, Cloudflare looks at your browser and connection (for example your IP address); it isn't used for ads and doesn't track you across websites.</li>
        <li><strong>AI on websites people make:</strong> if a website made with Nebulux AI has an AI chat and you use it, your messages pass through our servers to the AI its owner picked: Nebulux AI (Google Gemini, or Cloudflare's AI when Gemini is busy), or an AI company the owner has their own account with, like OpenAI or Anthropic. The website should tell you which one it uses, and that company's own privacy policy covers what it does with your messages. We send it what you wrote and the owner's instructions, not your name, email or internet address. We don't keep what you wrote. The website's owner pays for each answer, so we record the cost or the number of answers, and the time (not the text), and we briefly count messages from each network so one visitor can't use it up.</li>
        <li><strong>Settings of your websites:</strong> what you save in a website's dashboard, like its variables and its AI's instructions. Secrets you save there, like a key under Variables, your own Google sign-in app's secret or an AI key under AI API, are kept encrypted, and we never show them again. With an AI key we also keep the name you gave it, its AI company, model and last four characters, your daily limit, when you added and last used it, how many answers it gave that day and the last problem it had. We send an AI key only to the company it's from, to check it and to answer your website's visitors. Deleting a key, its website or your account deletes it here.</li>
        <li><strong>Waitlist:</strong> if you leave your email on our "down for maintenance" page, we keep it only to tell you when Nebulux AI opens. Ask us at <Contact /> and we'll remove it.</li>
        <li><strong>Shared chats:</strong> when you press Share on a chat, we keep a copy of it (what's in it at that moment) and the first word of your username, so the people you send the link to can read it. They need a Nebulux AI account to open it. We don't record who opens it. You can stop sharing at any time, in Settings → Privacy or on the shared chat's own page: that deletes the copy.</li>
        <li><strong>Error reports:</strong> if something crashes in your browser, we get the error message, the page's address, your browser type and your account ID, never what you typed.</li>
        <li><strong>API and Playground:</strong> requests made with an API key or in the Playground pass through our servers to Google Gemini, or Cloudflare's AI when Gemini is busy, to get an answer. We keep which key was used, when, which AI and what it cost, not the text of the request or the answer.</li>
        <li><strong>Reports:</strong> when you report a site we keep your reason and note, plus a scrambled (hashed) form of your IP address so the same person can't report one page many times.</li>
        <li><strong>Game progress:</strong> if you're signed in, what a game saves (levels, scores, unlocks) is kept with your account so you can carry on later, until you delete it on the game's page or delete your account. Some games have leaderboards: when you play one signed in, your best score is shown on it with your username (never your email address) for everyone to see.</li>
        <li><strong>Friends and messages:</strong> in Nebulux Games you can add a friend with their friend code (the last 8 characters of their account ID) or their exact username, and they have to accept. Friends see each other's username, avatar, whether they're playing and which game. Messages between friends are filtered (links, phone numbers and other personal details aren't sent) and kept with both accounts until one of you deletes their account. Monitor, our admin page, never shows them.</li>
        <li><strong>Who's playing:</strong> while you're signed in and in a game, we keep which game it is and when you were last there. Only the latest is kept, not a history. Other people see how many are playing, and the list in a game shows the usernames of up to 30 people playing it right now, even to visitors without an account.</li>
        <li><strong>Avatar and Stardust:</strong> how your avatar looks, the Stardust you earn by playing (it's never bought with money) and what you got with it.</li>
        <li><strong>Ratings and comments:</strong> your star ratings (people only see the average and how many there are) and your comments on games and websites, which anyone can read with the first word of your username. You can delete your own. A comment reported by three people is hidden until our team has looked at it, and our team can see reported comments and who wrote them.</li>
        <li><strong>Playing online:</strong> in a game with other people, our game servers pass your player name, your moves and what you type in the game's chat on to the other players. Chat is filtered and we don't keep it. Storm Strike keeps lists of its 10 best players (username, score and character). A name can stay there until ten others do better, even after the account is deleted: write to us and we'll take it off sooner.</li>
        <li><strong>Nebula Royale and Nebula Brawl accounts:</strong> these two games share a player account of their own, with no email address. We keep your player name, your password, recovery code and signed-in devices only in scrambled form, and your progress, and the best players are listed by player name. To stop password guessing, the game server counts tries for each network for a short time and doesn't save the address. You can delete the account, and everything in it, in Nebula Royale's own settings ("Delete my save").</li>
        <li><strong>Usage analytics:</strong> Cloudflare Web Analytics counts page visits (which pages are opened, how long they take to load, and which website sent you here) to help us see what's working. It uses no cookies, doesn't track you across other websites, and isn't used for ads. We also keep simple counts of our own: how many times each page was opened each day, how many visits there were, and how many people took steps like opening the sign-up page. They're only numbers, with no cookies, addresses or accounts, and you aren't counted at all if your browser asks not to be tracked.</li>
        <li><strong>About you:</strong> what you write in Settings → Memory (up to 500 characters) is kept only in your browser. It's sent to the AI with each message, so the answers fit you.</li>
        <li><strong>Technical data:</strong> like any website, our hosting provider handles IP addresses and basic request logs to deliver pages and block attacks. Some of our pages load a font from Google Fonts, so your browser connects to Google, which sees your IP address.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and the features you use, and to count and apply usage limits.</li>
        <li>To keep Nebulux AI safe: stopping abuse, reviewing reported content and preventing fraud.</li>
        <li>To handle payments and pay site owners for their sales.</li>
        <li>To check Enterprise applications, once Enterprise opens again (it's paused right now).</li>
      </ul>
      <p>We use it because we need it to give you what you asked for (our agreement with you), because you said yes (for example when you connect an app or join the waitlist), because it keeps Nebulux AI safe and working for everyone, or because the law requires it. When it's because you said yes, you can take that back at any time.</p>
      <p>We never sell your personal information, including your birthday, your password and other sign-in details (credentials), your connected apps' data, your chats or what you make. We don't rent or trade it either, and we don't show you ads.</p>

      <h2 id="connected-apps">Connected apps</h2>
      <p>
        This is everything about the apps you connect in Settings → Connectors, such as Zoom, Slack, Notion, Gmail or Google
        Calendar. You connect one only if you want to, by signing in on that company's own page and allowing it. Nebulux AI and
        Nebulux Orbit share these connections, so you only connect once.
      </p>
      <ul>
        <li><strong>What we keep:</strong> the permission the app gives us, encrypted, and the name of the account you connected (usually its email address or username). We don't keep a copy of what's in the app. An answer about it is kept only in the chat where you asked, until you delete that chat, and Orbit's alerts keep only what's described below.</li>
        <li><strong>When it's read:</strong> Nebulux AI reads an app only when you ask about it in a chat or open it in Connectors. For most apps that's what its page in Connectors shows under "What Nebulux sees" (for Zoom: your upcoming meetings' topic, start time and length). When you ask Notion or Dropbox about a topic, we search for it there: for Dropbox, the names of the matching files; for Notion, the matching pages and the text of the two best ones.</li>
        <li><strong>Orbit's own checks of Gmail and Google Calendar:</strong> if you use Nebulux Orbit and connected Gmail or Google Calendar, Orbit checks them on its own, up to every 20 minutes, without being asked, so it can alert you to an important unread email or an event about to start. It reads only the sender and subject of those emails, and your upcoming events, and no AI is used for it. An email alert keeps the email's sender and subject for 30 days, and an event alert keeps the event's title for 30 days; then they're deleted. The alert is shown in your Orbit chat, and only Cloudflare's AI can get its words, when you ask Orbit about it there. This is on until you turn off "Orbit can message me first" in Orbit's Settings or disconnect the app. If you don't use Orbit, it never happens.</li>
        <li><strong>Which AI sees it:</strong> only Cloudflare's AI (Workers AI), never Google Gemini. What's read is sent to it with your question, to write the answer. Your next three messages in that chat may be about it, so only Cloudflare's AI answers those too. After that, the answers that used your apps are left out of what's sent with your messages, so no other AI gets them. Cloudflare doesn't use any of it to train AI, and keeps it only for as long as it takes to answer. When Cloudflare's AI is busy, you're told so, and no other AI is asked instead.</li>
        <li><strong>What it's never used for:</strong> we never sell it, never use it for ads and never use it to train AI models. Monitor, our admin page, never shows it, and we don't read it unless the law requires it.</li>
        <li><strong>What you copy yourself:</strong> if you paste something from an app into a message, a website or a game, or ask Orbit to remember something from one, it's treated like anything else you type: it goes to Google Gemini, or Cloudflare's AI when Gemini is busy.</li>
        <li><strong>Doing something in an app:</strong> nothing is sent, posted or added to an app unless you press Send or confirm it first.</li>
        <li><strong>Disconnecting:</strong> open Settings → Connectors, pick the app and press Disconnect. We delete the permission we kept for it, in Nebulux AI and Nebulux Orbit, because they share it. When it was your last Google app, we also tell Google to end the permission. You can also remove Nebulux's access from that app's own settings (for Zoom: App Marketplace → Manage → Added Apps → Remove).</li>
      </ul>

      <h2 id="team">What our team can see</h2>
      <p>
        Our team runs Nebulux AI and Nebulux Orbit from an admin page called <strong>Monitor</strong>. Only our admins can open
        it.
      </p>
      <ul>
        <li><strong>Monitor never shows anyone's messages.</strong> Not your chats, not the messages you send the AI or its answers, in Nebulux AI or in Nebulux Orbit, and not your messages with friends. People's messages stay private, even from us: we don't read them unless the law requires it.</li>
        <li><strong>Your account:</strong> your email, name, plan and where it came from, when you joined, whether you accepted the Terms, and whether the account is suspended, banned or removed.</li>
        <li><strong>How much you use it:</strong> how many messages you send to which AI, when, and for how long, never the words.</li>
        <li><strong>Websites and games:</strong> the ones you publish, who made them and any safety warning about them. They're public, and we need to be able to remove what breaks the rules. Monitor doesn't show drafts you haven't published.</li>
        <li><strong>What people send us:</strong> messages from the contact form, AI replies someone reported (with the question they answered), reports about pages, reported comments and who wrote them, error reports, the waitlist and any Enterprise applications.</li>
        <li><strong>Totals and records:</strong> how many people visit, who is playing on our game servers right now, sales once payments open, orders on Nebulux Sites, and what our admins changed.</li>
        <li><strong>For Nebulux Orbit:</strong> your name, when you last signed in, your plan, how many credits you've used, whether you accepted Orbit's Terms, whether you're 13 or older (never your birthday), which apps you connected (not what's in them), how much data you have saved and when, and the bug reports and ideas you sent us.</li>
        <li>If the AI's safety filter refuses a message, we get an email saying who sent it and the reason the filter gave (for example, safety), so we can stop abuse. It never includes the message itself.</li>
        <li>Our team can change a plan you didn't buy, like the Free plan or a plan we gave you. It can't end your free week of Pro early unless you break the Terms or abuse the offer, and a plan you paid for can't be changed from Monitor.</li>
      </ul>

      <h2 id="helpers">Who helps us run it</h2>
      <p>These are all the companies that handle information for us, and what each one does. Each one has its own privacy policy too. Nebulux LLC is in the United States, and these companies can handle information there and in other countries where they work.</p>
      <ul>
        <li><strong>Stripe</strong> — will take the payments and keep your card once payments open. They're turned off right now, so Stripe gets nothing from us yet. We never see or store your card number.</li>
        <li><strong>Resend</strong> — sends our emails (sign-up codes, a welcome email, password resets, two-step codes, low API balance alerts, support replies), and now and then an announcement about Nebulux AI, which you can stop with the link at the bottom of each one.</li>
        <li><strong>GitHub</strong> — only if you connect your GitHub account. In Nebulux Code, your GitHub token stays in your browser and is only sent to GitHub; the files you add to a chat are sent to the AI with your question. If you connect GitHub in Connectors, it works like the other <a href="#connected-apps">connected apps</a>: we keep the permission, encrypted, and only read your repositories, issues and pull requests. GitHub's permission page also lists making changes, because GitHub has no read-only permission for private repositories.</li>
        <li><strong>The apps you connect</strong> — only the ones you connect in Settings → Connectors. We use the permission you gave to read what you ask about, to send something you confirmed and, if you use Nebulux Orbit, to check your Gmail and Google Calendar for the alerts described above, and nothing else. Each app's own privacy policy covers what it does with your data.</li>
        <li><strong>Meta (WhatsApp)</strong> — only if you link your WhatsApp: it carries the messages between you and Nebulux's WhatsApp number (see "WhatsApp" above).</li>
        <li><strong>Wikipedia, Wikidata and the websites you open</strong> — when you search in the Nebulux Browser, or the AI looks for a website's address for you in Nebulux Code or Nebulux in Chrome, Nebulux Search sends only the words searched for to Wikipedia and Wikidata (run by the Wikimedia Foundation), never your name, email or address. The pages you open are fetched by our server, without your cookies or sign-ins. While the browser is open, the page on screen is sent to the AI with your message.</li>
        <li><strong>Nebulux in Chrome</strong> — only if you add it and allow a website: the text, buttons and sometimes a picture of the page in the AI's own window go to the AI with your question, so it can do what you asked. It doesn't read your other tabs or your history, and the list of websites you allowed stays in your browser.</li>
        <li><strong>Cloudflare</strong> — hosting, our database and our game servers: accounts, sign-in, chats, published pages, usage, drafts, friends and their messages, and game progress. Cloudflare Turnstile runs the robot check on sign-up and password reset. Cloud sessions in Nebulux Code run there and their replies are deleted after about a day. When Google Gemini is busy or not working, Cloudflare's own AI (Workers AI) writes the answer instead, so your prompt and chat context go to Cloudflare then. It also writes every answer about your <a href="#connected-apps">connected apps</a>. Cloudflare doesn't use what it's sent to train AI.</li>
        <li><strong>The AI company a website's owner picks</strong> — only on websites that answer with their owner's own AI key: what a visitor writes in the website's AI chat, and the owner's instructions, go to that company (for example OpenAI, Anthropic, Google or Mistral) to get the answer. See "AI on websites people make" above.</li>
        <li><strong>API keys and API billing</strong> — we keep your API keys only in scrambled form (we can't read them back), plus each key's name and when and how often it's used, your API balances, and a history of what was added and what each request cost.</li>
        <li><strong>Google sign-in on published websites</strong> — when you sign in to a website someone made with Nebulux AI, Google gives us your name, email address and profile picture. We keep them so <strong>that website's owner can see who signed in</strong> (and how often), and we sign you in to that site. It's deleted when the owner removes you from their list, when the website or its owner's account is deleted, when you delete your Nebulux AI account with that email address, or when you ask us at <Mail />. If the owner uses their own Google sign-in app, Google's screen shows their app instead of ours.</li>
        <li>
          <strong>Google (Gemini API)</strong> — Google Gemini writes the AI answers, so your prompts and chat context are
          sent to Google. On the plan we use, Google may keep them and use them to improve its products, and people at
          Google may review them. It also writes the first reply to support emails. When Gemini is busy, Cloudflare's AI
          answers instead (see Cloudflare above). What's in your <a href="#connected-apps">connected apps</a> is never sent
          to Gemini. Checking files you upload and published pages for safety is only done by Gemini.{" "}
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
        <li><strong>How we use it:</strong> to create your account and sign you in, and show your name to you in the app until you pick a username. We don't keep your picture for your Nebulux AI account. When you sign in to a website made with Nebulux AI, we use your name, email address and picture to sign you in to that website and show its owner who signed in. For a Google app you connected, only to show you what's in it, to answer your questions about it when you ask and, if you use Nebulux Orbit, to check your Gmail and Google Calendar for the alerts it sends you on its own (see <a href="#connected-apps">Connected apps</a>). An email is sent or an event added only after you confirm it.</li>
        <li><strong>Who we share it with:</strong> for website sign-ins, only that website's owner. What a connected Google app shows is sent with your question only to Cloudflare's AI, to write the answer, and never to Google Gemini or any other AI. Otherwise nobody, apart from Cloudflare, which stores our database for us. We never sell it, use it for ads, or use it to train AI models, and Cloudflare doesn't use it to train AI either.</li>
        <li><strong>How it's kept safe:</strong> it's stored in our database on Cloudflare and only sent over secure (https) connections. Only the Nebulux AI team can look at accounts, and only to run the service, keep it safe or follow the law.</li>
        <li><strong>Keeping and deleting:</strong> we keep it while your account is open. Deleting your account deletes it. Disconnecting a Google app in Connectors deletes the permission we kept for it. When you delete your account or disconnect your last Google app, we also tell Google to end that permission. For a website sign-in, it's kept until the website's owner removes you, the website or its owner's account is deleted, you delete your Nebulux AI account with that email address, or you ask us to delete it at <Contact />. You can also remove Nebulux AI's access at any time at <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>.</li>
      </ul>
      <p>
        Nebulux AI's use and transfer of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.
      </p>

      <h2>What's public</h2>
      <p>
        Sites and games you publish are public until you unpublish or delete them, and so are anything you add to the gallery, your comments, your username and best score
        on a game's leaderboard, and your player name in lists of who's playing and in online games. A chat you share can be read by
        anyone signed in who has its link, until you stop sharing it. Your other chats and your unpublished drafts are not
        shared with other users.
      </p>

      <h2>Stored on your device</h2>
      <p>
        We use your browser's storage for sign-in, settings such as your theme, what you wrote in Settings → Memory, a copy of your
        chats (so they open fast and work offline), and all your website and game projects with the pictures you added to them.
        Our servers keep only the latest website and the latest game of those, and the ones you publish. Pictures you attach to a
        chat aren't kept here either. When you sign out, your chats are put aside on that device and come back when you sign in
        there again; Settings → Security can remove them completely. We don't use advertising or tracking cookies.
      </p>

      <h2 id="keeping">Keeping and deleting</h2>
      <p>
        We keep your data while your account is open. You can download a copy of it at any time (Settings → Security →
        Download my data). You can delete your account at any time (Settings → Account → Delete account);
        that also deletes your published sites and games and what was kept for them (form messages, who signed in with
        Google, their settings, secrets and AI keys, ratings and comments), your Google sign-ins on other people's websites made with Nebulux AI, your drafts,
        your game progress and leaderboard places, the chats saved with your account and the ones you shared, your friends
        and your messages with them, your avatar and Stardust, your ratings and comments, your usage records, your birthday,
        your two-step setup, your place on a team, the messages you sent us with the contact form, your Nebulux Orbit data, your connected apps, any Enterprise
        application you sent, and the chats and projects saved in that browser. Deleting just one site or game deletes what
        was kept for it in the same way.
      </p>
      <p>After you delete your account, we keep only:</p>
      <ul>
        <li>records we need for payments, fraud prevention or the law, and a copy of any page we took down for breaking the rules;</li>
        <li>emails you sent to our support address, until you ask us to delete them;</li>
        <li>your email address on our do-not-send list, if you stopped announcement emails;</li>
        <li>a scrambled code made from your email address (not the address itself), so the free week of Pro is used once, for 12 months. When an account is deleted for being under 13, there's a second one so it can't sign up again, also for 12 months. When a suspended or banned account is deleted, there's one that keeps the same email address from signing up again until the suspension would have ended or, after a ban, for 12 months.</li>
      </ul>
      <p>
        A Nebula Royale or Nebula Brawl player account isn't part of your Nebulux AI account, so it stays until you delete it in
        Nebula Royale's own settings.
      </p>
      <p>
        If we remove an account for breaking the Terms, or because someone chose "I don't agree", we keep the account, and its
        email address on a blocked list, for 12 months, so it can't be used to sign in or make a new account, unless we
        restore it. After 12 months we delete the account, everything in it and its place on the blocked list. Our database
        host keeps short-term recovery copies of the database, which clear by themselves within 30 days.
      </p>
      <p>Some things are kept for a set time, even while your account is open:</p>
      <ul>
        <li><strong>Signing in:</strong> a device stays signed in for 60 days, and a device you chose to remember for two-step verification for 90 days. A sign-up code works for 15 minutes, a two-step code for 10 minutes and a password reset link for an hour. Counts of sign-in tries last at most an hour, and which new accounts came from the same internet address 30 days.</li>
        <li><strong>Cloud sessions in Nebulux Code:</strong> about a day.</li>
        <li><strong>WhatsApp:</strong> your last six messages to Nebulux AI there and its answers, until you unlink it.</li>
        <li><strong>Orbit's alerts:</strong> 30 days.</li>
        <li><strong>Forms on websites people make:</strong> the latest 200 messages for each website, until its owner deletes them.</li>
        <li><strong>What you send us:</strong> the latest 200 messages from our contact form and the latest 300 error reports. Older ones make room for new ones.</li>
        <li><strong>What our admins changed:</strong> the latest 300 changes.</li>
        <li><strong>No set end:</strong> emails to our support address and copies of pages we took down. We delete an email when you ask, and a copy of a page when we no longer need it to handle a complaint about it or to follow the law.</li>
      </ul>
      <p>
        You can remove a connected app without deleting your account: see "Disconnecting" under{" "}
        <a href="#connected-apps">Connected apps</a>.
      </p>

      <h2 id="rights">Your rights</h2>
      <p>Wherever you live, you can do or ask for any of these, for free:</p>
      <ul>
        <li><strong>See it and get a copy:</strong> Settings → Security → Download my data, or ask us.</li>
        <li><strong>Correct it:</strong> change your username in Settings → Account. If anything else we have about you is wrong, ask us.</li>
        <li><strong>Delete it:</strong> delete a chat, a website, a game or a comment yourself, or your whole account in Settings → Account. You can also ask us to delete one thing.</li>
        <li><strong>Take back a yes:</strong> disconnect an app, unlink WhatsApp, stop sharing a chat, or stop announcement emails with the link in them.</li>
        <li><strong>Say no:</strong> ask us to stop using your information for something, or to use less of it.</li>
      </ul>
      <p>
        To ask, email <Mail /> or use <Link to="/contact">our contact form</Link>. We answer within 30 days. We may
        first ask you to show that the account is yours, for example by writing from its email address, and someone you choose
        can ask for you. We never treat you worse for asking. If we say no, we tell you why, and you can write back to have it
        looked at again. You can also complain to the privacy office where you live (in Texas, the Attorney General).
      </p>
      <p>We don't sell your personal information or share it for ads, so there's no sale for you to opt out of.</p>

      <h2>Security</h2>
      <p>
        We protect your information with secure (https) connections, scrambled (hashed) passwords and limited team
        access, but no service can be 100% secure. If you pay for something and it arrives late or not at all, see the{" "}
        <Link to="/terms">Terms of Service</Link>: contact support at <Contact />. If we can't deliver something you paid
        for, we refund what you paid for the part you didn't get.
      </p>

      <h2>Children</h2>
      <p>Nebulux AI and Nebulux Orbit are for people 13 and older. We don't knowingly collect information from children under 13.</p>
      <ul>
        <li>If the birthday entered for an account is under 13, we block the account and delete it and its information right away: its chats, what it made, its birthday and everything else listed in "Keeping and deleting".</li>
        <li>So the same email address can't sign up again with a different birthday, we keep a scrambled code made from it (not the address itself, and not the birthday) for up to 12 months. Then it's deleted.</li>
        <li>Entering a false birthday breaks our <Link to="/terms">Terms of Service</Link>, and the account will be removed.</li>
        <li>If you're a parent or guardian and think your child under 13 gave us information, email <Mail /> and we'll delete the account and its information.</li>
      </ul>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy, we update the date above and ask you to accept the new version in the app. For questions or
        requests about your data, you can reach us here:
      </p>
      <Reach />
    </LegalPage>
  );
}
