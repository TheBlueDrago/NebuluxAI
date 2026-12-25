// The first script on the page that can't run at all, as an error message, or "". (It's only read, never run.)
export function brokenScript(html) {
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(html || ""))) {
    if (/\ssrc\s*=/i.test(m[1]) || !m[2].trim()) continue;
    const type = (/\stype\s*=\s*["']?([^"'\s>]*)/i.exec(m[1]) || [])[1] || "";
    if (type && !/^(?:text|application)\/(?:x-)?javascript$/i.test(type)) continue;
    try {
      new Function(m[2]);
    } catch (e) {
      if (e instanceof SyntaxError) return String(e.message || "a mistake in the code");
      return ""; // not allowed to check here
    }
  }
  return "";
}
