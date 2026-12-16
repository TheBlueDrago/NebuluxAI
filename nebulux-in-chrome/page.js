// Reads a page and works on it for the AI. Used in two places: Nebulux in Chrome runs it in the pages the AI opens, and
// the Nebulux Browser panel in Nebulux Code runs it in the page it shows (src/components/code/NebuluxBrowser.jsx).
//   look()          -> { url, title, text, items: [{ ref, kind, label, value?, off? }], scroll: { at, of } }
//   act(step, sure) -> { ok, note } | { error } | { confirm } (something that needs the person's yes first)
(() => {
  if (globalThis.__nebuluxPage) return;
  const refs = new Map(), ids = new WeakMap();
  let next = 1;
  const PICK = 'a[href],button,input,textarea,select,summary,[contenteditable=""],[contenteditable="true"],[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="switch"],[role="option"],[role="combobox"],[role="textbox"],[role="searchbox"],[onclick]';
  const clean = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n || 90);
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const c = getComputedStyle(el);
    return c.visibility !== "hidden" && c.display !== "none" && +c.opacity > 0.05;
  };
  const labelOf = (el) => {
    const by = el.getAttribute("aria-labelledby");
    const parts = [
      el.getAttribute("aria-label"),
      by && by.split(/\s+/).map((i) => (document.getElementById(i) || {}).textContent).join(" "),
      el.labels && el.labels[0] && el.labels[0].innerText,
      /^(submit|button|reset)$/.test(el.type || "") && el.tagName === "INPUT" && el.value,
      el.tagName !== "SELECT" && !/^(INPUT|TEXTAREA)$/.test(el.tagName) && el.innerText,
      el.getAttribute("placeholder"), el.getAttribute("title"), el.getAttribute("alt"),
      el.querySelector && (el.querySelector("img[alt]") || { getAttribute: () => "" }).getAttribute("alt"),
      el.getAttribute("name"), el.id,
    ];
    return clean(parts.find((p) => clean(p)) || "");
  };
  // Passwords, cards, bank and ID numbers, and codes: the AI never types these, whoever asks.
  const isSecret = (el) => {
    if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return false;
    if (el.type === "password") return true;
    const ac = String(el.getAttribute("autocomplete") || "").toLowerCase();
    if (/(^|\s)(cc-|current-password|new-password|one-time-code)/.test(ac)) return true;
    const s = [el.name, el.id, el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.labels && el.labels[0] && el.labels[0].innerText].join(" ").toLowerCase();
    return /pass(word|code|phrase)|\bpin\b|card.?(number|no)\b|\bcvv\b|\bcvc\b|security code|\bssn\b|social security|routing|\biban\b|account number|passport|seed phrase|recovery phrase|private key|api.?key|secret key|verification code|one.?time|\botp\b/.test(s);
  };
  const kindOf = (el) => {
    const t = el.tagName, role = el.getAttribute("role");
    if (t === "A" || role === "link") return "link";
    if (t === "SELECT" || role === "combobox") return "list";
    if (t === "TEXTAREA" || role === "textbox" || role === "searchbox" || el.isContentEditable) return "text box";
    if (t === "INPUT") return /^(checkbox|radio)$/.test(el.type) ? el.type : /^(submit|button|reset|image)$/.test(el.type) ? "button" : el.type === "file" ? "file" : "text box";
    return role === "tab" || role === "checkbox" || role === "radio" || role === "switch" || role === "option" ? role : "button";
  };
  const refOf = (el) => {
    let n = ids.get(el);
    if (!n) { n = next++; ids.set(el, n); refs.set(n, new WeakRef(el)); }
    return n;
  };
  const byRef = (n) => { const w = refs.get(+n), el = w && w.deref(); return el && el.isConnected ? el : null; };
  const scroller = () => document.scrollingElement || document.documentElement;

  function look(o) {
    const opt = o || {}, vh = innerHeight, items = [], later = [];
    for (const el of document.querySelectorAll(PICK)) {
      if (el.type === "hidden" || !shown(el)) continue;
      const r = el.getBoundingClientRect(), it = { ref: refOf(el), kind: kindOf(el), label: labelOf(el) };
      if (!it.label && it.kind !== "text box" && it.kind !== "list") continue;
      if (isSecret(el)) it.secret = true;
      else if (/^(INPUT|TEXTAREA)$/.test(el.tagName) && /text box/.test(it.kind) && el.value) it.value = clean(el.value, 60);
      if (el.tagName === "SELECT") { it.value = clean((el.selectedOptions[0] || {}).text, 40); it.options = [...el.options].slice(0, 25).map((x) => clean(x.text, 40)); }
      if (/checkbox|radio|switch/.test(it.kind)) it.on = el.checked === true || el.getAttribute("aria-checked") === "true";
      if (el.disabled || el.getAttribute("aria-disabled") === "true") it.off = true;
      (r.bottom > 0 && r.top < vh ? items : later).push(it);
    }
    const s = scroller(), all = (document.body ? document.body.innerText : "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim(), from = Math.max(0, +opt.from || 0);
    return { url: location.href, title: document.title, text: all.slice(from, from + 6000), textAt: from, textOf: all.length, items: items.concat(later).slice(0, 140), more: Math.max(0, items.length + later.length - 140), scroll: { at: Math.round(s.scrollTop), of: Math.max(0, Math.round(s.scrollHeight - vh)) } };
  }

  // Things that can't be taken back, cost money or speak for the person: they say yes first, every time.
  const RISKY = /\b(buy|pay|purchase|place (the |your )?order|order now|check ?out|subscribe|start (free )?trial|donate|send|submit|post|publish|tweet|reply|share|comment|delete|remove|erase|discard|empty|deactivate|close account|transfer|withdraw|deposit|confirm|accept|agree|allow|authorize|approve|sign ?up|register|create (an )?account|join|book|reserve|apply|save changes|merge|deploy|install|download|invite|unsubscribe|cancel (plan|subscription|order)|log ?out|sign ?out)\b/i;
  // A plain link only opens a page, so most words in it are fine ("How to buy a bike"); these do something by themselves.
  const RISKY_LINK = /^\W*(log ?out|sign ?out|unsubscribe|delete|remove|confirm|accept|approve|authorize|allow|download|pay now|buy now|place order|send)\b/i;
  const searchForm = (f) => !!f && (f.getAttribute("role") === "search" || /search|\bq\b|query|find/i.test([f.id, f.name, f.className, f.getAttribute("action"), f.getAttribute("aria-label")].join(" ")) || !!f.querySelector('input[type=search],input[name=q],input[name=query],[role=searchbox]'));
  const riskOf = (el) => {
    const label = labelOf(el);
    const link = el.tagName === "A" && /^https?:/i.test(el.href || "") && !el.getAttribute("role") && !el.hasAttribute("onclick");
    if ((link ? RISKY_LINK : RISKY).test(label)) return label;
    const f = el.form || el.closest("form"), submits = (el.tagName === "BUTTON" && (!el.type || el.type === "submit")) || (el.tagName === "INPUT" && /^(submit|image)$/.test(el.type));
    if (f && submits && !searchForm(f) && (f.method || "get").toLowerCase() !== "get") return label || "Send this form";
    if (el.tagName === "A" && el.hasAttribute("download")) return "Download " + (label || "a file");
    return "";
  };
  const setValue = (el, v) => {
    if (el.isContentEditable) { el.focus(); document.execCommand("selectAll", false); document.execCommand("insertText", false, v); return; }
    const p = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus();
    Object.getOwnPropertyDescriptor(p, "value").set.call(el, v);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, data: v, inputType: "insertText" }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const mark = (el) => { try { const r = el.getBoundingClientRect(), d = document.createElement("div"); d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;border:2px solid #7c5cff;border-radius:8px;box-shadow:0 0 0 4px rgba(124,92,255,.25);transition:opacity .5s`; document.documentElement.append(d); setTimeout(() => (d.style.opacity = 0), 500); setTimeout(() => d.remove(), 1100); } catch (e) { /* only a hint for the person watching */ } };

  function act(step, sure) {
    const s = step || {}, doing = s.do;
    if (doing === "scroll") { const d = s.to === "top" ? -1e7 : s.to === "bottom" ? 1e7 : (s.to === "up" ? -1 : 1) * innerHeight * 0.85; scrollBy({ top: d, behavior: "instant" }); return { ok: true, note: "Scrolled " + (s.to || "down") }; }
    const el = byRef(s.ref);
    if (!el) return { error: "Item " + s.ref + " isn't on the page any more. Look at the new list." };
    const label = labelOf(el) || kindOf(el);
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return { error: `"${label}" can't be used right now (it's switched off).` };
    if (el.type === "file") return { error: "Files can only be picked by the person." };
    el.scrollIntoView({ block: "center", behavior: "instant" });
    if (doing === "click") {
      const risk = riskOf(el);
      if (risk && !sure) return { confirm: `Press "${risk}"` };
      mark(el);
      const r = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new (t[0] === "p" ? PointerEvent : MouseEvent)(t, t[0] === "p" ? { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse" } : at));
      if (el.focus) el.focus({ preventScroll: true });
      el.click();
      return { ok: true, note: `Clicked "${label}"` };
    }
    if (doing === "type") {
      if (isSecret(el)) return { error: `"${label}" is for a password, card, ID or code. Only the person can fill it in: ask them to do it in the window, then carry on.` };
      if (!/^(INPUT|TEXTAREA)$/.test(el.tagName) && !el.isContentEditable) return { error: `"${label}" isn't a text box.` };
      const f = el.form, enter = s.enter === true;
      if (enter && f && !searchForm(f) && !sure) return { confirm: `Fill in "${label}" and send the form` };
      if (enter && !f && !sure && !/search|find|filter|address/i.test(label + " " + (el.getAttribute("role") || "") + " " + el.type)) return { confirm: `Type in "${label}" and press Enter` };
      mark(el); setValue(el, String(s.text == null ? "" : s.text).slice(0, 5000));
      if (enter) {
        const k = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }, go = el.dispatchEvent(new KeyboardEvent("keydown", k));
        el.dispatchEvent(new KeyboardEvent("keyup", k));
        if (go && f) { try { f.requestSubmit(); } catch (e) { /* the page checks its own form */ } }
      }
      return { ok: true, note: `Typed in "${label}"${enter ? " and pressed Enter" : ""}` };
    }
    if (doing === "pick") {
      if (el.tagName !== "SELECT") return { error: `"${label}" isn't a list. Click it instead.` };
      const want = clean(s.option).toLowerCase(), o = [...el.options].find((x) => clean(x.text).toLowerCase() === want) || [...el.options].find((x) => clean(x.text).toLowerCase().includes(want));
      if (!want || !o) return { error: `"${label}" has no "${s.option}".` };
      mark(el); el.value = o.value; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, note: `Picked "${clean(o.text, 40)}" in "${label}"` };
    }
    return { error: "That step isn't one it can do." };
  }
  globalThis.__nebuluxPage = { look, act };
})();
