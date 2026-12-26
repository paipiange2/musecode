import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync, copyFileSync, lstatSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readCatalog } from "./catalog.mjs";
import { validateCatalog } from "./validate.mjs";
import { withDisplayQuota } from "./invite-quota-policy.mjs";
import { summarizeApprovedFeedback, readReviewedFeedback, validateFeedbackDirectory } from "./feedback-ledger.mjs";
import { generateSite, SITE_ORIGIN } from "./site-pages.mjs";
import { stampSiteAssets } from "./asset-version.mjs";

const output = resolve("_site");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

function copySafe(path) {
  const full = resolve(path);
  const st = lstatSync(full);
  if (st.isSymbolicLink()) throw Error("Symlink not allowed: " + path);
  if (st.isDirectory()) {
    for (const name of readdirSync(full)) copySafe(join(path, name));
  } else if (st.isFile()) {
    const to = join(output, path);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(full, to);
  }
}

for (const entry of ["index.html", "404.html", ".nojekyll", "robots.txt", "assets", "countries"]) {
  if (existsSync(entry)) copySafe(entry);
}

mkdirSync(join(output, "data"), { recursive: true });
for (const dataFile of ["code-issues.json", "quota-update-baseline.json", "world-countries.json"]) {
  const src = join("data", dataFile);
  if (existsSync(src)) copyFileSync(src, join(output, "data", dataFile));
}

const catalog = readCatalog();
const catalogErrors = validateCatalog(catalog);
if (catalogErrors.length) {
  throw Error("Catalog validation failed:\n" + catalogErrors.join("\n"));
}

const publicCatalog = withDisplayQuota(catalog);
const publicErrors = validateCatalog(publicCatalog);
if (publicErrors.length) {
  throw Error("Public quota projection invalid:\n" + publicErrors.join("\n"));
}

writeFileSync(join(output, "data", "invites.json"), JSON.stringify(publicCatalog, null, 2) + "\n");

validateFeedbackDirectory();
const feedbackSummary = {
  source: "reviewed-github-feedback",
  generatedAt: new Date().toISOString(),
  codes: {}
};
for (const item of catalog) {
  const ledger = readReviewedFeedback(item.code);
  const summary = { worked: 0, failed: 0 };
  if (ledger?.users) {
    for (const user of Object.values(ledger.users)) {
      if (user?.outcome === "worked" || user?.outcome === "failed") {
        summary[user.outcome]++;
      }
    }
  }
  feedbackSummary.codes[item.code] = summary;
}
writeFileSync(join(output, "data", "feedback-counts.json"), JSON.stringify(feedbackSummary, null, 2) + "\n");

const pages = generateSite(output, { origin: SITE_ORIGIN, basePath: "/", preview: false });
const stamped = stampSiteAssets(output);
console.log(
  `Built _site: ${publicCatalog.length} invite codes, ${pages.created} detail pages, ${stamped} HTML files version-stamped.`
);
