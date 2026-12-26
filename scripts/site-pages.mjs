import { aggregate, writeContributors } from "./contributors.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { validateCatalog } from "./validate.mjs";
import { displayQuota } from "./invite-quota-policy.mjs";
import { parsePublicSource } from "./source-platform.mjs";
import { renderPageSkeleton } from "./page-skeleton.mjs";
import { REPO_URL, SITE_ORIGIN, renderSiteHeader, renderAppearanceDialog } from "./site-navigation.mjs";
import { renderContributionDialog } from "./contribution-dialog.mjs";

export { SITE_ORIGIN };
export const DETAIL_PATH = "codes";
export const PAGE_SIZE = 12;

const quotaHistory = JSON.parse(readFileSync(new URL("../data/quota-update-baseline.json", import.meta.url), "utf8"));

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
export function codePath(code) {
  if (typeof code !== "string" || !/^[A-Z0-9]{6}$/.test(code)) {
    throw Error("Invalid public invite code path");
  }
  return "/codes/" + encodeURIComponent(code) + "/";
}
export function canIndexDetail(item) {
  return typeof item?.code === "string" && /^[A-Z0-9]{6}$/.test(item.code);
}
function dateText(value) {
  if (!value) return "暂未汇报";
  return new Date(value + "T00:00:00Z").toLocaleDateString("zh-CN",
    { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
function jsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}
function reportedSlots(item) {
  const q = displayQuota(item);
  return q.remaining === null ? null : {
    remaining: q.remaining, capacity: q.capacity, used: q.used,
    date: q.reportedAt ? dateText(q.reportedAt) : null, basis: q.basis
  };
}
function detailDescription(item) {
  const owner = item.ownerConfirmed ? "站主已核实归属。" : "社区分享收录，兑换有效性以 Muse 官方为准。";
  const quota = reportedSlots(item);
  const slots = quota?.basis === "default"
    ? " 默认展示 30/30 上限估算，暂无码主最新汇报。"
    : quota
      ? " 码主于 " + quota.date + " 汇报剩余 " + quota.remaining + " / " + quota.capacity + " 次（非实时余额）。"
      : " 剩余可用次数暂不明确。";
  return "查看并一键复制 Muse AI 邀请码 " + item.code + "。" + owner + slots;
}

export function renderDetailMarketAvailability() {
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const opener = '<section class="availability-section" id="availability"';
  const start = home.indexOf(opener);
  const end = home.indexOf("</section>", start);
  if (start < 0 || end < start) throw Error("Homepage availability disclosure missing");
  const html = home.slice(start, end + "</section>".length);
  const marketCodes = [...html.matchAll(/<li data-country="([A-Z]{2})">/g)].map(match => match[1]);
  if (marketCodes.length < 1 || new Set(marketCodes).size !== marketCodes.length || !marketCodes.includes("EU")) {
    throw Error("Unexpected market list in homepage disclosure");
  }
  return html
    .replace('class="availability-section"', 'class="availability-section detail-market-section"')
    .replace('id="availability"', 'id="detail-availability"')
    .replace('aria-labelledby="availability-title"', 'aria-labelledby="detail-availability-title"')
    .replace('id="availability-title"', 'id="detail-availability-title"')
    .replaceAll('src="./assets/flags/', 'src="../../assets/flags/')
    .replace('href="./countries/"', 'href="../../countries/"');
}

function lifecycleRows(item, lifecycle) {
  const entry = lifecycle?.codes?.[item.code];
  if (entry?.id !== item.id || entry.addedAt !== item.addedAt) {
    return '<div><dt>收录日期</dt><dd><span tabindex="0" data-tooltip="' + escapeHtml("收录日期：" + dateText(item.addedAt)) + '">' + escapeHtml(dateText(item.addedAt)) + '</span></dd></div>';
  }
  const rows = [];
  if (!entry.submittedAt && !entry.integratedAt && !entry.mergedAt) {
    rows.push('<div><dt>收录日期</dt><dd><span>' + escapeHtml(dateText(item.addedAt)) + '</span></dd></div>');
  }
  for (const [label, key] of [["提交时间", "submittedAt"], ["审核时间", "reviewedAt"], ["合入时间", "mergedAt"], ["入库时间", "integratedAt"], ["发布时间", "publishedAt"], ["最近更新", "updatedAt"]]) {
    if (key === "integratedAt" && entry.mergedAt) continue;
    const value = entry[key];
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) || !Number.isFinite(Date.parse(value))) continue;
    const absolute = new Date(value).toISOString();
    rows.push('<div><dt>' + label + '</dt><dd><time datetime="' + escapeHtml(absolute) + '" data-lifecycle-time tabindex="0" data-tooltip="' + escapeHtml(absolute) + '">' + escapeHtml(absolute.replace("T", " ").replace(/\.\d{3}Z$/, " UTC")) + '</time></dd></div>');
  }
  return rows.length
    ? rows.join("")
    : '<div><dt>收录日期</dt><dd><span>' + escapeHtml(dateText(item.addedAt)) + '</span></dd></div>';
}

function detailHtml(item, { origin = SITE_ORIGIN, basePath = "/", preview = false, lifecycle = null } = {}) {
  const root = origin.replace(/\/+$/, "");
  const base = basePath.endsWith("/") ? basePath : basePath + "/";
  const path = codePath(item.code);
  const pageUrl = root + (base === "/" ? "" : base.slice(0, -1)) + path;
  const title = item.code + " · Muse 邀请码详情 | Muse 邀请码共享池";
  const description = detailDescription(item);
  const hasIndex = canIndexDetail(item) && !preview;
  const status = item.ownerConfirmed ? "已认证码主" :
    item.status === "reported-working" ? "社区反馈可用" :
    item.status === "reported-not-working" ? "社区反馈失效" : "待验证";
  const quota = reportedSlots(item);
  const exhausted = quota && quota.basis !== "default" && quota.remaining === 0;
  const unavailable = exhausted ? ' aria-disabled="true" data-tooltip="已汇报用尽：最近一次汇报剩余 0 次，非实时余额。"' : "";
  const usage = quota
    ? '<strong class="detail-slots-number">' + escapeHtml(quota.remaining) +
      ' / ' + escapeHtml(quota.capacity) + '</strong><span class="detail-slots-caption">' +
      (exhausted ? "已汇报用尽 · 非实时" : quota.basis === "default"
        ? "默认 30 次估算 · 暂无码主汇报"
        : quota.basis === "reported-remaining"
          ? "汇报剩余 · 按 30 次上限估算 · 非实时"
          : "码主汇报剩余 · 非实时") + "</span>"
    : '<strong class="detail-slots-number">暂未汇报</strong><span class="detail-slots-caption">暂无完整次数记录</span>';
  const baseUpdates = Number.isSafeInteger(quotaHistory[item.code]) && quotaHistory[item.code] > 0
    ? quotaHistory[item.code] : 0;
  const reviewedUpdates = Number.isSafeInteger(item.quotaUpdateCount) && item.quotaUpdateCount > 0
    ? item.quotaUpdateCount : 0;
  const totalUpdates = baseUpdates + reviewedUpdates;
  const updateLabel = totalUpdates > 0 ? totalUpdates + " 次更新" : "—";
  const lastReported = quota?.date || "暂无汇报";
  const usedText = quota
    ? quota.used + (quota.basis === "default"
      ? "（默认估算，未经证实）"
      : quota.basis === "reported-remaining"
        ? "（按 30 次上限推算）"
        : "（码主汇报）")
    : "暂未汇报";
  const social = parsePublicSource(item.sourceUrl);
  const platform = social?.platform || "GitHub";
  const handle = social ? social.handle : item.submittedBy;
  const author = social?.group ? "群组：" + social.handle :
    handle ? "@" + handle : social?.platform === "Facebook" ? "公开来源链接" : "社区贡献者";
  const sourceUrl = social?.url || (handle ? "https://github.com/" + encodeURIComponent(handle) : null);
  const sourceLink = sourceUrl
    ? '<a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(platform + " · " + author) + ' <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>'
    : escapeHtml(platform);
  const linkedIssue = Number.isSafeInteger(item.feedbackIssueNumber) && item.feedbackIssueNumber > 0
    ? item.feedbackIssueNumber : null;
  const feedbackUrl = new URL(REPO_URL + "/issues/new?template=report-code.yml&invite_code=" + encodeURIComponent(item.code));
  const countUrl = new URL(REPO_URL + "/issues/new?template=update-count.yml&invite_code=" + encodeURIComponent(item.code));
  const feedbackUnavailable = exhausted ? 'role="link" tabindex="0" aria-disabled="true" data-tooltip="该邀请码已被汇报用尽。如需更正请点击下方的提交反馈。"' : 'href="' + escapeHtml(feedbackUrl.href) + '" target="_blank" rel="noopener noreferrer"';
  const notes = item.note ? '<p class="detail-note">' + escapeHtml(item.note) + "</p>" : "";
  const redemptionLine = item.status === "reported-working" ? "社区反馈有效（非官方实时核验）" :
    item.status === "reported-not-working" ? "社区反馈无法兑换" : "尚未经过 Muse 官方核验";
  const graph = [
    { "@context": "https://schema.org", "@type": "WebPage", "@id": pageUrl + "#webpage",
      url: pageUrl, name: title, description, isPartOf: { "@type": "WebSite", name: "Muse 邀请码共享池", url: root + "/" },
      inLanguage: "zh-CN" },
    { "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "首页", item: root + "/" },
        { "@type": "ListItem", position: 2, name: "邀请码列表", item: root + "/#codes" },
        { "@type": "ListItem", position: 3, name: item.code, item: pageUrl }
      ] }
  ];
  const meta = preview
    ? '<meta name="robots" content="noindex,nofollow,noarchive">'
    : hasIndex
      ? '<meta name="robots" content="index,follow"><link rel="canonical" href="' + escapeHtml(pageUrl) + '">'
      : '<meta name="robots" content="noindex,follow"><link rel="canonical" href="' + escapeHtml(pageUrl) + '">';
  return '<!doctype html>\n<html lang="zh-CN">\n<head>\n' +
    '  <meta charset="utf-8">\n' +
    '  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '  <meta name="theme-color" content="#f4f6f9">\n' +
    '  <script>(()=>{let theme;try{theme=localStorage.getItem("muse.theme.v1")}catch{}if(theme==="system")theme=window.matchMedia?.("(prefers-color-scheme: dark)").matches?"dark":"light";else if(theme!=="dark")theme="light";document.documentElement.setAttribute("data-theme",theme);let accent;try{accent=localStorage.getItem("muse.accent.v1")}catch{}document.documentElement.setAttribute("data-accent",["blue","violet","teal","rose","orange","indigo"].includes(accent)?accent:"blue");document.querySelector(\'meta[name="theme-color"]\')?.setAttribute("content",theme==="dark"?"#101827":"#f4f6f9")})()</script>\n' +
    '  <script>document.documentElement.classList.add("is-page-loading");window.setTimeout(() => document.documentElement.classList.remove("is-page-loading"), 9000);document.addEventListener("DOMContentLoaded", () => document.documentElement.classList.remove("is-page-loading"), { once: true });</script>\n' +
    '  <title>' + escapeHtml(title) + '</title>\n' +
    '  <meta name="description" content="' + escapeHtml(description) + '">\n' +
    '  ' + meta + '\n' +
    '  <meta property="og:type" content="website">\n' +
    '  <meta property="og:title" content="' + escapeHtml(title) + '">\n' +
    '  <meta property="og:description" content="' + escapeHtml(description) + '">\n' +
    '  <meta property="og:url" content="' + escapeHtml(pageUrl) + '">\n' +
    '  <meta property="og:image" content="' + root + '/assets/social-preview.png">\n' +
    '  <meta name="twitter:card" content="summary_large_image">\n' +
    '  <link rel="icon" type="image/svg+xml" href="../../assets/favicon.svg">\n' +
    '  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">\n' +
    '  <link rel="stylesheet" href="../../assets/styles.css">\n' +
    '  <script type="application/ld+json">' + jsonLd(graph) + '</script>\n' +
    '  <script src="../../assets/directory-features.js" defer></script>\n' +
    '  <script src="../../assets/site-ui.js" defer></script>\n' +
    '  <script src="../../assets/appearance.js" defer></script>\n' +
    '  <script src="../../assets/detail.js" defer></script>\n' +
    '</head>\n<body>\n' +
    '  <a class="skip-link" href="#detail-title">跳至邀请码详情</a>\n' +
    renderPageSkeleton("detail") + "\n" +
    renderSiteHeader({ prefix: "../../", current: "detail" }) + "\n" +
    renderAppearanceDialog() + "\n" +
    '  <main class="container detail-page">' +
    '    <nav class="detail-breadcrumb" aria-label="面包屑导航"><a href="../../">首页</a><span aria-hidden="true">/</span>' +
    '      <a href="../../#codes">邀请码列表</a><span aria-hidden="true">/</span><span aria-current="page">' + escapeHtml(item.code) + '</span></nav>' +
    '    <header class="detail-page-intro"><h1 id="detail-title">邀请码 <span class="detail-title-code">' + escapeHtml(item.code) + '</span></h1>' +
    '      <p>社区分享的 Muse AI 邀请码。一键复制后前往 Muse 兑换，欢迎在下方反馈可用状态。</p></header>' +
    '    <div class="detail-layout">' +
    '      <section class="detail-primary" aria-labelledby="detail-title">' +
    '        <div class="detail-code-panel detail-hero-unified">' +
    '          <div class="detail-code-heading"><span class="detail-status">' + (item.ownerConfirmed ? '<i class="fa-solid fa-check" aria-hidden="true"></i> ' : "") + escapeHtml(status) + '</span>' +
    '            <button class="detail-save" id="detail-save" type="button" aria-pressed="false" aria-label="收藏邀请码 ' + escapeHtml(item.code) + '" hidden><i class="fa-regular fa-bookmark" aria-hidden="true"></i><span class="detail-save-label sr-only">收藏邀请码</span></button></div>' +
    '          <div class="detail-code-display"><p class="detail-code-text" id="detail-code">' + escapeHtml(item.code) + '</p>' +
    '            <button class="detail-copy-inline" type="button"' + unavailable + ' aria-label="复制邀请码 ' + escapeHtml(item.code) + '" title="' + (exhausted ? "已汇报用尽" : "复制邀请码") + '"><i class="fa-regular fa-copy" aria-hidden="true"></i></button></div>' +
    (exhausted ? '<p class="detail-exhausted-notice"><i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i> 已汇报用尽：' + escapeHtml(quota.date) + ' 的汇报显示剩余 0 次，请返回列表尝试其他邀请码。</p>' : "") +
    '          <div class="detail-action-row"><a class="button button-primary detail-open-invite" ' + (exhausted ? 'role="link" tabindex="0"' + unavailable : 'href="https://muse.ai/invite/' + encodeURIComponent(item.code) + '" target="_blank" rel="noopener noreferrer"') + ' aria-label="前往 Muse 打开邀请码 ' + escapeHtml(item.code) + '">前往 Muse 兑换 <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>' +
    '            <button class="button button-outlined" type="button" id="detail-copy"' + unavailable + '><i class="fa-regular fa-copy" aria-hidden="true"></i> <span class="detail-copy-label">复制邀请码</span></button></div>' +
    '          <div class="detail-stats" aria-label="邀请码额度信息">' +
    '            <div class="detail-stat"><i class="fa-solid fa-users" aria-hidden="true"></i><span class="detail-stat-body">' + usage + '</span></div>' +
    '            <div class="detail-stat"><i class="fa-regular fa-calendar" aria-hidden="true"></i><span class="detail-stat-body"><strong class="detail-stat-date">' + escapeHtml(lastReported) + '</strong><span class="detail-stat-label">最近汇报日期</span></span></div>' +
    '            <div class="detail-stat"><i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i><span class="detail-stat-body"><strong class="detail-stat-updates">' + escapeHtml(updateLabel) + '</strong><span class="detail-stat-label">' + (totalUpdates > 0 ? "已记录更新" : "暂无更新记录") + '</span></span></div>' +
    '          </div>' + notes +
    '        </div>' +
    '        <details class="detail-instructions detail-mobile-fold" open><summary><i class="fa-solid fa-book-open" aria-hidden="true"></i><h2 id="how-to-redeem">如何使用此邀请码</h2><i class="fa-solid fa-chevron-down detail-fold-chevron" aria-hidden="true"></i></summary>' +
    '          <div class="detail-fold-body"><ol><li>点击上方 <strong>复制邀请码</strong> 或直接点击 <strong>前往 Muse 兑换</strong> 打开官方链接。</li>' +
    '          <li>在 Muse 网页端或 App 的「设置 → 用量 / 兑换邀请码」中粘贴使用（通常需注册 48 小时内兑换）。</li></ol></div>' +
    '        </details>' +
    '      </section>' +
    '      <aside class="detail-side" aria-label="邀请码信息">' +
    '        <details class="detail-info-card detail-listing detail-mobile-fold" open><summary><i class="fa-solid fa-circle-info" aria-hidden="true"></i><h2>收录详情</h2><i class="fa-solid fa-chevron-down detail-fold-chevron" aria-hidden="true"></i></summary>' +
    '          <div class="detail-fold-body"><dl class="detail-meta"><div><dt>分享者</dt><dd>' + escapeHtml(author) + '</dd></div>' +
    '            <div><dt>来源</dt><dd>' + sourceLink + '</dd></div>' +
    lifecycleRows(item, lifecycle) +
    '            <div><dt>已用次数</dt><dd>' + escapeHtml(usedText) + '</dd></div>' +
    '            <div><dt>核验状态</dt><dd>' + escapeHtml(redemptionLine) + '</dd></div></dl></div>' +
    '        </details><div class="detail-info-card detail-feedback"><h2>这个邀请码能用吗？</h2><p>反馈你的使用结果，帮助大家避开失效码、优先拿到可用邀请码。</p>' +
    '          <div class="detail-feedback-actions"><a class="detail-quick-feedback" data-feedback-outcome="worked" ' + feedbackUnavailable + '><i class="fa-regular fa-thumbs-up" aria-hidden="true"></i> 亲测有效</a>' +
    '            <a class="detail-quick-feedback" data-feedback-outcome="failed" ' + feedbackUnavailable + '><i class="fa-regular fa-thumbs-down" aria-hidden="true"></i> 无法使用</a></div>' +
    '          <a href="' + escapeHtml(feedbackUrl.href) + '" target="_blank" rel="noopener noreferrer"><i class="fa-regular fa-comment" aria-hidden="true"></i> 提交详细反馈</a>' +
    '          <a class="detail-owner-count" data-feedback-outcome="count" href="' + escapeHtml(countUrl.href) + '" target="_blank" rel="noopener noreferrer">汇报最新剩余次数</a>' +
    '        </div>' +
    '      </aside>' +
    renderDetailMarketAvailability() +
    '    </div><a class="detail-back" href="../../#codes"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> 返回全部邀请码列表</a>' +
    '    <p class="detail-independent">本站为独立开源社区项目，与 Meta 或 Muse 官方无关。</p>' +
    '    <p id="detail-live" class="sr-only" role="status" aria-live="polite"></p>' +
    '  </main>\n' +
    renderContributionDialog("../../") + "\n" +
    '  <footer class="site-footer"><div class="container footer-inner">' +
    '    <div class="footer-main-row">' +
    '      <a class="footer-brand" href="../../"><span class="brand-icon brand-icon-small" aria-hidden="true"><img src="../../assets/favicon.svg" width="30" height="30" alt=""></span> Muse 邀请码共享池</a>' +
    '      <nav class="footer-links" aria-label="页脚导航">' +
    '        <a href="../../countries/">支持地区</a>' +
    '        <a href="https://muse.ai/" target="_blank" rel="noopener noreferrer">Muse 官网 <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>' +
    '        <a href="' + REPO_URL + '" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-github" aria-hidden="true"></i> GitHub</a>' +
    '        <a href="' + REPO_URL + '/issues/new?template=share-code.yml" data-contribute-trigger aria-haspopup="dialog">提交邀请码 <i class="fa-solid fa-plus" aria-hidden="true"></i></a>' +
    '      </nav></div><p class="footer-tagline">开源互助 · 分享让更多人体验 Muse AI</p></div>' +
    '    <div class="container footer-bottom"><span>MIT 开源项目 · 基于 <a href="https://github.com/ePlus-DEV/muse-invite-hub" target="_blank" rel="noopener noreferrer">ePlus-DEV/muse-invite-hub</a> 二次开发</span>' +
    '      <span>独立社区项目 · 与 Meta / Muse 官方无隶属关系</span></div></footer>' +
    '  <button class="back-to-top" id="back-to-top" type="button" aria-label="返回顶部" title="返回顶部" hidden><i class="fa-solid fa-arrow-up" aria-hidden="true"></i><span>顶部</span></button>' +
    '\n</body>\n</html>\n';
}

export function renderDetailPage(item, options) {
  if (!item || !/^[A-Z0-9]{6}$/.test(item.code || "")) throw Error("Invalid detail entry");
  return detailHtml(item, options);
}
export function generateSitemap(items, origin = SITE_ORIGIN) {
  const base = origin.replace(/\/+$/, "");
  const paths = ["/", "/countries/", "/contributors/", ...items.filter(canIndexDetail).map(item => codePath(item.code))];
  const rows = paths.map(path => "  <url><loc>" + escapeHtml(base + path) + "</loc></url>").join("\n");
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows + "\n</urlset>\n";
}
export function generateSite(root, { origin = SITE_ORIGIN, basePath = "/", preview = false, lifecycle = null, contributors = null } = {}) {
  const items = JSON.parse(readFileSync(join(root, "data/invites.json"), "utf8"));
  const errors = validateCatalog(items);
  if (errors.length) throw Error("Invalid catalog for static pages: " + errors.join("; "));
  let created = 0;
  for (const item of items) {
    const folder = join(root, DETAIL_PATH, item.code);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "index.html"), renderDetailPage(item, { origin, basePath, preview, lifecycle }));
    created++;
  }
  writeContributors(root, contributors ?? {
    people: aggregate([], items, () => null, []), images: new Map(), updated: null, commitsAt: null
  }, preview);
  if (!preview) writeFileSync(join(root, "sitemap.xml"), generateSitemap(items, origin));
  return { created, indexed: items.filter(canIndexDetail).length };
}
