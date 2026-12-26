(() => {
  "use strict";
  const button = document.getElementById("detail-copy");
  const code = document.getElementById("detail-code");
  const live = document.getElementById("detail-live");
  if (!button || !code || !live) return;

  const features = window.MuseDirectoryFeatures;
  features?.refreshRelativeTimes?.(document);
  if (typeof window.setInterval === "function") window.setInterval(() => features?.refreshRelativeTimes?.(document), 60000);
  const detailSave = document.getElementById("detail-save");
  const detailCode = code.textContent.trim();
  const exhausted = Boolean(document.querySelector(".detail-exhausted-notice")) ||
    button.getAttribute?.("aria-disabled") === "true";

  void (async () => {
    if (typeof fetch !== "function") return;
    try {
      const response = await fetch("../../data/feedback-counts.json", { cache: "no-store" });
      if (!response.ok) return;
      const snapshot = await response.json();
      if (snapshot?.source !== "reviewed-github-feedback") return;
      const counts = snapshot.codes?.[detailCode];
      if (!counts) return;
      for (const link of document.querySelectorAll(".detail-quick-feedback")) {
        const outcome = link.dataset.feedbackOutcome;
        const count = counts[outcome];
        if (!["worked", "failed"].includes(outcome) || !Number.isSafeInteger(count) || count < 0) continue;
        const label = document.createElement("span");
        label.className = "detail-feedback-count";
        label.textContent = count > 999 ? "999+" : String(count);
        label.setAttribute("aria-hidden", "true");
        link.append(label);
      }
    } catch {}
  })();

  const foldMedia = typeof window.matchMedia === "function" ? window.matchMedia("(max-width:620px)") : null;
  const syncFolds = () => {
    for (const fold of document.querySelectorAll(".detail-mobile-fold")) {
      fold.open = !foldMedia?.matches;
    }
  };
  if (foldMedia) {
    syncFolds();
    foldMedia.addEventListener?.("change", syncFolds);
  }

  if (features && detailSave) {
    function readSavedCodes() {
      try {
        return new Set(features.parseSaved(window.localStorage.getItem(features.STORAGE_KEY)));
      } catch { return new Set(); }
    }
    let savedCodes = readSavedCodes();
    const saveLabel = detailSave.querySelector(".detail-save-label");
    const saveIcon = detailSave.querySelector("i");
    function refreshSavedButton() {
      const active = savedCodes.has(detailCode);
      detailSave.setAttribute("aria-pressed", String(active));
      detailSave.setAttribute("aria-label", (active ? "取消收藏邀请码 " : "收藏邀请码 ") + detailCode);
      if (saveLabel) saveLabel.textContent = active ? "已收藏" : "收藏邀请码";
      detailSave.dataset.tooltip = active ? "从当前浏览器收藏夹移除。" : "收藏到当前浏览器（本地保存）。";
      features.enableTooltips()?.refresh();
      if (saveIcon) saveIcon.className = active ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark";
    }
    detailSave.hidden = false;
    refreshSavedButton();
    detailSave.addEventListener("click", () => {
      if (savedCodes.has(detailCode)) savedCodes.delete(detailCode);
      else if (savedCodes.size < features.MAX_SAVED) savedCodes.add(detailCode);
      else {
        live.textContent = "已达到收藏上限。";
        return;
      }
      try { window.localStorage.setItem(features.STORAGE_KEY, JSON.stringify([...savedCodes])); } catch {}
      refreshSavedButton();
      live.textContent = detailCode + (savedCodes.has(detailCode) ? " 已收藏。" : " 已取消收藏。");
    });
    window.addEventListener("storage", event => {
      if (event.key !== features.STORAGE_KEY && event.key !== null) return;
      savedCodes = new Set(features.parseSaved(event.key === null ? null : event.newValue));
      refreshSavedButton();
    });
  }

  if (features) {
    const feedbackLink = document.querySelector(".detail-feedback > a");
    const countLink = document.querySelector(".detail-owner-count");
    const quickLinks = [...document.querySelectorAll(".detail-quick-feedback")];
    let issueNumber = null;
    const actions = [
      ...(feedbackLink ? [{ link: feedbackLink, outcome: "other" }] : []),
      ...(countLink ? [{ link: countLink, outcome: "count" }] : []),
      ...quickLinks.map(link => ({ link, outcome: link.dataset.feedbackOutcome }))
    ];
    for (const { link, outcome } of actions) {
      link.addEventListener("click", event => {
        if (exhausted && ["worked", "failed"].includes(outcome)) {
          event.preventDefault();
          return;
        }
        if (features.openFeedbackDialog(detailCode, outcome, issueNumber, link)) {
          event.preventDefault();
        }
      });
    }
    void (async () => {
      try {
        const response = await fetch("../../data/code-issues.json", { cache: "no-store" });
        if (!response.ok) return;
        const map = await response.json();
        const resolved = features.issueNumberFor(map, detailCode);
        if (resolved) issueNumber = resolved;
      } catch {}
    })();
  }

  button.dataset.tooltip = "一键复制此邀请码，复制不会消耗官方名额。";
  for (const quickCopy of document.querySelectorAll(".detail-copy-inline")) {
    if (!exhausted) quickCopy.addEventListener("click", () => button.click());
  }

  const label = button.querySelector(".detail-copy-label");
  const icon = button.querySelector("i");
  const setLabel = (text, iconClass) => {
    if (label) label.textContent = text;
    else button.textContent = text;
    if (icon && iconClass) icon.className = iconClass;
  };
  const copyPanel = document.querySelector(".detail-code-panel");
  const copyActions = document.querySelector(".detail-action-row");
  let copiedNote = null;
  if (copyPanel && copyActions && typeof document.createElement === "function") {
    copiedNote = document.createElement("p");
    copiedNote.className = "detail-copy-note";
    copiedNote.textContent = "已在本机复制";
    copiedNote.hidden = true;
    copyActions.after(copiedNote);
  }
  let copyFeedbackTimer = null;
  let copiedBefore = false;
  function setCopiedAppearance(value) {
    if (exhausted) return;
    copiedBefore = value;
    copyPanel?.classList.toggle("detail-code-panel-copied", value);
    button.dataset.copied = String(value);
    button.dataset.tooltip = value ? "此前已在本机复制过，点击可再次复制。" : "一键复制此邀请码。";
    if (copiedNote) copiedNote.hidden = !value;
    if (copyFeedbackTimer === null) {
      setLabel(value ? "再次复制" : "复制邀请码", value ? "fa-solid fa-rotate" : "fa-regular fa-copy");
    }
  }
  function previouslyCopied() {
    try {
      return features?.parseCopied(window.localStorage.getItem(features.COPIED_STORAGE_KEY)).includes(detailCode) || false;
    } catch { return false; }
  }
  setCopiedAppearance(previouslyCopied());
  window.addEventListener("storage", event => {
    if (event.key !== features?.COPIED_STORAGE_KEY && event.key !== null) return;
    setCopiedAppearance(features.parseCopied(event.key === null ? null : event.newValue).includes(detailCode));
  });
  function restoreCopyLabel() {
    if (copyFeedbackTimer !== null) window.clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = window.setTimeout(() => {
      copyFeedbackTimer = null;
      setCopiedAppearance(copiedBefore);
    }, 2400);
  }
  button.addEventListener("click", async () => {
    if (exhausted) return;
    const value = code.textContent.trim();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("textarea");
        input.value = value;
        input.readOnly = true;
        input.style.position = "fixed";
        input.style.left = "-9999px";
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand("copy");
        input.remove();
        if (!copied) throw Error("Unable to copy");
      }
      try { features?.rememberCopiedCode(window.localStorage, value); } catch {}
      setCopiedAppearance(true);
      setLabel("已复制!", "fa-solid fa-check");
      live.textContent = "已复制邀请码 " + value + "。";
      window.dispatchEvent?.(new CustomEvent("muse:code-copied"));
      restoreCopyLabel();
    } catch {
      setLabel("复制失败", "fa-solid fa-xmark");
      live.textContent = "自动复制失败，请手动选中复制。";
      restoreCopyLabel();
    }
  });
})();
