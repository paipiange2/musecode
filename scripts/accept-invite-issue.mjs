import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readCatalog, recordPath } from "./catalog.mjs";
import { validateCatalog } from "./validate.mjs";

const CODE_RE = /\b([A-Z0-9]{6})\b/g;

function sectionValue(body, headings) {
  const lines = String(body || "").split(/\r?\n/);
  let capture = false;
  const collected = [];
  for (const line of lines) {
    const h3 = /^###\s+(.+?)\s*$/.exec(line);
    if (h3) {
      if (capture) break;
      if (headings.some(h => h3[1].includes(h))) capture = true;
      continue;
    }
    if (capture) collected.push(line);
  }
  const value = collected.join("\n").trim();
  return /^_No response_$/i.test(value) ? "" : value;
}

export function extractInviteCodes(text) {
  const cleaned = String(text || "").toUpperCase();
  const found = [];
  const seen = new Set();
  for (const match of cleaned.matchAll(CODE_RE)) {
    const code = match[1];
    if (!seen.has(code)) {
      seen.add(code);
      found.push(code);
    }
  }
  return found.slice(0, 10);
}

export function parseIssueSubmission({ number, title, body, userLogin, userId, now = new Date() }) {
  const codeBlock = sectionValue(body, ["邀请码", "Invite code"]) || title || body || "";
  const codes = extractInviteCodes(codeBlock);
  const remainingRaw = sectionValue(body, ["剩余可用次数", "Remaining invites"]);
  const notesRaw = sectionValue(body, ["备注说明", "Notes"]);
  const socialRaw = sectionValue(body, ["公开来源链接", "Social post"]);

  const today = now.toISOString().slice(0, 10);
  const catalog = readCatalog();
  const existing = new Set(catalog.map(item => item.code.toUpperCase()));

  const added = [];
  const duplicates = [];
  const remainingParts = remainingRaw
    ? remainingRaw.split(/[,\s，]+/).map(s => s.trim()).filter(Boolean)
    : [];

  let validSocial = null;
  if (socialRaw && /^https:\/\//i.test(socialRaw.trim())) {
    try {
      const u = new URL(socialRaw.trim());
      if (["threads.com", "www.threads.com", "x.com", "www.x.com", "twitter.com", "www.twitter.com", "facebook.com", "www.facebook.com", "t.me", "www.t.me"].includes(u.hostname.toLowerCase())) {
        validSocial = u.href;
      }
    } catch { /* ignore invalid social url */ }
  }

  const safeLogin = typeof userLogin === "string" && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(userLogin)
    ? userLogin : null;
  const safeId = Number.isSafeInteger(userId) && userId > 0 ? userId : null;
  const noteText = notesRaw ? notesRaw.replace(/\s+/g, " ").slice(0, 180) : `由社区成员通过 Issue #${number} 分享。`;

  const nextCatalog = [...catalog];

  codes.forEach((code, idx) => {
    if (existing.has(code)) {
      duplicates.push(code);
      return;
    }
    const id = codes.length === 1
      ? `community-issue-${number}`
      : `community-issue-${number}-${code.toLowerCase()}`;
    const record = {
      id,
      code,
      status: "unverified",
      addedAt: today,
      note: noteText,
      feedbackIssueNumber: number
    };
    if (validSocial) {
      record.sourceUrl = validSocial;
    } else if (safeLogin) {
      record.submittedBy = safeLogin;
      if (safeId) record.submittedById = safeId;
    }
    const remStr = remainingParts[idx] ?? (codes.length === 1 ? remainingParts[0] : undefined);
    if (remStr !== undefined && /^\d{1,2}$/.test(remStr)) {
      const rem = Number(remStr);
      if (rem >= 0 && rem <= 30) {
        record.reportedRemaining = rem;
        record.usageReportedAt = today;
      }
    }
    const testCatalog = [...nextCatalog, record];
    const errors = validateCatalog(testCatalog);
    if (errors.length === 0) {
      existing.add(code);
      nextCatalog.push(record);
      added.push(record);
    }
  });

  return { added, duplicates, totalParsed: codes.length };
}

if (process.env.ISSUE_NUMBER) {
  const number = Number(process.env.ISSUE_NUMBER);
  const result = parseIssueSubmission({
    number,
    title: process.env.ISSUE_TITLE || "",
    body: process.env.ISSUE_BODY || "",
    userLogin: process.env.ISSUE_USER || "",
    userId: Number(process.env.ISSUE_USER_ID || 0)
  });

  for (const record of result.added) {
    const path = recordPath(record);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(record, null, 2) + "\n");
  }

  console.log(JSON.stringify({
    addedCodes: result.added.map(r => r.code),
    duplicates: result.duplicates,
    totalParsed: result.totalParsed
  }));
}
