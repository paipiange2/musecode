(() => {
  "use strict";
  const features = window.MuseDirectoryFeatures;
  if (!features) throw Error("Missing directory helpers");
  const MAX_INVITES_PER_CODE = 30;
  const STATUS = {
    "reported-working": { label: "社区反馈可用", description: "社区成员反馈该码可用，非 Muse 官方实时核验。" },
    "unverified": { label: "待验证", description: "社区分享收录，尚未确认兑换反馈。" },
    "reported-not-working": { label: "社区反馈失效", description: "社区成员反馈兑换异常或失效。" }
  };
  const grid = document.getElementById("code-grid");
  const searchInput = document.getElementById("code-search");
  const sortTrigger = document.getElementById("sort-trigger");
  const sortMenu = document.getElementById("sort-menu");
  const sortCurrent = document.getElementById("sort-current");
  const sortOptions = [...sortMenu.querySelectorAll(".sort-option")];
  let sortValue = "newest";
  const sourceFilters = [...document.querySelectorAll(".source-filter, .saved-filter")];
  const savedFilter = document.getElementById("saved-filter");
  const savedCount = document.getElementById("saved-count");
  let sourceFilter = "all";
  let availabilityFilter = "not-exhausted";
  const availabilityFilters = [...document.querySelectorAll(".availability-filter")];
  const resultCount = document.getElementById("result-count");
  const more = document.getElementById("directory-more");
  const moreButton = document.getElementById("load-more-codes");
  const empty = document.getElementById("empty-state");
  const announcer = document.getElementById("live-message");
  const DEFAULT_PAGE_SIZE = 12;
  const PAGE_SIZES = [12, 24, 48, 96];
  const validPageSize = value => PAGE_SIZES.find(size => value === size || value === String(size)) ?? DEFAULT_PAGE_SIZE;
  let pageSize = DEFAULT_PAGE_SIZE;
  let displayLimit = pageSize;
  let remoteCodes = [];
  let codes = [];
  let loadFailed = false;
  let codeIssueMap = {};
  let feedbackCounts = null;
  let quotaUpdateBaselines = {};

  function mergeUserAndRemoteCodes() {
    const localList = features.loadUserCodes(window.localStorage);
    const localSet = new Set(localList.map(item => item.code));
    codes = [...localList, ...remoteCodes.filter(item => !localSet.has(item.code))];
  }

  function feedbackIssue(code, outcome = "other") {
    const number = features.issueNumberFor(codeIssueMap, code);
    return features.quickFeedbackUrl(code, outcome, number);
  }
  function prepareFeedback(event, item, outcome) {
    const number = features.issueNumberFor(codeIssueMap, item.code);
    if (features.openFeedbackDialog(item.code, outcome, number, event.currentTarget)) {
      event.preventDefault();
    }
  }
  function readSavedCodes() {
    try {
      return new Set(features.parseSaved(window.localStorage.getItem(features.STORAGE_KEY)));
    } catch {
      return new Set();
    }
  }
  let savedCodes = readSavedCodes();

  function readCopiedCodes() {
    try {
      return new Set(features.parseCopied(window.localStorage.getItem(features.COPIED_STORAGE_KEY)));
    } catch {
      return new Set();
    }
  }
  let copiedCodes = readCopiedCodes();

  function updateCopiedCard(card) {
    const code = card.dataset.code;
    const copied = copiedCodes.has(code);
    card.classList.toggle("code-card-copied", copied);
    const button = card.querySelector(".card-copy");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    button.dataset.copied = String(copied);
    button.dataset.tooltip = copied
      ? "已在本机复制过，可再次点击复制。复制不代表已完成 Muse 兑换。"
      : "一键复制此邀请码，复制不会消耗官方名额。";
    button.setAttribute("aria-label", (copied ? "再次复制邀请码 " : "复制邀请码 ") + code);
    const label = copied ? " 已复制" : " 复制邀请码";
    button.replaceChildren(icon(copied ? "fa-solid fa-check" : "fa-regular fa-copy"),
      document.createTextNode(label));
  }
  function syncCopiedCards() {
    grid.querySelectorAll(".code-card").forEach(updateCopiedCard);
  }

  function updateSaveButton(button) {
    const code = button.dataset.code;
    const saved = savedCodes.has(code);
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", (saved ? "取消收藏邀请码 " : "收藏邀请码 ") + code);
    button.dataset.tooltip = saved
      ? "从当前浏览器收藏夹移除。"
      : "收藏到当前浏览器（本地保存，无需登录）。";
    features.enableTooltips()?.refresh();
    button.replaceChildren(icon(saved ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark"));
  }
  function syncSavedUi() {
    savedCount.textContent = String(codes.filter(item => savedCodes.has(item.code)).length);
    grid.querySelectorAll(".card-save").forEach(updateSaveButton);
  }
  function toggleSaved(code) {
    if (savedCodes.has(code)) savedCodes.delete(code);
    else if (savedCodes.size < features.MAX_SAVED) savedCodes.add(code);
    else {
      announcer.textContent = "已达到最大收藏数量上限。";
      return;
    }
    try {
      window.localStorage.setItem(features.STORAGE_KEY, JSON.stringify([...savedCodes]));
    } catch {}
    syncSavedUi();
    if (sourceFilter === "saved") {
      render(true);
      savedFilter.focus();
    }
    announcer.textContent = code + (savedCodes.has(code) ? " 已收藏。" : " 已取消收藏。");
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function icon(className) {
    const node = el("i", className);
    node.setAttribute("aria-hidden", "true");
    return node;
  }
  function formatDate(date) {
    if (!date) return "日期未知";
    const parsed = new Date(date + "T00:00:00Z");
    if (Number.isNaN(parsed.getTime())) return "日期未知";
    return parsed.toLocaleDateString("zh-CN", {
      year: "numeric", month: "short", day: "numeric", timeZone: "UTC"
    });
  }
  function reportedRemaining(item) {
    if (!item) return null;
    const projection = item.quotaDisplay;
    if (projection && Number.isSafeInteger(projection.capacity) &&
        projection.capacity >= 1 && projection.capacity <= MAX_INVITES_PER_CODE &&
        Number.isSafeInteger(projection.remaining) &&
        projection.remaining >= 0 && projection.remaining <= projection.capacity &&
        ["default", "reported", "reported-remaining"].includes(projection.basis)) {
      return {
        remaining: projection.remaining, total: projection.capacity,
        used: projection.capacity - projection.remaining,
        date: projection.reportedAt ? formatDate(projection.reportedAt) : null,
        basis: projection.basis
      };
    }
    if (typeof item.usageReportedAt !== "string") {
      if (["reportedRemaining", "reportedCapacity", "reportedUses"].some(key => item[key] !== undefined)) return null;
      return { remaining: MAX_INVITES_PER_CODE, total: MAX_INVITES_PER_CODE, used: 0, date: null, basis: "default" };
    }
    const date = formatDate(item.usageReportedAt);
    if (Number.isSafeInteger(item.reportedRemaining) &&
        item.reportedRemaining >= 0 && item.reportedRemaining <= MAX_INVITES_PER_CODE &&
        item.reportedCapacity === undefined && item.reportedUses === undefined) {
      return {
        remaining: item.reportedRemaining, total: MAX_INVITES_PER_CODE,
        used: MAX_INVITES_PER_CODE - item.reportedRemaining, date, basis: "reported-remaining"
      };
    }
    if (!Number.isSafeInteger(item.reportedCapacity) ||
        !Number.isSafeInteger(item.reportedUses) ||
        item.reportedCapacity < 1 || item.reportedCapacity > MAX_INVITES_PER_CODE ||
        item.reportedUses < 0 || item.reportedUses > item.reportedCapacity) return null;
    return {
      remaining: item.reportedCapacity - item.reportedUses,
      total: item.reportedCapacity, used: item.reportedUses, date, basis: "reported"
    };
  }

  const statAnimations = new WeakMap();
  function setStat(id, value, format = n => Math.round(n).toLocaleString("zh-CN")) {
    const target = document.getElementById(id);
    if (!target) return;
    const previous = statAnimations.get(target);
    if (previous && previous.end === value && typeof value === "number") return;
    if (previous) {
      cancelAnimationFrame(previous.frame);
      previous.observer?.disconnect();
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      statAnimations.delete(target);
      target.textContent = value;
      return;
    }
    const state = { end: value, current: previous?.current ?? 0, frame: 0 };
    statAnimations.set(target, state);
    target.style.fontVariantNumeric = "tabular-nums";
    const finish = () => {
      state.current = value;
      target.textContent = format(value);
    };
    const start = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      const from = state.current;
      let started;
      const tick = time => {
        if (statAnimations.get(target) !== state) return;
        started ??= time;
        const progress = Math.min(1, (time - started) / 1200);
        state.current = from + (value - from) * (1 - Math.pow(1 - progress, 3));
        target.textContent = format(state.current);
        if (progress < 1) state.frame = requestAnimationFrame(tick);
        else finish();
      };
      state.frame = requestAnimationFrame(tick);
    };
    finish();
    state.current = previous?.current ?? 0;
    if ("IntersectionObserver" in window && !previous) {
      state.observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        state.observer.disconnect();
        if (statAnimations.get(target) === state) start();
      });
      state.observer.observe(target);
    } else start();
  }

  function updateStats() {
    if (loadFailed && codes.length === 0) {
      ["stat-total", "stat-contributors", "stat-weekly", "stat-tokens"].forEach(id => setStat(id, "—"));
      setStat("stat-token-context", "码池数据加载失败，暂无法计算潜在词元额度。");
      return;
    }
    const contributors = new Set(codes.map(c => {
      if (c.localSubmitted) return "local:me";
      const origin = sourceInfo(c);
      return origin.handle ? origin.platform.toLowerCase() + ":" + origin.handle.toLowerCase() : null;
    }).filter(Boolean));
    setStat("stat-total", codes.length);
    setStat("stat-contributors", contributors.size);
    const potential = features.tokenPotential(codes);
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    const firstDay = new Date(now - 6 * 86400000).toISOString().slice(0, 10);
    setStat("stat-weekly", codes.filter(({ addedAt }) => addedAt >= firstDay && addedAt <= today).length);
    setStat("stat-tokens", potential.reportedCodes ? potential.potentialBillions : "—",
      n => potential.potentialBillions >= 1000 ? (n / 1000).toFixed(2) + " 万亿" : Math.round(n).toLocaleString("zh-CN") + "0 亿");
    setStat("stat-token-context", potential.reportedCodes
      ? "基于 " + potential.reportedCodes.toLocaleString("zh-CN") + " 个已汇报邀请码共 " +
        potential.remainingUses.toLocaleString("zh-CN") + " 次剩余名额估算；另有 " +
        potential.unknownCodes.toLocaleString("zh-CN") + " 个邀请码未汇报余额（卡片上的 30/30 为默认参考估算，不计入总额）。"
      : "当前暂无带汇报日期的剩余名额记录。");
  }

  function fallbackCopy(value) {
    const input = el("textarea");
    input.value = value;
    input.readOnly = true;
    input.style.position = "fixed";
    input.style.left = "-9999px";
    document.body.append(input);
    input.select();
    const copied = document.execCommand("copy");
    input.remove();
    return copied;
  }

  async function copyCode(value, button, isCurrent = () => true) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else if (!fallbackCopy(value)) {
        throw Error("Copy failed");
      }
      let stored = null;
      try {
        stored = features.rememberCopiedCode(window.localStorage, value);
      } catch {}
      if (stored) copiedCodes = new Set(stored);
      else copiedCodes.add(value);
      button.dataset.copyConfirmed = "true";
      window.dispatchEvent?.(new CustomEvent("muse:code-copied"));
      syncCopiedCards();
      if (isCurrent()) button.replaceChildren(icon("fa-solid fa-check"), document.createTextNode(" 已复制!"));
      announcer.textContent = "已复制邀请码 " + value + "。";
    } catch {
      if (isCurrent()) button.replaceChildren(icon("fa-solid fa-xmark"), document.createTextNode(" 复制失败"));
      announcer.textContent = "自动复制失败，请进入详情页手动选中复制。";
    }
    window.setTimeout(() => {
      delete button.dataset.copyConfirmed;
      if (button.isConnected && isCurrent()) {
        const card = button.closest(".code-card");
        if (card) updateCopiedCard(card);
      }
    }, 2200);
  }

  function socialSource(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return null;
      const host = url.hostname.toLowerCase(), path = url.pathname;
      const facebookHost = ["facebook.com", "www.facebook.com", "m.facebook.com", "mbasic.facebook.com", "web.facebook.com", "fb.com", "www.fb.com", "fb.watch"].includes(host);
      if (!facebookHost && (url.search || url.hash)) return null;
      let found, platform, key, iconName, group = false;
      if (["threads.com", "www.threads.com"].includes(host)) {
        found = /^\/@([A-Za-z0-9_.]{1,30})(?:\/post\/[A-Za-z0-9_-]+)?\/?$/.exec(path);
        [platform, key, iconName] = ["Threads", "threads", "fa-brands fa-threads"];
      } else if (["x.com", "www.x.com", "twitter.com", "www.twitter.com"].includes(host)) {
        found = /^\/([A-Za-z0-9_]{1,15})(?:\/status\/[0-9]{5,25})?\/?$/.exec(path);
        if (found && ["i", "home", "search", "explore", "intent", "share", "settings", "messages"].includes(found[1].toLowerCase())) return null;
        [platform, key, iconName] = ["X (Twitter)", "x", "fa-brands fa-x-twitter"];
      } else if (["t.me", "www.t.me"].includes(host)) {
        found = /^\/([A-Za-z][A-Za-z0-9_]{4,31})(?:\/[1-9][0-9]{0,18})?\/?$/.exec(path);
        if (found && ["share", "joinchat", "login", "addstickers", "proxy", "socks", "addemoji"].includes(found[1].toLowerCase())) return null;
        [platform, key, iconName] = ["Telegram", "telegram", "fa-brands fa-telegram"];
      } else if (facebookHost) {
        if (url.username || url.password || url.port) return null;
        found = /^\/groups\/([A-Za-z0-9][A-Za-z0-9._-]{0,79})(?:\/(?:posts|permalink)\/[^/]+)?\/?$/.exec(path);
        group = Boolean(found);
        if (!group) {
          found = /^\/([A-Za-z0-9.]{2,50})\/posts\/[A-Za-z0-9_-]{4,120}\/?$/.exec(path);
        }
        [platform, key, iconName] = ["Facebook", "facebook", "fa-brands fa-facebook-f"];
        if (!found) return { platform, key, handle: null, url: url.href, icon: iconName, group: false };
      }
      return found ? { platform, key, handle: found[1], url: url.href, icon: iconName, group } : null;
    } catch { return null; }
  }

  function sourceInfo(item) {
    if (item.localSubmitted) {
      return { platform: "本机添加", key: "local", handle: "我提交的", url: null, icon: "fa-solid fa-user-pen" };
    }
    return socialSource(item.sourceUrl) || {
      platform: "GitHub", key: "github", handle: item.submittedBy || null,
      url: item.submittedBy ? "https://github.com/" + encodeURIComponent(item.submittedBy) : null,
      icon: "fa-brands fa-github"
    };
  }

  function createCard(item) {
    const status = STATUS[item.status] || STATUS.unverified;
    const exhausted = features.isReportedExhausted(item);
    const featured = item.featured === true && !exhausted;
    const ownerConfirmed = item.ownerConfirmed === true;
    const isLocal = item.localSubmitted === true;
    const card = el("article", (featured || isLocal) ? "code-card code-card-featured" : "code-card");
    card.dataset.code = item.code;
    if (exhausted) card.classList.add("code-card-exhausted");
    const head = el("div", "card-topline");
    const name = el("h3", "code-value");
    if (isLocal) {
      name.textContent = item.code;
    } else {
      const codeLink = el("a", "code-link", item.code);
      codeLink.href = "./codes/" + encodeURIComponent(item.code) + "/";
      codeLink.setAttribute("aria-label", "查看邀请码 " + item.code + " 详情");
      name.append(codeLink);
    }
    const badge = el("span", "status-badge " +
      (isLocal ? "status-local-mine" :
        ownerConfirmed ? "status-owner-verified" :
          featured ? "status-featured" : "status-" + item.status),
      isLocal ? "我提交的" : ownerConfirmed ? "已认证码主" : featured ? "站长置顶" : status.label);
    badge.title = isLocal
      ? "你刚刚在本机手动输入的邀请码，仅保存在当前浏览器；可点击上方按钮提交到 GitHub 全站共享。"
      : ownerConfirmed ? "已核实归属，兑换有效性仍以 Muse 官方为准。" : status.description;
    if (ownerConfirmed) badge.prepend(icon("fa-solid fa-circle-check"));
    if (isLocal) badge.prepend(icon("fa-solid fa-sparkles"));

    const statusRow = el("div", "card-status-row");
    const headActions = el("div", "card-head-actions");
    if (isLocal) {
      const removeBtn = el("button", "card-remove-local");
      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", "删除本机提交的邀请码 " + item.code);
      removeBtn.dataset.tooltip = "从本机码池删除这条邀请码";
      removeBtn.append(icon("fa-solid fa-trash-can"));
      removeBtn.addEventListener("click", () => {
        features.removeUserCode(window.localStorage, item.code);
        mergeUserAndRemoteCodes();
        updateStats();
        syncSavedUi();
        render();
        announcer.textContent = "已删除本机邀请码 " + item.code + "。";
      });
      headActions.append(removeBtn);
    }
    const saveButton = el("button", "card-save");
    saveButton.type = "button";
    saveButton.dataset.code = item.code;
    updateSaveButton(saveButton);
    saveButton.addEventListener("click", () => toggleSaved(item.code));
    headActions.append(saveButton);
    statusRow.append(badge, headActions);
    head.append(name);

    const contributor = el("div", "card-contributor");
    const source = sourceInfo(item);
    const sourceTag = el("span", "card-source" + (source.key === "github" ? "" : " card-source-" + source.key));
    sourceTag.append(icon(source.icon), document.createTextNode(" " + source.platform));
    contributor.append(sourceTag);
    if (source.url) {
      const author = el("a", "card-author", source.handle ? (source.group ? "群组：" : "@") + source.handle : "公开来源");
      author.href = source.url;
      author.rel = "noopener noreferrer";
      author.target = "_blank";
      contributor.append(author);
    } else {
      contributor.append(el("span", "card-author", source.handle || "社区贡献者"));
    }

    const info = el("div", "card-facts");
    const remaining = reportedRemaining(item);
    const amount = el("p", "card-availability");
    const availability = exhausted ? "剩余 0 次 · 已用尽" : remaining
      ? remaining.remaining.toLocaleString("zh-CN") +
        (remaining.total === null ? "" : " / " + remaining.total.toLocaleString("zh-CN")) +
        (remaining.basis === "default"
          ? " · 默认估算（未汇报）"
          : remaining.basis === "reported-remaining"
            ? " · 汇报剩余（按 30 上限）"
            : " · 码主汇报")
      : "暂无汇报";
    amount.title = remaining
      ? remaining.basis === "default"
        ? "默认展示 30/30 参考上限，暂无码主最新汇报。"
        : "于 " + remaining.date + " 汇报（非官方实时余额）。"
      : "暂无完整次数汇报。";
    amount.append(icon("fa-solid fa-chart-simple"));
    amount.append(document.createTextNode(" 剩余次数：" + availability));
    info.append(amount);
    if (remaining?.date && remaining.basis === "reported") {
      const meter = el("progress", "invite-meter");
      meter.max = remaining.total;
      meter.value = remaining.remaining;
      meter.setAttribute("aria-hidden", "true");
      info.append(meter);
    }

    const date = el("p", "card-date");
    date.append(icon("fa-regular fa-clock"));
    const line = el("span", "card-date-text");
    const listing = features.listingTime(item);
    if (listing) {
      const time = el("time");
      time.setAttribute("datetime", listing.value);
      time.dataset.lifecycleTime = "";
      const formatted = features.lifecycleTime(listing.value, Date.now(), false);
      time.dataset.lifecycleLabel = " " + listing.label + " ";
      time.textContent = time.dataset.lifecycleLabel + formatted.text;
      time.dataset.tooltip = formatted.title;
      time.tabIndex = 0;
      line.append(time);
    } else {
      const listed = el("span");
      const listedDate = formatDate(item.addedAt);
      listed.textContent = " 收录日期：" + listedDate;
      listed.dataset.tooltip = "目录收录日期：" + listedDate;
      listed.tabIndex = 0;
      line.append(listed);
    }
    date.append(line);
    info.append(date);

    const actions = el("div", "card-actions");
    const copy = el("button", "card-copy");
    copy.type = "button";
    copy.dataset.tooltip = "一键复制此邀请码，复制不会消耗官方名额。";
    copy.setAttribute("aria-label", "复制邀请码 " + item.code);
    copy.append(icon("fa-regular fa-copy"), document.createTextNode(" 复制邀请码"));
    if (!exhausted) copy.addEventListener("click", () => copyCode(item.code, copy));

    const openInvite = el("a", "card-open-invite");
    openInvite.href = features.museInviteUrl(item.code);
    openInvite.target = "_blank";
    openInvite.rel = "noopener noreferrer";
    openInvite.dataset.tooltip = "直接跳转 Muse 官方兑换链接。";
    openInvite.setAttribute("aria-label", "前往 Muse 兑换邀请码 " + item.code);
    openInvite.append(icon("fa-solid fa-arrow-up-right-from-square"), document.createTextNode(" 去兑换"));

    const primaryActions = el("div", "card-primary-actions");
    if (exhausted) {
      openInvite.removeAttribute("href");
      openInvite.setAttribute("role", "link");
      openInvite.tabIndex = 0;
      for (const action of [copy, openInvite]) {
        action.setAttribute("aria-disabled", "true");
        action.dataset.tooltip = "最近一次汇报剩余 0 次，请尝试其他邀请码。";
        action.title = action.dataset.tooltip;
      }
    }
    primaryActions.append(copy, openInvite);

    const subActions = el("div", "card-subactions");
    if (isLocal) {
      const pushLink = el("a", "card-utility-link");
      pushLink.href = features.buildShareIssueUrl({
        codes: [item.code],
        remaining: Number.isSafeInteger(item.reportedRemaining) ? item.reportedRemaining : null,
        note: item.note
      });
      pushLink.target = "_blank";
      pushLink.rel = "noopener noreferrer";
      pushLink.dataset.tooltip = "把这条本机邀请码提交到 GitHub 全站共享池";
      pushLink.setAttribute("aria-label", "提交 " + item.code + " 到 GitHub 全站共享池");
      pushLink.append(icon("fa-brands fa-github"));
      subActions.append(pushLink);
    } else {
      const details = el("a", "card-utility-link card-detail-link");
      details.dataset.tooltip = "查看来源、汇报日期与完整详情。";
      details.setAttribute("aria-label", "查看邀请码 " + item.code + " 详情");
      details.href = "./codes/" + encodeURIComponent(item.code) + "/";
      details.append(icon("fa-solid fa-circle-info"));
      const report = el("a", "card-utility-link card-feedback-link");
      report.setAttribute("aria-label", "反馈邀请码 " + item.code + " 状态");
      report.append(icon("fa-regular fa-comment-dots"));
      report.dataset.tooltip = "在 GitHub 上反馈此邀请码的使用情况。";
      report.href = feedbackIssue(item.code);
      report.addEventListener("click", event => prepareFeedback(event, item, "other"));
      report.target = "_blank";
      report.rel = "noopener noreferrer";
      subActions.append(details, report);

      const countLink = el("a", "card-utility-link card-count-link");
      countLink.setAttribute("aria-label", "更新邀请码 " + item.code + " 剩余次数");
      countLink.append(icon("fa-solid fa-arrow-rotate-right"));
      const tracked = Number.isSafeInteger(item.quotaUpdateCount) && item.quotaUpdateCount > 0 ? item.quotaUpdateCount : 0;
      const baseline = Number.isSafeInteger(quotaUpdateBaselines[item.code]) && quotaUpdateBaselines[item.code] > 0 ? quotaUpdateBaselines[item.code] : 0;
      const updates = tracked + baseline;
      if (updates > 0) {
        const counter = el("span", "card-count-updates", updates > 99 ? "99+" : String(updates));
        counter.setAttribute("aria-hidden", "true");
        countLink.append(counter);
      }
      countLink.href = feedbackIssue(item.code, "count");
      countLink.target = "_blank";
      countLink.rel = "noopener noreferrer";
      countLink.dataset.tooltip = "码主汇报最新剩余次数（0–30）。";
      countLink.addEventListener("click", event => prepareFeedback(event, item, "count"));
      subActions.append(countLink);
    }

    const quickFeedback = el("div", "card-feedback-actions");
    quickFeedback.setAttribute("role", "group");
    quickFeedback.setAttribute("aria-label", "反馈邀请码是否有效");
    for (const [outcome, text, iconName] of [
      ["worked", "亲测有效", "fa-regular fa-thumbs-up"],
      ["failed", "无法使用", "fa-regular fa-thumbs-down"]
    ]) {
      const link = el("a", "card-quick-feedback card-quick-" + outcome);
      link.href = feedbackIssue(item.code, outcome);
      if (!exhausted) link.addEventListener("click", event => prepareFeedback(event, item, outcome));
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.dataset.tooltip = outcome === "worked" ? "反馈该邀请码亲测可用。" : "反馈该邀请码已失效或无法兑换。";
      link.setAttribute("aria-label", text + " — " + item.code);
      link.append(icon(iconName));
      const summary = feedbackCounts?.[item.code];
      const total = summary?.[outcome];
      if (Number.isSafeInteger(total) && total >= 0) {
        const counter = el("span", "card-feedback-count", total > 999 ? "999+" : String(total));
        counter.setAttribute("aria-hidden", "true");
        link.append(counter);
        link.classList.add("has-count");
      }
      if (exhausted) {
        link.removeAttribute("href");
        link.setAttribute("role", "link");
        link.tabIndex = 0;
        link.setAttribute("aria-disabled", "true");
      }
      quickFeedback.append(link);
    }
    const utilityBar = el("div", "card-utility-bar");
    utilityBar.append(quickFeedback, subActions);
    actions.append(primaryActions, utilityBar);
    card.append(statusRow, head, contributor, info, actions);
    updateCopiedCard(card);
    return card;
  }

  // 随机抽码票据组件
  const hero = document.querySelector?.(".hero");
  const ticket = el("div", "invite-ticket");
  const face = el("div", "ticket-face");
  const serial = el("a", "ticket-code");
  const serialVisual = el("span", "ticket-code-visual");
  serialVisual.setAttribute("aria-hidden", "true");
  const serialGlyphs = Array.from({ length: 6 }, () => el("span", "ticket-code-glyph"));
  serialVisual.append(...serialGlyphs);
  serial.append(serialVisual);
  const caption = el("p", "ticket-caption");
  const stub = el("div", "ticket-stub");
  const ticketCopy = el("button", "ticket-copy");
  ticketCopy.type = "button";
  ticketCopy.append(icon("fa-regular fa-copy"), document.createTextNode(" 复制邀请码"));
  const shuffle = el("button", "ticket-next", "换一个 ");
  shuffle.type = "button";
  shuffle.setAttribute("aria-label", "随机换一个邀请码");
  shuffle.append(icon("fa-solid fa-shuffle"));
  face.append(el("span", "ticket-brand", "✦  Muse  /  社区邀请票据"), serial, caption);
  stub.append(el("span", "ticket-barcode", "Muse 邀请码"), ticketCopy, shuffle);
  ticket.append(face, stub);
  ticket.hidden = true;
  hero?.append(ticket);
  let pool = [];
  let current = -1;
  let ticketCopyRevision = 0;
  let ticketCopyTimer = null;
  let ticketCopyHasFeedback = false;
  let displayedTicketCode = "";
  let ticketScrambling = false;
  let ticketScrambleTimer = null;
  const ticketHistoryKey = "muse.ticket.seen.v1";
  const seenTickets = new Set();
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(ticketHistoryKey));
    if (Array.isArray(stored)) {
      for (const code of stored) if (typeof code === "string" && /^[A-Z0-9]{6}$/.test(code)) seenTickets.add(code);
    }
  } catch {}

  function rememberTicket(code) {
    if (seenTickets.has(code)) return;
    seenTickets.add(code);
    try { window.sessionStorage.setItem(ticketHistoryKey, JSON.stringify([...seenTickets])); } catch {}
  }

  function resetTicketCopy() {
    ticketCopyRevision++;
    if (ticketCopyTimer !== null) window.clearTimeout(ticketCopyTimer);
    ticketCopyTimer = null;
    if (ticketCopyHasFeedback) {
      ticketCopy.replaceChildren(icon("fa-regular fa-copy"), document.createTextNode(" 复制邀请码"));
      ticketCopyHasFeedback = false;
    }
  }

  ticketCopy.addEventListener("click", async () => {
    const item = pool[current];
    if (!item || ticket.hidden || ticketScrambling) return;
    const revision = ++ticketCopyRevision;
    if (ticketCopyTimer !== null) window.clearTimeout(ticketCopyTimer);
    ticketCopyTimer = null;
    const isCurrent = () => ticketCopyRevision === revision && !ticket.hidden && !ticketScrambling && pool[current]?.code === item.code;
    await copyCode(item.code, ticketCopy, isCurrent);
    if (!isCurrent()) return;
    ticketCopyHasFeedback = true;
    ticketCopyTimer = window.setTimeout(() => {
      if (isCurrent()) resetTicketCopy();
    }, 2200);
  });

  function paintTicketCode(code) {
    for (let i = 0; i < serialGlyphs.length; i++) {
      const glyph = code[i] || "";
      if (serialGlyphs[i].textContent !== glyph) serialGlyphs[i].textContent = glyph;
    }
  }

  function finishTicketScramble() {
    if (ticketScrambleTimer !== null) window.clearTimeout(ticketScrambleTimer);
    ticketScrambleTimer = null;
    ticketScrambling = false;
    ticketCopy.disabled = false;
    shuffle.removeAttribute("aria-disabled");
    serial.removeAttribute("aria-disabled");
    serial.classList.remove("is-scrambling");
    face.removeAttribute("aria-busy");
  }

  function showTicket(index) {
    const item = pool[index];
    current = index;
    rememberTicket(item.code);
    const quota = reportedRemaining(item);
    const source = sourceInfo(item);
    if (displayedTicketCode !== item.code) resetTicketCopy();
    displayedTicketCode = item.code;
    paintTicketCode(item.code);
    if (item.localSubmitted) serial.removeAttribute("href");
    else serial.setAttribute("href", "./codes/" + encodeURIComponent(item.code) + "/");
    serial.setAttribute("aria-label", "邀请码 " + item.code);
    const balance = quota?.date && quota.basis !== "default"
      ? "剩余 " + quota.remaining + (quota.basis === "reported-remaining" ? "" : " / " + quota.total) +
        " · 汇报于 " + quota.date
      : "剩余次数未知（默认估算）";
    const description = balance + (source.handle ? " · 来自 " + (item.localSubmitted ? source.handle : "@" + source.handle) : "");
    if (caption.textContent !== description) caption.textContent = description;
    shuffle.hidden = pool.length < 2;
  }

  shuffle.addEventListener("click", () => {
    if (pool.length < 2 || ticketScrambling) return;
    const currentCode = pool[current]?.code;
    const alternatives = pool.map((item, index) => ({ item, index })).filter(({ item }) => item.code !== currentCode);
    const unseen = alternatives.filter(({ item }) => !seenTickets.has(item.code));
    const restart = unseen.length === 0;
    const candidates = restart ? alternatives : unseen;
    if (!candidates.length) return;
    const next = candidates[Math.floor(Math.random() * candidates.length)].index;
    const settle = () => {
      if (restart) {
        for (const item of pool) seenTickets.delete(item.code);
        if (currentCode) seenTickets.add(currentCode);
      }
      showTicket(next);
      finishTicketScramble();
      announcer.textContent = "已抽取新邀请码：" + pool[next].code;
    };
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      settle();
      return;
    }
    const target = pool[next].code;
    resetTicketCopy();
    ticketScrambling = true;
    ticketCopy.disabled = true;
    shuffle.setAttribute("aria-disabled", "true");
    face.setAttribute("aria-busy", "true");
    serial.removeAttribute("href");
    serial.setAttribute("aria-disabled", "true");
    serial.classList.add("is-scrambling");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const frames = 10;
    let frame = 0;
    function tick() {
      if (frame >= frames) { settle(); return; }
      const locked = Math.floor(frame * serialGlyphs.length / frames);
      let visual = "";
      for (let i = 0; i < serialGlyphs.length; i++) {
        const randomIndex = Math.floor(Math.random() * alphabet.length);
        const randomGlyph = alphabet[randomIndex] === target[i]
          ? alphabet[(randomIndex + 1) % alphabet.length] : alphabet[randomIndex];
        visual += i < locked ? target[i] : randomGlyph;
      }
      paintTicketCode(visual);
      frame++;
      ticketScrambleTimer = window.setTimeout(tick, 60);
    }
    tick();
  });

  function updateTicket(visible, reset) {
    if (!hero) return;
    const previous = pool[current];
    finishTicketScramble();
    pool = visible.filter(item => !features.isReportedExhausted(item) && reportedRemaining(item)?.remaining !== 0);
    ticket.hidden = !pool.length;
    hero.classList.toggle("has-ticket", !ticket.hidden);
    if (ticket.hidden) {
      resetTicketCopy();
      serial.removeAttribute("href");
      displayedTicketCode = "";
      current = -1;
      return;
    }
    const retained = previous ? pool.findIndex(item => item.code === previous.code) : -1;
    const unseen = pool.findIndex(item => !seenTickets.has(item.code));
    showTicket(!reset && retained >= 0 ? retained : unseen >= 0 ? unseen : Math.max(0, retained));
  }

  function render(resetLimit = false) {
    if (resetLimit) {
      displayLimit = pageSize;
      pageIndex = 0;
    }
    const q = searchInput.value.trim().toLowerCase();
    const visible = codes.filter(item =>
      (availabilityFilter === "reported"
        ? Boolean(item.usageReportedAt && reportedRemaining(item)?.remaining > 0)
        : features.matchesAvailability(item, availabilityFilter)) &&
      (sourceFilter === "all" ||
       (sourceFilter === "saved" ? savedCodes.has(item.code) :
        sourceInfo(item).key === sourceFilter)) &&
      (item.code.toLowerCase().includes(q) ||
       String(item.submittedBy || "").toLowerCase().includes(q) ||
       String(sourceInfo(item).handle || "").toLowerCase().includes(q) ||
       String(item.note || "").toLowerCase().includes(q))
    );
    visible.sort((a, b) => features.compareCodes(a, b, sortValue));
    matches = visible;
    const paged = browse === "pages";
    pageIndex = Math.min(pageIndex, Math.max(0, Math.ceil(visible.length / pageSize) - 1));
    const start = paged ? pageIndex * pageSize : 0;
    const page = paged ? visible.slice(start, start + pageSize) : visible.slice(0, displayLimit);
    updateTicket(layout === "ticket" ? (paged ? page : visible) : [], resetLimit);
    grid.replaceChildren(...page.map(createCard));
    const range = paged && page.length ? (start + 1) + "–" + (start + page.length)
      : page.length.toLocaleString("zh-CN");
    resultCount.textContent = "显示 " + range + " / 共 " + visible.length.toLocaleString("zh-CN") + " 个邀请码";
    updateNavigation();
    empty.hidden = visible.length !== 0;
    grid.hidden = visible.length === 0;
    if (visible.length === 0) {
      const title = document.getElementById("empty-title");
      const description = document.getElementById("empty-description");
      title.textContent = loadFailed ? "暂时无法加载邀请码列表" :
        codes.length === 0 ? "还没有邀请码，成为第一位分享者吧" :
        sourceFilter === "saved" && savedCodes.size === 0 ? "收藏夹还是空的" : "没有找到匹配的邀请码";
      description.textContent = loadFailed
        ? "请检查网络后刷新重试，你也可以直接在上方输入框添加自己的邀请码。"
        : codes.length === 0 ? "快来上方输入分享第一个 Muse 邀请码。"
        : sourceFilter === "saved" && savedCodes.size === 0 ? "点击邀请码卡片右上角的书签图标即可收藏到当前浏览器。"
        : "可以尝试清空搜索词或切换来源 / 状态筛选条件。";
    }
  }

  async function initialize() {
    const controller = new AbortController();
    const requestTimeout = window.setTimeout(() => controller.abort(), 7500);
    try {
      const response = await fetch("./data/invites.json", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw Error("HTTP " + response.status);
      const list = await response.json();
      if (!Array.isArray(list)) throw Error("Invite catalog must be an array");
      remoteCodes = list.filter(item => item && typeof item.code === "string" &&
        typeof item.addedAt === "string" && Object.hasOwn(STATUS, item.status));
      try {
        const mapResponse = await fetch("./data/code-issues.json", { cache: "no-store", signal: controller.signal });
        if (mapResponse.ok) {
          const received = await mapResponse.json();
          if (received && typeof received === "object" && !Array.isArray(received)) codeIssueMap = received;
        }
      } catch {}
      try {
        const baselineResponse = await fetch("./data/quota-update-baseline.json", { cache: "no-store", signal: controller.signal });
        if (baselineResponse.ok) {
          const baseline = await baselineResponse.json();
          if (baseline && !Array.isArray(baseline) && typeof baseline === "object") quotaUpdateBaselines = baseline;
        }
      } catch { quotaUpdateBaselines = {}; }
      try {
        const feedbackResponse = await fetch("./data/feedback-counts.json", { cache: "no-store", signal: controller.signal });
        if (feedbackResponse.ok) {
          const snapshot = await feedbackResponse.json();
          if (snapshot?.source === "reviewed-github-feedback" && snapshot.codes &&
              !Array.isArray(snapshot.codes) && typeof snapshot.codes === "object") {
            feedbackCounts = snapshot.codes;
          }
        }
      } catch { feedbackCounts = null; }
    } catch (error) {
      console.error("无法加载邀请码列表:", error);
      loadFailed = true;
      remoteCodes = [];
    } finally {
      window.clearTimeout(requestTimeout);
    }
    mergeUserAndRemoteCodes();
    updateStats();
    setStat("exhausted-count", String(codes.filter(features.isReportedExhausted).length));
    syncSavedUi();
    render();
    document.documentElement.classList.remove("is-page-loading");
  }

  window.addEventListener("muse:user-codes-updated", () => {
    mergeUserAndRemoteCodes();
    updateStats();
    setStat("exhausted-count", String(codes.filter(features.isReportedExhausted).length));
    syncSavedUi();
    render(true);
  });

  searchInput.addEventListener("input", () => render(true));
  for (const button of availabilityFilters) {
    button.addEventListener("click", () => {
      availabilityFilter = button.dataset.availability;
      for (const entry of availabilityFilters) {
        entry.setAttribute("aria-pressed", String(entry === button));
        entry.classList.toggle("is-active", entry === button);
      }
      render(true);
    });
  }
  for (const button of sourceFilters) {
    button.addEventListener("click", () => {
      sourceFilter = button.dataset.source;
      for (const entry of sourceFilters) {
        const selected = entry === button;
        entry.setAttribute("aria-pressed", String(selected));
        entry.classList.toggle("is-active", selected);
      }
      render(true);
    });
  }
  window.addEventListener("storage", event => {
    if (event.key === features.COPIED_STORAGE_KEY || event.key === null) {
      copiedCodes = new Set(features.parseCopied(event.key === null ? null : event.newValue));
      syncCopiedCards();
    }
    if (event.key === features.STORAGE_KEY || event.key === null) {
      savedCodes = new Set(features.parseSaved(event.key === null ? null : event.newValue));
      syncSavedUi();
      if (sourceFilter === "saved") render(true);
    }
    if (event.key === features.USER_CODES_KEY || event.key === null) {
      mergeUserAndRemoteCodes();
      updateStats();
      render(true);
    }
  });

  function closeSortMenu(restoreFocus = false) {
    sortMenu.hidden = true;
    sortTrigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) sortTrigger.focus();
  }
  function openSortMenu(index = sortOptions.findIndex(option => option.dataset.sort === sortValue)) {
    sortMenu.hidden = false;
    sortTrigger.setAttribute("aria-expanded", "true");
    sortOptions[Math.max(0, index)].focus();
  }
  sortTrigger.addEventListener("click", () => {
    if (sortMenu.hidden) openSortMenu();
    else closeSortMenu(true);
  });
  sortTrigger.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openSortMenu(event.key === "ArrowDown" ? 0 : sortOptions.length - 1);
    }
  });
  sortMenu.addEventListener("click", event => {
    const option = event.target.closest(".sort-option");
    if (!option || !sortMenu.contains(option)) return;
    sortValue = option.dataset.sort;
    sortCurrent.textContent = option.textContent;
    for (const entry of sortOptions) {
      entry.setAttribute("aria-checked", String(entry === option));
    }
    closeSortMenu(true);
    features.enableTooltips()?.hide();
    render(true);
  });
  sortMenu.addEventListener("keydown", event => {
    const index = sortOptions.indexOf(document.activeElement);
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % sortOptions.length;
    else if (event.key === "ArrowUp") next = (index - 1 + sortOptions.length) % sortOptions.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = sortOptions.length - 1;
    else if (event.key === "Escape") { event.preventDefault(); closeSortMenu(true); return; }
    else if (event.key === "Tab") { closeSortMenu(); return; }
    else return;
    event.preventDefault();
    sortOptions[next].focus();
  });
  document.addEventListener("pointerdown", event => {
    if (!sortTrigger.parentElement.contains(event.target)) closeSortMenu();
  });

  const preferences = document.getElementById("view-dialog");
  const viewButton = document.getElementById("view-button");
  const pager = document.getElementById("directory-pages");
  const pageSelect = document.getElementById("directory-page");
  const previousPage = document.getElementById("previous-page");
  const nextPage = document.getElementById("next-page");
  const viewKey = "muse.directory.view.v1";
  let layout = "classic";
  let browse = "more";
  let pageIndex = 0;
  let matches = [];
  let observer;

  function applyLayout() {
    const directory = document.getElementById("codes");
    const overview = document.querySelector?.(".overview");
    if (!directory || !overview) return;
    directory.classList.toggle("ticket-layout", layout === "ticket");
    if (layout === "ticket") directory.after(overview);
    else directory.before(overview);
  }

  function setupPreferences() {
    if (!preferences?.showModal || !viewButton) return;
    try {
      const stored = JSON.parse(localStorage.getItem(viewKey));
      if (stored?.layout === "ticket") layout = "ticket";
      if (["auto", "pages"].includes(stored?.browse)) browse = stored.browse;
      pageSize = validPageSize(stored?.pageSize);
    } catch {}
    displayLimit = pageSize;
    const form = preferences.querySelector("form");
    const sizeInput = form.elements.pageSize;
    if (sizeInput) sizeInput.value = String(pageSize);
    form.elements.layout.value = layout;
    form.elements.browse.value = browse;
    applyLayout();
    viewButton.hidden = false;
    let openingLayout;
    viewButton.addEventListener("click", () => {
      openingLayout = layout;
      preferences.showModal();
    });
    preferences.addEventListener("close", () => {
      viewButton.focus({ preventScroll: true });
      if (layout !== openingLayout) hero?.scrollIntoView({ block: "start" });
    });
    function applyView() {
      const nextSize = sizeInput ? validPageSize(sizeInput.value) : pageSize;
      const reset = browse !== form.elements.browse.value || pageSize !== nextSize;
      browse = form.elements.browse.value;
      layout = form.elements.layout.value;
      pageSize = nextSize;
      if (sizeInput) sizeInput.value = String(pageSize);
      applyLayout();
      render(reset);
    }
    form.addEventListener("muse:sync-view", applyView);
    form.addEventListener("change", event => {
      if (event.target.name === "theme" || event.target.name === "accent") return;
      applyView();
      try { localStorage.setItem(viewKey, JSON.stringify({ layout, browse, pageSize })); } catch {}
    });
  }

  function updateNavigation() {
    observer?.disconnect();
    observer = undefined;
    const pages = browse === "pages";
    const total = Math.ceil(matches.length / pageSize);
    more.hidden = pages || displayLimit >= matches.length;
    if (pager) pager.hidden = !pages || total < 2;
    if (pages) {
      if (total > 1) {
        pageSelect.replaceChildren(...Array.from({ length: total }, (_, i) => {
          const option = el("option", "", "第 " + (i + 1) + " / " + total + " 页");
          option.value = String(i);
          return option;
        }));
        pageSelect.value = String(pageIndex);
        previousPage.disabled = pageIndex === 0;
        nextPage.disabled = pageIndex === total - 1;
      }
      return;
    }
    if (more.hidden) return;
    moreButton.firstChild.textContent = "加载更多（+" + Math.min(pageSize, matches.length - displayLimit) + "） ";
    if (browse === "auto" && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver((entries, source) => {
        if (source === observer && entries.some(entry => entry.isIntersecting)) appendCodes(false);
      }, { rootMargin: "0px 0px 160px" });
      observer.observe(more);
    }
  }

  function appendCodes(manual) {
    if (more.hidden || browse === "pages") return;
    const start = displayLimit;
    const batch = matches.slice(start, start + pageSize);
    displayLimit += batch.length;
    grid.append(...batch.map(createCard));
    resultCount.textContent = "显示 " + grid.children.length.toLocaleString("zh-CN") +
      " / 共 " + matches.length.toLocaleString("zh-CN") + " 个邀请码";
    updateNavigation();
    const first = grid.children[start];
    if (manual && first) {
      first.tabIndex = -1;
      first.focus({ preventScroll: true });
    }
    announcer.textContent = "已再加载 " + batch.length + " 个邀请码。";
  }

  function goToPage(index) {
    if (browse !== "pages" || !Number.isSafeInteger(index) || index < 0 || index * pageSize >= matches.length) return;
    pageIndex = index;
    render();
    const first = grid.children[0];
    if (first) {
      first.tabIndex = -1;
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "start" });
    }
    announcer.textContent = resultCount.textContent;
  }

  previousPage?.addEventListener("click", () => goToPage(pageIndex - 1));
  nextPage?.addEventListener("click", () => goToPage(pageIndex + 1));
  pageSelect?.addEventListener("change", () => goToPage(Number(pageSelect.value)));
  moreButton.addEventListener("click", () => appendCodes(true));
  setupPreferences();

  document.addEventListener("keydown", event => {
    if (!preferences?.open && event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      searchInput.focus();
    }
    if (event.key === "Escape" && document.activeElement === searchInput) searchInput.blur();
  });
  initialize();
  if (typeof window.setInterval === "function") window.setInterval(() => features.refreshRelativeTimes(grid), 60000);
})();
