import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Stamp self-hosted, cacheable CSS/JS and the social preview image.
const LOCAL_ASSET = /^(?:(?:\.\.\/)*|\.\/|https:\/\/paipiange2\.github\.io\/musecode\/)assets\/([a-zA-Z0-9_/-]+(?:\.[a-zA-Z0-9]+)*\.(?:css|js)|social-preview\.png)(?:\?v=[a-zA-Z0-9_.-]+)?$/;

export function stampAssetUrls(html, siteRoot, cache = new Map()) {
  return html.replace(/((?:href|src|content)=")([^"]+)(")/g, (full, start, url, end) => {
    const matched = LOCAL_ASSET.exec(url);
    if (!matched) return full;
    const file = matched[1];
    let version = cache.get(file);
    if (!version) {
      const fullPath = join(siteRoot, "assets", file);
      if (!existsSync(fullPath)) throw Error("Missing versioned asset: assets/" + file);
      version = createHash("sha256").update(readFileSync(fullPath)).digest("hex").slice(0, 12);
      cache.set(file, version);
    }
    const cleanUrl = url.replace(/\?v=[a-zA-Z0-9_.-]+$/, "");
    return start + cleanUrl + "?v=" + version + end;
  });
}

export function stampSiteAssets(root) {
  const cache = new Map();
  let updated = 0;
  function visit(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw Error("Symlink in site output: " + entry.name);
      if (entry.name === "pr-preview" && dir === root) continue;
      const file = join(dir, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && entry.name.endsWith(".html")) {
        const original = readFileSync(file, "utf8");
        const stamped = stampAssetUrls(original, root, cache);
        if (stamped !== original) {
          writeFileSync(file, stamped);
          updated++;
        }
      }
    }
  }
  visit(root);
  return updated;
}
