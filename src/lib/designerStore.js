export const DESIGNER_STORE_KEY = "infinity-ai-designer";

export function genProjectId() {
  return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now());
}

// Clears the active in-progress project so the builder starts from a blank site.
export function resetDesignerProject(siteName = "my-site") {
  localStorage.setItem(
    DESIGNER_STORE_KEY,
    JSON.stringify({ siteName, messages: [], members: [], projectId: genProjectId() })
  );
}

// Puts a ready page into the active project so it opens in the builder. `made` says where it came from, for the
// dashboard's list of versions (lib/siteVersions.js): "zip", "template", "published", "showcase" or "code".
export function loadDesignerHtmlIntoProject(siteName, html, made) {
  localStorage.setItem(
    DESIGNER_STORE_KEY,
    JSON.stringify({
      siteName,
      messages: html ? [{ role: "ai", content: html, ...(made ? { made } : {}) }] : [],
      members: [],
      projectId: genProjectId(),
    })
  );
}
