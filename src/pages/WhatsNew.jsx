import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, ShieldCheck, Zap, BookOpen, Globe, Gift, Gamepad2 } from "lucide-react";
import PublicLayout, { START_FREE } from "@/components/PublicLayout";

// What changed lately, newest first, in plain words. Add to the top when something people
// would notice goes live; keep safety changes in Trust & safety's list too.
const UPDATES = [
  {
    date: "December 2026",
    items: [
      { icon: Gift, text: "Enjoy a free week of Pro membership until we get our plans set up. Every new account gets one, with no credit card needed, and goes back to the Free plan when the week ends." },
      { icon: Globe, text: "Your own AI on your website: if a website you made has an AI chat, its dashboard now has an AI API section. Add a key from OpenAI, Anthropic, Google or another AI company, give it a name, pick the model, and it answers your visitors. The key is encrypted and never in your website's code." },
      { icon: ShieldCheck, text: "Unpublish now takes a website or game offline for everyone but you, even for people who have its link." },
      { icon: ShieldCheck, text: "Your connected apps are more private: only Cloudflare's AI ever sees what's in them, never Google Gemini, and nothing in them is used to train AI." },
      { icon: Zap, text: "Quick questions get quicker answers from every AI, and Study mode now works with all of them." },
      { icon: ShieldCheck, text: "Sharing a chat asks you first and says who can open the link. Nothing is shared until you say so." },
      { icon: Gamepad2, text: "Come back from a game and your Arcade search is still there. Storm Strike also shows its world as soon as it starts, on slower phones and computers too." },
      { icon: Zap, text: "Small changes stay small: ask the website or game designer to change one thing, and it changes just that, shows you what it changed and leaves the rest alone." },
      { icon: ShieldCheck, text: "Settings has a Security page: change your password, turn on two-step sign-in, sign out on every device, and download everything we keep about your account. The search box in Settings finds all of it." },
      { icon: ShieldCheck, text: "Stop sharing a chat whenever you like, in Settings, Privacy. In games, comments and shared chats, people only see the username you pick, never the name from your email or Google account." },
      { icon: Gamepad2, text: "New names in the Arcade: Bedwars is now Bed Defenders and Block Dash Race is now Block Sprint Show. Fruit Seas has new names for its islands, bosses, fruits and fighting styles, and your save keeps everything you had. Villain Battlegrounds has two new fighters, the Champion and the Rune Mage." },
      { icon: ShieldCheck, text: "Payments are turned off for now: Pro, Team, usage credits and API funds can't be bought, and nothing can be charged, until they're set up." },
      { icon: Globe, text: "The AI can use the browser for you in Nebulux Code (Pro and above, on computers): ask for something on a website and it opens pages, clicks and types, in the Nebulux Browser or in your own browser with Nebulux in Chrome. It asks before it uses a website in Chrome and before it sends, buys, posts or deletes anything, and it never types passwords or card numbers." },
      { icon: Globe, text: "Forms and search boxes on websites now work inside the Nebulux Browser, on every plan, and so do forms in the pages and apps the AI makes for you." },
    ],
  },
  {
    date: "November 2026",
    items: [
      { icon: Gamepad2, text: "Nebula Royale and Nebula Brawl have new sign-in and player agreement screens, and you sign in the same way everywhere: a player name and a password, with a recovery code and a Change password option (on claude.ai too, where the account is kept in your browser). Every button in both games was checked and works, and the daily rewards can no longer get stuck over the lobby. Continue with Google now works from www.nebuluxai.com too." },
      { icon: Gamepad2, text: "Watch after you are out: in Nebula Royale, Spectate follows whoever got you and then whoever gets them, with Next player and Results buttons, and in Nebula Brawl Storm Standoff the camera follows a crewmate still in. Online play holds up better too: a dropped connection comes back in about a second as the same player in every game, and if a Nebula Brawl host leaves, the match goes on. Nebula Royale also has a crosshair color setting." },
      { icon: Gamepad2, text: "Find a match faster: Arcade games with real players in them right now are listed first, and the mode lists in Nebula Royale and Nebula Brawl show how many people are playing each mode. In Nebula Royale Duos and Squads, real players who come alone now team up with each other instead of with computer players. Every Arcade game says on its title screen how many real players are in it, and in Block Kart Racers, Taxi Rush City and Treasure Dive you now bump into other real players too." },
      { icon: Gamepad2, text: "See who's playing: every game in the Arcade shows how many people are in it right now, on its card and on its page. In the Arcade games other real players are solid now, so you bump into each other, and in Nebula Brawl real players' names are green." },
      { icon: Gamepad2, text: "No game ever pauses now: switch tabs and the match keeps going, like a real online game. Every Arcade game has quick chat with the real players in it (press T or tap the players pill), and Nebula Royale's online matches now have supply pods, Comet Caches, The Warden and hoverboards too." },
      { icon: Gamepad2, text: "Nebula Royale and Nebula Brawl need an account: sign up with a name and password on Nebulux AI (on claude.ai you play with your claude.ai account), so nobody can get into anyone else's. Nebula Brawl also fits every screen now, from small phones to big monitors." },
      { icon: Gamepad2, text: "Real players in every Arcade game. Nebula Brawl matches take up to six real players in every mode (three in co-op Titan Raid), Nebula Royale has real players in every mode including Team Rumble, Weapon Race and Zone Wars, and in every other game you see the people playing it at the same time. If people are mid-match when you look for one, you wait and join their next match instead of being sent somewhere else." },
      { icon: Gamepad2, text: "A fresh start: every Nebula Royale and Nebula Brawl account and save was reset, so everyone starts from zero." },
      { icon: Gamepad2, text: "Nebula Brawl now has a player agreement and accounts: log in or sign up with the same name and password as Nebula Royale, and play 1v1 Duel and KO Arena against real players. New: Training Ground to practice on dummies, quick chat pins, skins and three new fighters." },
      { icon: Gamepad2, text: "Nebula Royale: Weapon Race (every elimination gives you the next gun), Golden Loot, the Frost Blaster and the Rift Orb. If others are mid-match when you look for one, you wait and play the next match with them. Matches in both games keep going if you switch tabs, just like a real online game." },
      { icon: Gamepad2, text: "Two new games in the Arcade: Nebula Royale, a 100-player battle royale with building, Tusker rides, Comet Caches and a weekly battle pass, and Nebula Brawl, fast 3v3 fights in eight modes with gadgets, Hyper Surge and 110 fighters to unlock." },
      { icon: Gamepad2, text: "Rate games and leave comments: give any game 1 to 5 stars, and comment on games and on sites in the Gallery. Every comment is filtered to keep it friendly, and has a Report button." },
      { icon: Gamepad2, text: "Try before you sign up: play a game right on the home page, and browse a bigger Gallery with the best games, sites and Nebulux Orbit uses. Any game or Gallery site can be remixed into your own." },
      { icon: Zap, text: "See what you have left before you send: the usage meter always shows what remains, with an estimate of what a message will use." },
      { icon: Zap, text: "API keys: one key can use every AI, and you can make up to 10 more that each use a single AI." },
      { icon: Zap, text: "A Report a bug / Request a feature button on every page, and an email whenever your password changes." },
      { icon: Gift, text: "Plan prices are set: Pro will be $15 a month and Team $20 a month, or 20% less when you pay for a year. They can't be bought yet." },
      { icon: Zap, text: "New usage limits: every AI now shares one pool instead of separate credits for each. Free gives you 100,000 tokens every 5 hours and 1,000,000 a week (the week resets every Thursday at 8:00 AM Central time), and upgrading resets both straight away. Only your message, the reply and the AI's thinking count (not your earlier chat), and thinking counts lightly, so a reply on Medium uses far less than before. Stronger AIs use more: Galaxy 1.5 times as much, Space twice and Nebula three times. See how much you've used, and when it resets, in Settings, Usage." },
      { icon: Zap, text: "Send a message while the AI is still writing and it goes out right away: the AI stops, reads it and does what it says." },
    ],
  },
  {
    date: "October 2026",
    items: [
      { icon: Gamepad2, text: "Five new 3D games on Nebulux Games, all playable on phones and computers: Fruit Seas (sail between islands, find fruits with powers, quests and bosses), Sky Obby (50 hard stages and a glass bridge), Bed Brawl (protect your bed, build bridges, break the others'), Brawl Blitz (3 vs 3 gem battle with five fighters) and Storm Royale (drop in, loot, and be the last one standing)." },
      { icon: Gamepad2, text: "Fruit Seas got huge: 4 new islands with bosses up to Lv. 85, 4 new fruits (Dune, Lava, Void and Wyrm), the Frost fruit freezes the sea where you walk, other pirates and PvP from Lv. 5 (off for 20 minutes after you're beaten, and safe on the spawn islands), crewmates you can hire, a daily reward and you come back on the last island you were on." },
      { icon: Gift, text: "Yearly prices are set too: Pro $144 a year and Team $192, 20% less than paying by the month." },
      { icon: Gamepad2, text: "Smoother 3rd-person games: the camera no longer shakes when you play with a mouse, and attacks aim at the enemy you're pointing at." },
      { icon: Gamepad2, text: "Remix the 3D games: on the game page, press Remix to copy Fruit Seas, Sky Obby, Bed Brawl, Brawl Blitz or Storm Royale into the Games Designer and change it by chatting." },
      { icon: Gift, text: "Games, ZIP downloads and GitHub are free on every plan. Pro and Team can have 10 published websites, and Free can have 3." },
      { icon: Zap, text: "Press ? in the chat to see every keyboard shortcut." },
      { icon: Gamepad2, text: "Leaderboards in the new games: Highest stage and Fastest finish in Sky Obby, Top levels next to the Ferryman in Fruit Seas, and Most wins in the Bed Brawl, Brawl Blitz and Storm Royale lobbies. Tap the trophy on any game page to see them without playing." },
      { icon: Globe, text: "The Website Designer has 6 ideas to start from (bakery, portfolio, app landing page and more) and 9 one-tap improvements, including smooth animations, dark mode, an FAQ and reviews." },
      { icon: BookOpen, text: "Download any chat or Nebulux Code chat as a file you can open anywhere. On phones, tap ⋯ next to a chat to pin, share, download, rename or delete it." },
      { icon: Sparkles, text: "Send a message while the AI is still answering: say \"do this first\" and it switches right away, then finishes what it was doing; say \"after you finish\" and it waits its turn." },
      { icon: Globe, text: "Share a chat with a proper share card: copy the link, or send it straight to WhatsApp, X, Reddit or email. Whoever opens it can continue the chat in their own account." },
      { icon: Zap, text: "Fewer errors when the AI is busy: it keeps trying for longer instead of giving up, and the message tells you honestly what happened." },
      { icon: Sparkles, text: "Nebulux Code: your code chats are saved in the chat list, long code folds into a box with Show more, you can see the credits and time each answer used, and you can publish what it builds straight to Nebulux Games or the Website Designer." },
    ],
  },
  {
    date: "September 2026",
    items: [
      { icon: ShieldCheck, text: "Safer everywhere: the app and every published site on nebuluxai.com only open over a secure connection, other websites can't take over your tab, and published pages can't load old plugins or redirect all their links somewhere else." },
      { icon: BookOpen, text: "Tap-to-answer quizzes: say Quiz me (or tap Quiz me on this) and answer multiple-choice questions right in the chat, with the reason for each answer and your score at the end." },
      { icon: Globe, text: "QR codes: after you publish, or from your list of websites, show a QR code so people nearby can scan it and open your site or game on their phone." },
      { icon: Sparkles, text: "One-tap improvements in the Website and Game Designers: Make it harder, Add sound effects, Add a high score, Make it look more modern, Add a contact form and more." },
      { icon: BookOpen, text: "New guides: Study mode, and making flashcards with AI." },
      { icon: Sparkles, text: "Ask about a photo: tap + in the chat to take or add a picture of your homework, then ask your question." },
      { icon: BookOpen, text: "Flashcards: ask for flashcards on any topic (or tap Make flashcards under an answer) and flip through them right in the chat, shuffle them and mark the ones you know." },
      { icon: Sparkles, text: "Pin your favourite chats to the top of the chat list with the pin button." },
      { icon: BookOpen, text: "Study mode: switch it on in the chat and the AI becomes a tutor, guiding you one step at a time with hints instead of just giving the answer. Ask for the answer whenever you want it." },
      { icon: Sparkles, text: "Quick follow-ups under each answer: tap \"Explain it more simply\", \"Give me an example\", \"Quiz me on this\" and more, picked to fit the answer." },
      { icon: Zap, text: "Keyboard shortcuts on a computer: / jumps to the message box, Esc stops an answer, and Ctrl+Shift+O (Cmd+Shift+O on a Mac) starts a new chat." },
      { icon: Sparkles, text: "Paste a screenshot straight into the chat, or drag pictures onto it, and ask about them. You'll see a small preview of each picture before you send." },
      { icon: Sparkles, text: "The AI always knows today's date, so questions like \"how many days until…\" or \"how old is…\" come out right." },
      { icon: Sparkles, text: "Talk-back: ask with the microphone and the AI reads its answer out loud, like a voice assistant. Tap the mic again to interrupt it." },
      { icon: BookOpen, text: "Math homework looks like a textbook now: fractions, powers, square roots and equations in the AI's answers show as real formulas, and Read aloud says them in words." },
      { icon: Sparkles, text: "When the AI writes a web page or an SVG picture in the chat or Nebulux Code, press Preview to run it right there, at computer or phone size." },
      { icon: Globe, text: "Open a page from your own GitHub repository in the Website Designer (on a computer), ask the AI for changes, and push them back to the same file." },
      { icon: Zap, text: "When lots of people are using the AI at once, it quietly tries again for you instead of showing an error, and new chats are named instantly." },
      { icon: Sparkles, text: "About you: tell the AI about yourself once (your grade, your interests, how you like answers) and every reply fits you. It's kept only on your device." },
      { icon: Sparkles, text: "The AI now remembers what you said earlier in the chat, so follow-ups like \"make it shorter\", \"why?\" or \"next question\" just work, in the chat and in Nebulux Code." },
      { icon: BookOpen, text: "Not sure what to ask? \"Things to ask AI\" has 38 ideas for school, writing, coding, everyday life, fun and work; tap one to try it." },
      { icon: Sparkles, text: "New here? A short welcome tour shows you around the chat, the menu, the Website and Game Designers and your profile, or you can explore on your own." },
      { icon: Sparkles, text: "In the chat: edit your last message and send it again, and have any answer read aloud with a tap of the speaker button." },
      { icon: Globe, text: "Forms on the websites you make now work: bookings, RSVPs and sign-ups arrive in your Messages inbox in the Website Designer, with a dot when something new comes in and a download to a spreadsheet." },
      { icon: BookOpen, text: "New guides for using the AI: homework help, writing, learning to code, resumes and cover letters, and running a small business, plus a guide for every website template." },
      { icon: Sparkles, text: "The chat suggests what to try first: homework help, explain simply, help me write and quiz me." },
      { icon: Sparkles, text: "Try any website template full screen before you sign up, and four new ones: local business, event invite, school club and resume." },
      { icon: Sparkles, text: "Edit your website's code by hand in the Website Designer, and push it to your own GitHub or download it as a ZIP." },
      { icon: Zap, text: "The app opens much faster, especially when added to your phone's home screen, with no flash of the wrong colours." },
      { icon: ShieldCheck, text: "Every new account confirms its email with a code, fake accounts are limited, and sign-in always stays on nebuluxai.com." },
      { icon: ShieldCheck, text: "Buttons that ask \"Are you sure?\" now work in every browser, including the ones built into other apps." },
    ],
  },
];

export default function WhatsNew() {
  return (
    <PublicLayout title="What's new">
      <section className="text-center pt-8 pb-10">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-indigo-300">
          <Sparkles className="w-4 h-4" /> What's new
        </p>
        <h1 className="mt-2 text-3xl sm:text-5xl font-bold text-white">Always getting better</h1>
        <p className="mt-3 text-slate-400 max-w-xl mx-auto">
          New features and fixes, often straight from ideas people send us. Got one?{" "}
          <Link to="/contact?topic=idea" className="text-indigo-300 hover:text-indigo-200 underline">Tell us</Link>.
        </p>
      </section>
      <div className="max-w-2xl mx-auto space-y-12">
        {UPDATES.map((u, i) => (
          <section key={u.date} className="relative pl-8 sm:pl-10">
            <span className="absolute left-2.5 sm:left-3.5 top-3 bottom-0 w-px bg-gradient-to-b from-indigo-500/60 via-slate-700 to-transparent" />
            <span className={`absolute left-0.5 sm:left-1.5 top-1.5 w-5 h-5 rounded-full border-4 border-slate-950 ${i === 0 ? "bg-fuchsia-400 shadow-[0_0_16px_rgba(232,121,249,0.7)]" : "bg-indigo-400"}`} />
            <h2 className="flex items-center gap-3 text-xl sm:text-2xl font-bold text-white">
              {u.date}
              {i === 0 && (
                <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">Latest</span>
              )}
              <span className="ml-auto text-xs font-medium text-slate-500">{u.items.length} updates</span>
            </h2>
            <ul className="mt-5 space-y-3">
              {u.items.map(({ icon: Icon, text }) => (
                <li
                  key={text}
                  className={`group flex gap-4 rounded-2xl border p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-500/10 ${
                    i === 0 ? "bg-gradient-to-br from-indigo-500/10 to-fuchsia-500/5 border-indigo-500/25" : "bg-slate-900/50 border-slate-800"
                  }`}
                >
                  <span className="shrink-0 w-9 h-9 rounded-xl grid place-items-center bg-gradient-to-br from-indigo-500/25 to-fuchsia-500/20 border border-indigo-400/20 group-hover:scale-110 transition-transform">
                    <Icon className="w-[18px] h-[18px] text-indigo-200" />
                  </span>
                  <span className="text-slate-300 leading-relaxed">{text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-14 text-center">
        <Link to={START_FREE} className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white font-semibold hover:opacity-90">
          Try it free
        </Link>
      </div>
    </PublicLayout>
  );
}
