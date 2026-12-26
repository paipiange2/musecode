/* 浏览器端目录辅助函数：收藏、复制记录、本地自定义提交码、相对时间与反馈弹窗。 */
(function (root, factory) {
  "use strict";
  const helpers = factory();
  if (typeof module === "object" && module.exports) module.exports = helpers;
  if (root) root.MuseDirectoryFeatures = helpers;
})(typeof window === "object" ? window : null, function () {
  "use strict";
  const STORAGE_KEY = "muse-invite-hub:saved-codes:v1";
  const COPIED_STORAGE_KEY = "muse-invite-hub:copied-codes:v1";
  const USER_CODES_KEY = "musecode:user-codes:v1";
  const REPO = "https://github.com/paipiange2/musecode";
  const CODE_PATTERN = /^[A-Z0-9]{6}$/;
  const MAX_SAVED = 200;
  const MAX_USER_CODES = 50;
  const MAX_INVITES_PER_CODE = 30;

  function museInviteUrl(code) {
    if (typeof code !== "string" || !CODE_PATTERN.test(code)) {
      throw Error("Invalid Muse invite code");
    }
    return "https://muse.ai/invite/" + encodeURIComponent(code);
  }

  function parseInviteInput(raw) {
    const tokens = String(raw || "")
      .toUpperCase()
      .split(/[\s,，、;|/\n\r]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const valid = [];
    const invalid = [];
    const seen = new Set();
    for (const token of tokens) {
      if (CODE_PATTERN.test(token)) {
        if (!seen.has(token)) {
          seen.add(token);
          valid.push(token);
        }
      } else {
        invalid.push(token);
      }
    }
    return { valid: valid.slice(0, 10), invalid };
  }

  function loadUserCodes(storage) {
    try {
      const raw = storage?.getItem(USER_CODES_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list
        .filter(item => item && typeof item.code === "string" && CODE_PATTERN.test(item.code))
        .slice(0, MAX_USER_CODES)
        .map(item => ({
          id: "local-" + item.code.toLowerCase(),
          code: item.code.toUpperCase(),
          status: "unverified",
          addedAt: typeof item.addedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.addedAt)
            ? item.addedAt : new Date().toISOString().slice(0, 10),
          note: typeof item.note === "string" ? item.note.slice(0, 180) : "本机手动输入添加",
          localSubmitted: true,
          ...(Number.isSafeInteger(item.reportedRemaining) && item.reportedRemaining >= 0 && item.reportedRemaining <= MAX_INVITES_PER_CODE
            ? {
                reportedRemaining: item.reportedRemaining,
                usageReportedAt: typeof item.usageReportedAt === "string" ? item.usageReportedAt : new Date().toISOString().slice(0, 10)
              }
            : {})
        }));
    } catch {
      return [];
    }
  }

  function saveUserCodes(storage, list) {
    try {
      storage?.setItem(USER_CODES_KEY, JSON.stringify(list.slice(0, MAX_USER_CODES)));
      return true;
    } catch {
      return false;
    }
  }

  function addUserCodes(storage, { codes, remaining = null, note = "" }) {
    const today = new Date().toISOString().slice(0, 10);
    const existing = loadUserCodes(storage);
    const map = new Map(existing.map(item => [item.code, item]));
    const cleanNote = String(note || "").trim().slice(0, 180);
    const validRemaining = Number.isSafeInteger(remaining) && remaining >= 0 && remaining <= MAX_INVITES_PER_CODE
      ? remaining : null;
    const added = [];
    for (const rawCode of codes) {
      const code = String(rawCode || "").trim().toUpperCase();
      if (!CODE_PATTERN.test(code)) continue;
      const entry = {
        id: "local-" + code.toLowerCase(),
        code,
        status: "unverified",
        addedAt: today,
        note: cleanNote || "本机手动输入添加（仅当前浏览器可见，提交到 GitHub 后全站共享）",
        localSubmitted: true,
        ...(validRemaining !== null ? { reportedRemaining: validRemaining, usageReportedAt: today } : {})
      };
      map.delete(code);
      added.push(entry);
    }
    const next = [...added, ...map.values()].slice(0, MAX_USER_CODES);
    const persisted = saveUserCodes(storage, next);
    return { list: next, added, persisted };
  }

  function removeUserCode(storage, code) {
    const target = String(code || "").toUpperCase();
    const next = loadUserCodes(storage).filter(item => item.code !== target);
    saveUserCodes(storage, next);
    return next;
  }

  function buildShareIssueUrl({ codes = [], remaining = null, note = "" } = {}) {
    const url = new URL(REPO + "/issues/new");
    url.searchParams.set("template", "share-code.yml");
    if (codes.length) {
      url.searchParams.set("title", "[Invite] " + codes.join(", "));
      url.searchParams.set("invite_code", codes.join(", "));
    }
    if (Number.isSafeInteger(remaining) && remaining >= 0 && remaining <= MAX_INVITES_PER_CODE) {
      url.searchParams.set("remaining", String(remaining));
    }
    if (note && String(note).trim()) {
      url.searchParams.set("notes", String(note).trim().slice(0, 180));
    }
    return url.href;
  }

  function tokenPotential(records) {
    const list = Array.isArray(records) ? records : [];
    let reportedCodes = 0;
    let remainingUses = 0;
    for (const item of list) {
      if (!item || typeof item.usageReportedAt !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(item.usageReportedAt)) continue;
      let remaining = null;
      if (Number.isSafeInteger(item.reportedRemaining) &&
          item.reportedRemaining >= 0 && item.reportedRemaining <= MAX_INVITES_PER_CODE) {
        remaining = item.reportedRemaining;
      } else if (Number.isSafeInteger(item.reportedCapacity) &&
          Number.isSafeInteger(item.reportedUses) &&
          item.reportedCapacity > 0 && item.reportedCapacity <= MAX_INVITES_PER_CODE &&
          item.reportedUses >= 0 && item.reportedUses <= item.reportedCapacity) {
        remaining = item.reportedCapacity - item.reportedUses;
      }
      if (remaining === null) continue;
      reportedCodes++;
      remainingUses += remaining;
    }
    return {
      reportedCodes,
      unknownCodes: list.length - reportedCodes,
      remainingUses,
      potentialBillions: remainingUses
    };
  }

  function parseSaved(raw) {
    try {
      const values = JSON.parse(raw);
      if (!Array.isArray(values)) return [];
      return [...new Set(values.filter(value =>
        typeof value === "string" && CODE_PATTERN.test(value)))].slice(0, MAX_SAVED);
    } catch {
      return [];
    }
  }

  function parseCopied(raw) {
    return parseSaved(raw);
  }

  function rememberCopiedCode(storage, code) {
    if (typeof code !== "string" || !CODE_PATTERN.test(code)) return null;
    try {
      const previouslyCopied = parseCopied(storage.getItem(COPIED_STORAGE_KEY));
      const next = [code, ...previouslyCopied.filter(value => value !== code)].slice(0, MAX_SAVED);
      storage.setItem(COPIED_STORAGE_KEY, JSON.stringify(next));
      return next;
    } catch {
      return null;
    }
  }

  function validInstant(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19);
  }

  function lifecycleTime(value, now = Date.now(), compact = false) {
    if (!validInstant(value)) return null;
    const ms = Date.parse(value), elapsed = Math.max(0, now - ms);
    const absolute = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "medium" }).format(ms);
    if (ms > now + 60000) return { text: absolute, title: absolute + "（本地时间）" };
    if (elapsed < 60000) return { text: "刚刚", title: absolute + "（本地时间）" };
    const units = [[604800000, "周"], [86400000, "天"], [3600000, "小时"], [60000, "分钟"]];
    if (elapsed >= 30 * 86400000) {
      return {
        text: new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(ms),
        title: absolute + "（本地时间）"
      };
    }
    const [size, unit] = units.find(([unitSize]) => elapsed >= unitSize);
    const count = Math.floor(elapsed / size);
    return { text: count + (compact ? unit : " " + unit) + "前", title: absolute + "（本地时间）" };
  }

  function refreshRelativeTimes(root, now = Date.now()) {
    for (const node of root?.querySelectorAll?.("time[data-lifecycle-time]") || []) {
      const formatted = lifecycleTime(node.getAttribute("datetime"), now, node.dataset.compact === "true");
      if (!formatted) continue;
      const text = (node.dataset.lifecycleLabel || "") + formatted.text;
      node.textContent = text;
      node.removeAttribute("title");
      node.dataset.tooltip = formatted.title;
      node.tabIndex = 0;
      node.setAttribute("aria-label", text + " — " + formatted.title);
    }
  }

  function listingTime(item) {
    const life = item?.lifecycle;
    if (validInstant(life?.mergedAt)) return { label: "收录于", value: life.mergedAt };
    if (validInstant(life?.integratedAt)) return { label: "添加于", value: life.integratedAt };
    if (validInstant(life?.submittedAt)) return { label: "提交于", value: life.submittedAt };
    return null;
  }

  function listingSortDate(item) {
    const submitted = item?.lifecycle?.submittedAt;
    return validInstant(submitted) && submitted.slice(0, 10) === item?.addedAt ? submitted : item?.addedAt || "";
  }

  function activityDate(item) {
    const dates = [item?.addedAt, item?.usageReportedAt, item?.checkedAt, validInstant(item?.lifecycle?.updatedAt) ? item.lifecycle.updatedAt : null]
      .filter(value => typeof value === "string" && (/^\d{4}-\d{2}-\d{2}$/.test(value) || validInstant(value)));
    return dates.sort().at(-1) || "";
  }

  function isReportedExhausted(item) {
    if (!item || typeof item.usageReportedAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(item.usageReportedAt)) return false;
    const date = new Date(item.usageReportedAt + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== item.usageReportedAt) return false;
    if (item.reportedRemaining !== undefined) {
      return item.reportedRemaining === 0 &&
        item.reportedCapacity === undefined && item.reportedUses === undefined;
    }
    return Number.isSafeInteger(item.reportedCapacity) &&
      item.reportedCapacity >= 1 && item.reportedCapacity <= MAX_INVITES_PER_CODE &&
      item.reportedUses === item.reportedCapacity;
  }

  function matchesAvailability(item, filter) {
    const exhausted = isReportedExhausted(item);
    return filter === "all" || (filter === "exhausted" ? exhausted : !exhausted);
  }

  function compareCodes(a, b, sort) {
    if (Boolean(a.localSubmitted) !== Boolean(b.localSubmitted)) return a.localSubmitted ? -1 : 1;
    const exhaustedA = isReportedExhausted(a), exhaustedB = isReportedExhausted(b);
    if (exhaustedA !== exhaustedB) return exhaustedA ? 1 : -1;
    if (!exhaustedA && Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
    if (sort === "code") return a.code.localeCompare(b.code);
    const aDate = sort === "updated" ? activityDate(a) : listingSortDate(a);
    const bDate = sort === "updated" ? activityDate(b) : listingSortDate(b);
    const first = sort === "oldest" ? aDate.localeCompare(bDate) : bDate.localeCompare(aDate);
    return first || (b.addedAt || "").localeCompare(a.addedAt || "") ||
      a.code.localeCompare(b.code);
  }

  const FEEDBACK_CHOICES = {
    worked: "亲测可用（已成功兑换）",
    failed: "无法兑换或已失效",
    other: "其他使用反馈",
    count: "码主汇报最新剩余次数"
  };

  function feedbackComment(code, outcome) {
    if (!CODE_PATTERN.test(code)) throw Error("Invalid public invite code");
    if (!Object.hasOwn(FEEDBACK_CHOICES, outcome)) throw Error("Invalid feedback option");
    if (outcome === "count") {
      return "邀请码：" + code + "\n更新类型：码主剩余次数汇报" +
        "\n剩余次数：[填写 0–30 的整数]";
    }
    return "邀请码：" + code + "\n兑换结果：" + FEEDBACK_CHOICES[outcome] +
      "\n尝试日期：[填写日期]\n补充说明：[填写非敏感说明]";
  }

  function quickFeedbackUrl(code, outcome, issueNumber) {
    if (!CODE_PATTERN.test(code)) throw Error("Invalid public invite code");
    if (!Object.hasOwn(FEEDBACK_CHOICES, outcome)) throw Error("Invalid feedback option");
    if (Number.isSafeInteger(issueNumber) && issueNumber > 0) {
      return REPO + "/issues/" + issueNumber + "#issuecomment-new";
    }
    if (outcome === "count") {
      return REPO + "/issues/new?template=update-count.yml&title=" +
        encodeURIComponent("[Count update] " + code) + "&invite_code=" + encodeURIComponent(code);
    }
    return REPO + "/issues/new?template=report-code.yml&title=" +
      encodeURIComponent("[Code feedback] " + code) + "&invite_code=" + encodeURIComponent(code);
  }

  function issueNumberFor(map, code) {
    if (!CODE_PATTERN.test(code)) return null;
    const value = map?.[code];
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  function prepareOwnerCountComment(text) {
    const match = /(?:Remaining invites|剩余次数)[:：]\s*(\d{1,2})/i.exec(text);
    if (!match) return { error: "请输入 Muse 页面显示的剩余次数（0–30 的整数）。" };
    const value = Number(match[1]);
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_INVITES_PER_CODE) {
      return { error: "剩余次数必须为 0 到 30 之间的整数。" };
    }
    return { text: text.trim() };
  }

  function ownerCountComment(code, remaining = "") {
    return feedbackComment(code, "count")
      .replace("[填写 0–30 的整数]", String(remaining).trim());
  }

  let feedbackDialogApi = null;
  function feedbackDialog() {
    if (feedbackDialogApi) return feedbackDialogApi;
    if (typeof document === "undefined" || typeof HTMLDialogElement === "undefined") return null;
    const dialog = document.createElement("dialog");
    dialog.className = "feedback-dialog";
    dialog.setAttribute("aria-labelledby", "feedback-dialog-title");
    dialog.setAttribute("aria-describedby", "feedback-dialog-help");
    const surface = document.createElement("div");
    surface.className = "feedback-dialog-body";
    const heading = document.createElement("h2");
    heading.id = "feedback-dialog-title";
    const help = document.createElement("p");
    help.id = "feedback-dialog-help";
    const label = document.createElement("label");
    label.setAttribute("for", "feedback-comment-text");
    const textarea = document.createElement("textarea");
    textarea.id = "feedback-comment-text";
    textarea.rows = 6;
    textarea.maxLength = 3000;
    const countFields = document.createElement("div");
    countFields.className = "feedback-count-fields";
    const remainingLabel = document.createElement("label");
    remainingLabel.setAttribute("for", "feedback-count-remaining");
    remainingLabel.textContent = "剩余可用次数（0–30）";
    const remainingHint = document.createElement("p");
    remainingHint.className = "feedback-count-hint";
    remainingHint.id = "feedback-count-hint";
    remainingHint.textContent = "请填写你在 Muse 邀请界面看到的剩余次数（0–30），此记录为静态快照而非实时余额。";
    const remainingInput = document.createElement("input");
    remainingInput.id = "feedback-count-remaining";
    remainingInput.type = "text";
    remainingInput.inputMode = "numeric";
    remainingInput.pattern = "[0-9]*";
    remainingInput.maxLength = 2;
    remainingInput.autocomplete = "off";
    remainingInput.placeholder = "例如：12";
    remainingInput.setAttribute("aria-describedby", "feedback-count-hint");
    countFields.append(remainingLabel, remainingHint, remainingInput);
    countFields.hidden = true;

    const commentEditor = document.createElement("details");
    commentEditor.className = "feedback-comment-editor";
    const commentSummary = document.createElement("summary");
    commentSummary.textContent = "预览或编辑反馈内容（可选）";
    commentEditor.append(commentSummary, label, textarea);

    let activeOutcome = "other";
    let activeCode = "";
    function refreshOwnerComment() {
      if (activeOutcome !== "count") return;
      textarea.value = ownerCountComment(activeCode, remainingInput.value);
      feedbackStatus.textContent = "";
    }
    remainingInput.addEventListener("input", refreshOwnerComment);

    const note = document.createElement("p");
    note.className = "feedback-dialog-note";
    const feedbackStatus = document.createElement("p");
    feedbackStatus.className = "feedback-dialog-status";
    feedbackStatus.setAttribute("role", "status");
    feedbackStatus.setAttribute("aria-live", "polite");
    const controls = document.createElement("div");
    controls.className = "feedback-dialog-actions";
    const copy = document.createElement("button");
    copy.className = "button button-primary";
    copy.type = "button";
    const open = document.createElement("a");
    open.className = "button button-outlined";
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    const close = document.createElement("button");
    close.className = "button button-outlined";
    close.type = "button";
    close.textContent = "关闭";
    controls.append(copy, open, close);
    surface.append(heading, help, countFields, commentEditor, note, feedbackStatus, controls);
    dialog.append(surface);
    document.body.append(dialog);
    let trigger = null;

    copy.addEventListener("click", async () => {
      let text = textarea.value.trim();
      if (activeOutcome === "count") {
        const prepared = prepareOwnerCountComment(text);
        if (prepared.error) {
          feedbackStatus.textContent = prepared.error;
          remainingInput.focus();
          return;
        }
        text = prepared.text;
        textarea.value = text;
      }
      if (!text) {
        feedbackStatus.textContent = "请先输入反馈内容再复制。";
        textarea.focus();
        return;
      }
      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch { /* fallback below */ }
      if (!copied) {
        commentEditor.open = true;
        textarea.focus();
        textarea.select();
        try {
          copied = typeof document.execCommand === "function" && document.execCommand("copy") === true;
        } catch { copied = false; }
      }
      feedbackStatus.textContent = copied
        ? "已复制反馈文本，请点击「前往 GitHub 提交」粘贴发送。"
        : "自动复制被浏览器拦截，请手动全选下方文本框复制。";
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      if (trigger?.isConnected) trigger.focus();
      trigger = null;
    });
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
    feedbackDialogApi = {
      open(code, outcome, issueNumber, opener) {
        if (!CODE_PATTERN.test(code) || !Object.hasOwn(FEEDBACK_CHOICES, outcome)) return false;
        const isCount = outcome === "count";
        heading.textContent = isCount ? "更新剩余次数 · " + code : "反馈邀请码 · " + code;
        activeOutcome = outcome;
        activeCode = code;
        countFields.hidden = !isCount;
        remainingInput.value = "";
        commentEditor.open = !isCount;
        copy.textContent = isCount ? "复制汇报内容" : "复制反馈内容";
        label.textContent = "准备好的 GitHub 反馈文本（可编辑）";
        help.textContent = isCount
          ? "输入 Muse 页面显示的剩余次数（0–30），系统会自动生成标准汇报文本，点击右侧按钮前往 GitHub 提交。"
          : "你可以先复制下方整理好的反馈文本，再点击前往 GitHub 表单提交。";
        note.textContent = "所有社区反馈均公开展示，请勿填写任何账号密码或隐私信息。";
        const date = new Date();
        const localDate = [date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, "0"),
          String(date.getDate()).padStart(2, "0")].join("-");
        textarea.value = isCount
          ? ownerCountComment(code)
          : feedbackComment(code, outcome).replace("[填写日期]", localDate);
        open.href = quickFeedbackUrl(code, outcome, issueNumber);
        open.textContent = Number.isSafeInteger(issueNumber) && issueNumber > 0
          ? "前往 Issue #" + issueNumber
          : "前往 GitHub 提交";
        feedbackStatus.textContent = "";
        trigger = opener || document.activeElement;
        if (dialog.open) dialog.close();
        dialog.showModal();
        if (isCount) remainingInput.focus();
        else textarea.focus();
        return true;
      }
    };
    return feedbackDialogApi;
  }

  function openFeedbackDialog(code, outcome, issueNumber, opener) {
    return feedbackDialog()?.open(code, outcome, issueNumber, opener) === true;
  }

  let tooltipApi = null;
  function enableTooltips() {
    if (tooltipApi) return tooltipApi;
    if (typeof document === "undefined") return null;
    const tip = document.createElement("div");
    tip.id = "muse-action-tooltip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.append(tip);
    let active = null;
    let oldDescription = null;
    let dismissTimer = null;
    let lastPointerWasTouch = false;

    function stopTimer() {
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    function hide() {
      stopTimer();
      if (active) {
        if (oldDescription === null) active.removeAttribute("aria-describedby");
        else active.setAttribute("aria-describedby", oldDescription);
      }
      active = null;
      oldDescription = null;
      tip.hidden = true;
    }
    function show(target) {
      if (!target || !target.isConnected || !target.dataset.tooltip) return hide();
      stopTimer();
      if (active !== target) {
        hide();
        active = target;
        oldDescription = target.getAttribute("aria-describedby");
        target.setAttribute("aria-describedby",
          (oldDescription ? oldDescription + " " : "") + tip.id);
      }
      tip.textContent = target.dataset.tooltip;
      tip.hidden = false;
      const rect = target.getBoundingClientRect();
      const bounds = tip.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const left = Math.max(10, Math.min(rect.left + rect.width / 2 - bounds.width / 2,
        viewportWidth - bounds.width - 10));
      let top = rect.top - bounds.height - 10;
      if (top < 8) top = rect.bottom + 10;
      if (top + bounds.height > viewportHeight - 8) {
        top = Math.max(8, rect.top - bounds.height - 10);
      }
      tip.style.left = Math.round(left) + "px";
      tip.style.top = Math.round(top) + "px";
    }
    function getTarget(event) {
      return event.target instanceof Element ? event.target.closest("[data-tooltip]") : null;
    }
    document.addEventListener("pointerover", event => {
      if (event.pointerType !== "touch") {
        lastPointerWasTouch = false;
        const target = getTarget(event);
        if (target) show(target);
      }
    });
    document.addEventListener("pointerout", event => {
      if (event.pointerType !== "touch" && active && !active.contains(event.relatedTarget)
        && !active.contains(document.activeElement)) hide();
    });
    document.addEventListener("focusin", event => {
      const target = getTarget(event);
      if (target) {
        show(target);
        if (lastPointerWasTouch) dismissTimer = window.setTimeout(hide, 2400);
      }
    });
    document.addEventListener("focusout", event => {
      if (active === event.target) hide();
    });
    document.addEventListener("pointerdown", event => {
      lastPointerWasTouch = event.pointerType === "touch";
      if (!lastPointerWasTouch) return;
      const target = getTarget(event);
      if (!target) return hide();
      show(target);
      dismissTimer = window.setTimeout(hide, 2400);
    });
    document.addEventListener("click", event => {
      if (getTarget(event)?.tagName === "A") hide();
    });
    document.addEventListener("keydown", event => {
      lastPointerWasTouch = false;
      if (event.key === "Escape") hide();
    });
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    window.addEventListener("resize", hide, { passive: true });
    tooltipApi = {
      show, hide,
      refresh() {
        if (active && active.isConnected) {
          show(active);
          if (lastPointerWasTouch) dismissTimer = window.setTimeout(hide, 2400);
        } else hide();
      }
    };
    return tooltipApi;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", enableTooltips, { once: true });
    } else {
      enableTooltips();
    }
  }

  return {
    STORAGE_KEY, COPIED_STORAGE_KEY, USER_CODES_KEY, MAX_SAVED, MAX_USER_CODES,
    CODE_PATTERN, REPO,
    parseInviteInput, loadUserCodes, saveUserCodes, addUserCodes, removeUserCode, buildShareIssueUrl,
    tokenPotential, parseSaved, parseCopied, rememberCopiedCode, museInviteUrl,
    activityDate, compareCodes, validInstant, lifecycleTime, refreshRelativeTimes,
    listingTime, isReportedExhausted, matchesAvailability, quickFeedbackUrl,
    feedbackComment, ownerCountComment, prepareOwnerCountComment, issueNumberFor,
    openFeedbackDialog, enableTooltips
  };
});
