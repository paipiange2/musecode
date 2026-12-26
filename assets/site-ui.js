/* 全站共享导航、外观主题、地区查询与邀请码输入弹窗交互（默认简体中文）。 */
(() => {
  "use strict";

  const REPO_URL = "https://github.com/paipiange2/musecode";
  const normalize = value => value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "");

  function setupMarketSearch(panel) {
    const field = panel.querySelector(".market-search input");
    if (!field) return;
    const result = panel.querySelector(".market-results");
    const members = panel.querySelector("[data-members]")?.dataset.members || "";
    const markets = Array.from(panel.querySelectorAll("li[data-country]"), row => {
      const code = row.dataset.country;
      const aliases = {
        EU: "欧盟 欧洲 " + members,
        GB: "英国 UK Britain",
        US: "美国 USA America",
        AE: "阿联酋 UAE",
        KR: "韩国 Korea",
        JP: "日本 Japan",
        SG: "新加坡 Singapore",
        TW: "台湾 Taiwan",
        HK: "香港 Hong Kong",
        CA: "加拿大 Canada",
        AU: "澳大利亚 澳洲 Australia",
        NZ: "新西兰 New Zealand",
        IN: "印度 India",
        IL: "以色列 Israel",
        BR: "巴西 Brazil",
        CH: "瑞士 Switzerland",
        MX: "墨西哥 Mexico",
        NO: "挪威 Norway",
        IS: "冰岛 Iceland",
        LI: "列支敦士登 Liechtenstein",
        SA: "沙特 Saudi",
        QA: "卡塔尔 Qatar",
        KW: "科威特 Kuwait",
        OM: "阿曼 Oman",
        BH: "巴林 Bahrain"
      };
      return {
        row,
        code: code.toLowerCase(),
        name: normalize(row.querySelector(".availability-market").textContent + " " + (aliases[code] || ""))
      };
    });
    const toggle = panel.querySelector(".market-list-toggle");
    const mobile = toggle && window.matchMedia?.("(max-width: 620px)");
    const compactLimit = 6;
    let expanded = false;
    function filter() {
      const query = normalize(field.value);
      const exactCode = markets.some(market => market.code === query);
      const canCompact = Boolean(mobile?.matches && markets.length > compactLimit);
      let count = 0;
      for (const market of markets) {
        const matches = exactCode ? market.code === query : market.name.includes(query);
        if (matches) count++;
        market.row.hidden = !matches || (canCompact && !query && !expanded && count > compactLimit);
      }
      result.textContent = !query ? "" : count ? "匹配 " + count + " / " + markets.length : "未找到匹配地区";
      if (toggle) {
        toggle.hidden = !canCompact || Boolean(query);
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.textContent = expanded ? "收起部分地区" : "展开全部 " + markets.length + " 个支持地区";
      }
    }
    if (toggle && mobile) {
      toggle.addEventListener("click", () => {
        expanded = !expanded;
        filter();
        if (!expanded) toggle.scrollIntoView?.({ block: "nearest" });
      });
      if (mobile.addEventListener) mobile.addEventListener("change", filter);
      else mobile.addListener?.(filter);
    }
    field.addEventListener("input", filter);
    field.addEventListener("keydown", event => {
      if (event.key === "Escape") { field.value = ""; filter(); }
    });
    field.closest("label").hidden = false;
    filter();
  }

  const zones = {
    AE: "Asia/Dubai", AU: "Australia/Sydney Australia/Melbourne Australia/Brisbane Australia/Perth Australia/Adelaide",
    BH: "Asia/Bahrain", BR: "America/Sao_Paulo America/Fortaleza America/Manaus",
    CA: "America/Toronto America/Vancouver America/Edmonton America/Winnipeg America/Halifax",
    CH: "Europe/Zurich", CN: "Asia/Shanghai Asia/Urumqi Asia/Chongqing Asia/Harbin",
    DE: "Europe/Berlin", ES: "Europe/Madrid", FR: "Europe/Paris", GB: "Europe/London",
    HK: "Asia/Hong_Kong", ID: "Asia/Jakarta", IE: "Europe/Dublin", IL: "Asia/Jerusalem",
    IN: "Asia/Kolkata", IS: "Atlantic/Reykjavik", IT: "Europe/Rome", JP: "Asia/Tokyo",
    KR: "Asia/Seoul", KW: "Asia/Kuwait", LI: "Europe/Vaduz", MO: "Asia/Macau",
    MX: "America/Mexico_City America/Monterrey America/Tijuana", MY: "Asia/Kuala_Lumpur",
    NL: "Europe/Amsterdam", NO: "Europe/Oslo", NZ: "Pacific/Auckland", OM: "Asia/Muscat",
    PH: "Asia/Manila", PL: "Europe/Warsaw", QA: "Asia/Qatar", RU: "Europe/Moscow",
    SA: "Asia/Riyadh", SE: "Europe/Stockholm", SG: "Asia/Singapore", TH: "Asia/Bangkok",
    TW: "Asia/Taipei", US: "America/New_York America/Chicago America/Denver America/Los_Angeles America/Phoenix Pacific/Honolulu",
    VN: "Asia/Ho_Chi_Minh"
  };

  function setupVisitorCountry() {
    const intro = document.querySelector(".hero-intro, .detail-page-intro, .countries-lead");
    if (!intro || !Intl.DisplayNames) return;
    const markets = new Set(Array.from(document.querySelectorAll(
      "li[data-country], .country-card:not(.reported-card)[data-code]"
    ), row => row.dataset.country || row.dataset.code));
    if (!markets.size) return;
    const eu = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
    const names = new Intl.DisplayNames(["zh-CN"], { type: "region" });
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "visitor-country";
    trigger.setAttribute("aria-haspopup", "dialog");
    const panel = document.createElement("dialog");
    if (!panel.showModal) return;
    panel.className = "market-picker";
    panel.setAttribute("aria-labelledby", "market-picker-title");
    panel.innerHTML = `
      <header><strong id="market-picker-title">Muse 地区支持查询</strong>
        <button type="button" aria-label="关闭">×</button></header>
      <small></small>
      <p role="status"></p>
      <input type="search" aria-label="搜索国家或地区" placeholder="搜索国家或地区（如 日本、香港、US）" autocomplete="off">
      <div class="market-options" role="group" aria-label="国家与地区列表"></div>
      <p class="market-empty" role="status" hidden>未找到匹配的国家或地区。</p>`;
    const search = panel.querySelector("input");
    const list = panel.querySelector(".market-options");
    const result = panel.querySelector("[role=status]");
    const caption = panel.querySelector("small");
    const empty = panel.querySelector(".market-empty");
    const codes = [...new Set([...Object.keys(zones), ...eu])];
    codes.sort((a, b) => names.of(a).localeCompare(names.of(b), "zh-CN"));
    const flag = code => String.fromCodePoint(...Array.from(code, c => 127397 + c.charCodeAt(0)));
    const detailHint = document.createElement("small");
    detailHint.className = "market-eligibility";
    let selected = "";

    function show(code, source) {
      selected = code;
      const regional = markets.has("EU") && eu.has(code);
      const listed = regional || markets.has(code);
      detailHint.textContent = !code ? "" : listed
        ? "具体账号资格以 Muse 官方为准。"
        : "邀请码无法绕过官方地区限制。";
      const name = code && names.of(code);
      const status = regional ? "欧盟已开放 · 18+" : listed ? "已宣布支持" : "暂未在开放列表";
      trigger.textContent = code ? flag(code) + " " + name + " · " + status : "查询地区支持";
      trigger.setAttribute("aria-label", trigger.textContent + "，点击切换国家或地区");
      caption.textContent = code ? source + " · " + name : "请选择国家或地区";
      result.textContent = !code ? "" : listed
        ? (regional ? "Muse 已面向欧盟成年用户（18+）开放。" : "Muse 已宣布在该地区上线。") + " 具体账号资格仍以官方为准。"
        : "目前尚未查询到 Muse 在「" + name + "」正式上线的官方公告。邀请码无法绕过地区限制。";
    }

    function filter() {
      const query = normalize(search.value);
      let count = 0;
      for (const option of list.children) {
        option.hidden = !normalize(option.textContent).includes(query) && option.value.toLowerCase() !== query;
        if (!option.hidden) count++;
      }
      list.scrollTop = 0;
      empty.hidden = count > 0;
      list.hidden = count === 0;
    }
    search.addEventListener("input", filter);
    list.addEventListener("click", event => {
      const option = event.target.closest("button");
      if (!option) return;
      show(option.value, "已选择地区");
      panel.close();
    });
    panel.querySelector("button").addEventListener("click", () => panel.close());
    panel.addEventListener("click", event => {
      if (event.target !== panel) return;
      const r = panel.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close();
    });
    const desktop = matchMedia("(min-width: 641px)");
    function positionPicker() {
      if (!desktop.matches) return;
      const rect = trigger.getBoundingClientRect();
      panel.style.left = Math.max(12, Math.min(rect.left, innerWidth - panel.offsetWidth - 12)) + "px";
      panel.style.top = Math.max(12, Math.min(rect.bottom + 6, innerHeight - panel.offsetHeight - 12)) + "px";
    }
    panel.addEventListener("close", () => window.removeEventListener("resize", positionPicker));
    trigger.addEventListener("click", () => {
      search.value = "";
      list.replaceChildren();
      const ordered = selected ? [selected, ...codes.filter(code => code !== selected)] : codes;
      for (const code of ordered) {
        const option = document.createElement("button");
        option.type = "button";
        option.value = code;
        option.textContent = flag(code) + "  " + names.of(code) + " (" + code + ")";
        option.setAttribute("aria-pressed", String(code === selected));
        list.append(option);
      }
      filter();
      panel.showModal();
      positionPicker();
      window.addEventListener("resize", positionPicker);
      if (desktop.matches) search.focus();
    });

    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const guess = zone && (codes.find(code => zones[code]?.split(" ")[0] === zone) ||
      codes.find(code => zones[code]?.split(" ").includes(zone)));
    show(guess || "", guess ? "根据时区推测" : "查询 Muse 地区支持");
    document.body.append(panel);
    const eyebrow = document.querySelector(".hero-content .eyebrow");
    if (eyebrow) {
      const row = document.createElement("div");
      row.className = "hero-market";
      eyebrow.before(row);
      row.append(eyebrow, trigger);
    } else if (intro.matches(".detail-page-intro")) {
      intro.append(trigger, detailHint);
    } else {
      intro.after(trigger);
    }
  }

  function setupTheme() {
    const root = document.documentElement;
    if (!root?.setAttribute) return;
    const key = "muse.theme.v1";
    const system = window.matchMedia?.("(prefers-color-scheme: dark)");
    const valid = value => ["light", "dark", "system"].includes(value) ? value : "light";
    const read = () => {
      try { return valid(window.localStorage.getItem(key)); }
      catch { return "light"; }
    };
    const choices = Array.from(document.querySelectorAll?.('input[name="theme"]') || []);
    const accentKey = "muse.accent.v1";
    const validAccent = value => ["blue", "violet", "teal", "rose", "orange", "indigo"].includes(value) ? value : "blue";
    const readAccent = () => {
      try { return validAccent(window.localStorage.getItem(accentKey)); }
      catch { return "blue"; }
    };
    const accents = Array.from(document.querySelectorAll?.('input[name="accent"]') || []);
    let accent = readAccent();
    let preference = read();
    function apply() {
      const resolved = preference === "system" ? (system?.matches ? "dark" : "light") : preference;
      root.setAttribute("data-theme", resolved);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content",
        resolved === "dark" ? "#101827" : "#f4f6f9");
      root.setAttribute("data-accent", accent);
      for (const choice of choices) choice.checked = choice.value === preference;
      for (const choice of accents) choice.checked = choice.value === accent;
    }
    for (const choice of choices) choice.addEventListener("change", () => {
      if (!choice.checked) return;
      preference = valid(choice.value);
      try { window.localStorage.setItem(key, preference); } catch {}
      apply();
    });
    for (const choice of accents) choice.addEventListener("change", () => {
      if (!choice.checked) return;
      accent = validAccent(choice.value);
      try { window.localStorage.setItem(accentKey, accent); } catch {}
      apply();
    });
    const systemChanged = () => { if (preference === "system") apply(); };
    if (system?.addEventListener) system.addEventListener("change", systemChanged);
    else system?.addListener?.(systemChanged);
    window.addEventListener("storage", event => {
      if (event.key !== key && event.key !== accentKey && event.key !== null) return;
      if (event.key === null || event.key === key) preference = event.key === null ? read() : valid(event.newValue);
      if (event.key === null || event.key === accentKey) accent = event.key === null ? readAccent() : validAccent(event.newValue);
      apply();
    });
    apply();
  }

  function setupAppearanceTabs() {
    const dialog = document.getElementById("view-dialog");
    const list = dialog?.querySelector(".view-tabs");
    const body = dialog?.querySelector(".view-body");
    if (!list || !body) return;
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute("aria-controls")));
    if (tabs.length < 2 || panels.some(panel => !panel || !body.contains(panel))) return;

    function activate(index, focus = false) {
      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
      });
      body.scrollTop = 0;
      if (focus) tabs[index].focus({ preventScroll: true });
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(index));
      tab.addEventListener("keydown", event => {
        let next;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(next, true);
      });
    });
    dialog.addEventListener("close", () => activate(0));
    activate(0);
    list.hidden = false;
  }

  function bindSubmitCodeForms() {
    const features = window.MuseDirectoryFeatures;
    const forms = document.querySelectorAll("[data-submit-code-form]");
    if (!forms.length) return;

    for (const form of forms) {
      if (form.dataset.bound === "true") continue;
      form.dataset.bound = "true";
      const codeInput = form.querySelector('input[name="code"]');
      const remainingInput = form.querySelector('input[name="remaining"]');
      const noteInput = form.querySelector('input[name="note"]');
      const status = form.querySelector("[data-submit-status]");

      function setStatus(message, isError = false) {
        if (!status) return;
        status.textContent = message;
        status.classList.toggle("is-error", isError);
        status.classList.toggle("is-success", !isError && Boolean(message));
      }

      codeInput?.addEventListener("input", () => {
        const pos = codeInput.selectionStart;
        const upper = codeInput.value.toUpperCase();
        if (codeInput.value !== upper) {
          codeInput.value = upper;
          try { codeInput.setSelectionRange(pos, pos); } catch {}
        }
        setStatus("");
      });

      function parseForm() {
        const rawCode = codeInput?.value || "";
        const parsed = features
          ? features.parseInviteInput(rawCode)
          : (() => {
              const tokens = rawCode.toUpperCase().split(/[\s,，、;|/\n\r]+/).filter(Boolean);
              const valid = [...new Set(tokens.filter(t => /^[A-Z0-9]{6}$/.test(t)))].slice(0, 10);
              const invalid = tokens.filter(t => !/^[A-Z0-9]{6}$/.test(t));
              return { valid, invalid };
            })();

        if (!parsed.valid.length) {
          setStatus("请输入有效的 6 位字母或数字邀请码（例如 ABC123）。", true);
          codeInput?.focus();
          return null;
        }
        if (parsed.invalid.length) {
          setStatus("以下格式不正确（需为 6 位 A–Z / 0–9）：" + parsed.invalid.join("、"), true);
          codeInput?.focus();
          return null;
        }

        let remaining = null;
        const rawRem = (remainingInput?.value || "").trim();
        if (rawRem !== "") {
          if (!/^\d{1,2}$/.test(rawRem) || Number(rawRem) < 0 || Number(rawRem) > 30) {
            setStatus("剩余次数请填写 0 到 30 之间的整数，或留空。", true);
            remainingInput?.focus();
            return null;
          }
          remaining = Number(rawRem);
        }
        const note = (noteInput?.value || "").trim().slice(0, 180);
        return { codes: parsed.valid, remaining, note };
      }

      function handleSubmit(mode) {
        const data = parseForm();
        if (!data) return;

        if (features) {
          const result = features.addUserCodes(window.localStorage, data);
          window.dispatchEvent(new CustomEvent("muse:user-codes-updated", { detail: result }));
        } else {
          // Non-directory pages without directory-features.js still persist directly.
          try {
            const key = "musecode:user-codes:v1";
            const existing = JSON.parse(window.localStorage.getItem(key) || "[]");
            const today = new Date().toISOString().slice(0, 10);
            const merged = [
              ...data.codes.map(code => ({
                id: "local-" + code.toLowerCase(),
                code,
                status: "unverified",
                addedAt: today,
                note: data.note || "本机手动输入添加",
                localSubmitted: true,
                ...(data.remaining !== null ? { reportedRemaining: data.remaining, usageReportedAt: today } : {})
              })),
              ...(Array.isArray(existing) ? existing.filter(x => !data.codes.includes(x?.code)) : [])
            ].slice(0, 50);
            window.localStorage.setItem(key, JSON.stringify(merged));
          } catch {}
        }

        if (mode === "github") {
          const issueUrl = features
            ? features.buildShareIssueUrl(data)
            : REPO_URL + "/issues/new?template=share-code.yml&title=" +
                encodeURIComponent("[Invite] " + data.codes.join(", ")) +
                "&invite_code=" + encodeURIComponent(data.codes.join(", ")) +
                (data.remaining !== null ? "&remaining=" + data.remaining : "") +
                (data.note ? "&notes=" + encodeURIComponent(data.note) : "");
          window.open(issueUrl, "_blank", "noopener,noreferrer");
          setStatus("已同时加入本机码池，并打开 GitHub 自动收录页面。在 GitHub 点击提交后 1–2 分钟内全站可见！", false);
        } else {
          setStatus("已添加 " + data.codes.join("、") + " 到本机码池并置顶显示，可直接复制使用！", false);
          if (codeInput) codeInput.value = "";
          if (remainingInput) remainingInput.value = "";
          if (noteInput) noteInput.value = "";
          const dialog = form.closest("dialog");
          if (dialog?.open) {
            window.setTimeout(() => dialog.close(), 900);
          }
        }
      }

      form.addEventListener("submit", event => {
        event.preventDefault();
        handleSubmit("local");
      });
      form.querySelectorAll("[data-submit-action]").forEach(btn => {
        btn.addEventListener("click", () => handleSubmit(btn.dataset.submitAction || "local"));
      });
    }
  }

  function initialize() {
    setupTheme();
    setupAppearanceTabs();
    try { setupVisitorCountry(); } catch {}
    document.querySelectorAll?.(".availability-content").forEach(setupMarketSearch);
    const about = document.getElementById("about");
    const aboutDisclosure = about?.querySelector("details.help-disclosure");
    const topButton = document.getElementById("back-to-top");
    const prefersReducedMotion = () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = () => prefersReducedMotion() ? "auto" : "smooth";

    const header = document.querySelector(".site-header");
    const nav = header?.querySelector(".nav-links");
    const toggle = header?.querySelector(".nav-toggle");
    if (header && nav && toggle) {
      const closeMenu = (focusToggle = false) => {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "展开导航菜单");
        if (focusToggle) toggle.focus();
      };
      toggle.addEventListener("click", () => {
        const opening = !nav.classList.contains("is-open");
        nav.classList.toggle("is-open", opening);
        toggle.setAttribute("aria-expanded", String(opening));
        toggle.setAttribute("aria-label", opening ? "收起导航菜单" : "展开导航菜单");
      });
      nav.addEventListener("click", event => {
        if (event.target.closest("a")) closeMenu();
      });
      header.querySelector("[data-nav-dialog-trigger]")?.addEventListener("click", () => closeMenu());
      document.addEventListener("pointerdown", event => {
        if (!header.contains(event.target)) closeMenu();
      });
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && nav.classList.contains("is-open")) closeMenu(true);
      });
      window.addEventListener("resize", () => {
        if (window.innerWidth > 800) closeMenu();
      });
      header.classList.add("nav-enhanced");
    }

    const shareLinks = document.querySelectorAll?.("[data-contribute-trigger], .nav-share, .nav-mobile-share") || [];
    const shareDialog = document.getElementById("contribute");
    if (shareDialog && typeof shareDialog.showModal === "function") {
      const openShare = () => {
        if (!shareDialog.open) {
          shareDialog.showModal();
          shareDialog.querySelector('input[name="code"]')?.focus();
        }
      };
      shareLinks.forEach(link => link.addEventListener("click", event => {
        event.preventDefault();
        openShare();
      }));
      shareDialog.querySelector("[data-contribute-close]")?.addEventListener("click", () => shareDialog.close());
      shareDialog.querySelector("[data-contribute-feedback]")?.addEventListener("click", () => shareDialog.close());
      shareDialog.addEventListener("click", event => {
        if (event.target === shareDialog) shareDialog.close();
      });
      const openSharedHash = () => { if (window.location.hash === "#contribute") openShare(); };
      window.addEventListener("hashchange", openSharedHash);
      openSharedHash();
    }

    bindSubmitCodeForms();

    if (about && aboutDisclosure) {
      let loadingObserver = null;
      function revealAbout() {
        aboutDisclosure.open = true;
        if (document.documentElement.classList.contains("is-page-loading")) {
          if (!loadingObserver) {
            loadingObserver = new MutationObserver(() => {
              if (!document.documentElement.classList.contains("is-page-loading")) {
                loadingObserver.disconnect();
                loadingObserver = null;
                if (window.location.hash === "#about") revealAbout();
              }
            });
            loadingObserver.observe(document.documentElement, {
              attributes: true, attributeFilter: ["class"]
            });
          }
          return;
        }
        window.requestAnimationFrame(() => {
          if (window.location.hash === "#about") {
            about.scrollIntoView({ behavior: behavior(), block: "start" });
          }
        });
      }
      document.querySelectorAll('a[href="#about"]').forEach(link => {
        link.addEventListener("click", revealAbout);
      });
      window.addEventListener("hashchange", () => {
        if (window.location.hash === "#about") revealAbout();
      });
      if (window.location.hash === "#about") revealAbout();
    }

    if (topButton) {
      let footerVisible = false;
      const updateButton = () => {
        topButton.hidden = window.scrollY < 400 || footerVisible;
      };
      const footer = document.querySelector(".site-footer");
      if (footer && typeof IntersectionObserver === "function") {
        const footerObserver = new IntersectionObserver(entries => {
          footerVisible = entries.some(entry => entry.isIntersecting);
          updateButton();
        }, { threshold: 0 });
        footerObserver.observe(footer);
      }
      let queued = false;
      window.addEventListener("scroll", () => {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(() => {
          queued = false;
          updateButton();
        });
      }, { passive: true });
      window.addEventListener("resize", updateButton, { passive: true });
      topButton.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: behavior() });
      });
      updateButton();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();
