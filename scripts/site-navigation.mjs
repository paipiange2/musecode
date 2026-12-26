/**
 * Canonical navigation shared by home, country map, contributors and generated code details.
 * Use relative URLs so GitHub Pages (/musecode/) and local previews resolve cleanly.
 */
export const REPO_URL = "https://github.com/paipiange2/musecode";
export const SITE_ORIGIN = "https://paipiange2.github.io/musecode";

export function renderSiteHeader({prefix = "./", current = "home"} = {}) {
  if (!["./", "../", "../../"].includes(prefix) ||
      !["home", "countries", "detail", "contributors"].includes(current)) {
    throw Error("Unexpected navigation context");
  }
  const home = prefix;
  const countries = current === "countries" ? "./" : prefix + "countries/";
  const share = REPO_URL + "/issues/new?template=share-code.yml";
  const active = page => current === page ? ' aria-current="page"' : "";
  const navLink = (href, page, icon, label) =>
    `        <a href="${href}"${active(page)}><i class="${icon}" aria-hidden="true"></i> ${label}</a>`;
  return `  <header class="site-header">
    <div class="container nav-shell">
      <a class="brand" href="${home}" aria-label="Muse 邀请码共享池首页">
        <span class="brand-icon" aria-hidden="true"><img src="${prefix}assets/favicon.svg" width="42" height="42" alt=""></span>
        <span class="brand-type"><strong>Muse 邀请码</strong><small>社区共享池</small></span>
      </a>
      <nav class="nav-links" id="site-nav" aria-label="主导航">
${navLink(home, "home", "fa-solid fa-house", "首页")}
${navLink(countries, "countries", "fa-solid fa-earth-americas", "支持地区")}
${navLink(current === "home" ? "#about" : prefix + "#about", "about", "fa-regular fa-circle-question", "使用说明")}
        <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-github" aria-hidden="true"></i> GitHub 开源</a>
        <a class="nav-mobile-share" href="${share}" data-contribute-trigger aria-haspopup="dialog"><i class="fa-solid fa-plus" aria-hidden="true"></i> 提交邀请码</a>
      </nav>
      <a class="button button-primary nav-share" href="${share}" data-contribute-trigger aria-haspopup="dialog"><i class="fa-solid fa-plus" aria-hidden="true"></i> 提交邀请码</a>
      <button class="view-button" id="view-button" type="button" aria-label="外观与浏览设置" title="外观与浏览设置" aria-haspopup="dialog" aria-controls="view-dialog" data-nav-dialog-trigger hidden><i class="fa-solid fa-sliders" aria-hidden="true"></i></button>
      <button class="nav-toggle" type="button" aria-label="展开导航菜单" aria-expanded="false" aria-controls="site-nav"><i class="fa-solid fa-bars" aria-hidden="true"></i></button>
    </div>
  </header>`;
}

/** Canonical appearance settings, used on every public page. */
export function renderAppearanceDialog() {
  return `  <dialog class="view-dialog" id="view-dialog" aria-labelledby="view-title">
    <form method="dialog">
      <div class="view-heading">
        <h2 id="view-title">外观与浏览设置</h2>
        <button type="submit" aria-label="关闭">×</button>
      </div>
      <div class="view-tabs" role="tablist" aria-label="界面设置分类" hidden>
        <button id="view-tab-style" type="button" role="tab" aria-controls="view-panel-style" aria-selected="true" tabindex="0"><i class="fa-solid fa-palette" aria-hidden="true"></i> 外观风格</button>
        <button id="view-tab-browse" type="button" role="tab" aria-controls="view-panel-browse" aria-selected="false" tabindex="-1"><i class="fa-solid fa-list-ul" aria-hidden="true"></i> 浏览方式</button>
      </div>
      <div class="view-body">
        <div id="view-panel-style" role="tabpanel" aria-labelledby="view-tab-style">
          <fieldset>
            <legend>主题模式</legend>
            <div class="theme-options">
              <label><input type="radio" name="theme" value="light" checked><i class="fa-solid fa-sun" aria-hidden="true"></i> 浅色</label>
              <label><input type="radio" name="theme" value="dark"><i class="fa-solid fa-moon" aria-hidden="true"></i> 深色</label>
              <label><input type="radio" name="theme" value="system"><i class="fa-solid fa-display" aria-hidden="true"></i> 跟随系统</label>
            </div>
          </fieldset>
          <fieldset>
            <legend>强调色</legend>
            <div class="accent-options">
              <label><input type="radio" name="accent" value="blue" checked><span class="accent-swatch" data-color="blue" aria-hidden="true"></span>蔚蓝</label>
              <label><input type="radio" name="accent" value="violet"><span class="accent-swatch" data-color="violet" aria-hidden="true"></span>紫罗兰</label>
              <label><input type="radio" name="accent" value="teal"><span class="accent-swatch" data-color="teal" aria-hidden="true"></span>青绿</label>
              <label><input type="radio" name="accent" value="rose"><span class="accent-swatch" data-color="rose" aria-hidden="true"></span>玫红</label>
              <label><input type="radio" name="accent" value="orange"><span class="accent-swatch" data-color="orange" aria-hidden="true"></span>暖橙</label>
              <label><input type="radio" name="accent" value="indigo"><span class="accent-swatch" data-color="indigo" aria-hidden="true"></span>靛蓝</label>
            </div>
          </fieldset>
          <fieldset>
            <legend>卡片布局</legend>
            <div class="view-options">
              <label><span class="view-thumbnail classic-thumb" aria-hidden="true"></span>
                <input type="radio" name="layout" value="classic" checked> 经典网格</label>
              <label><span class="view-thumbnail ticket-thumb" aria-hidden="true"></span>
                <input type="radio" name="layout" value="ticket"> 抽码票据</label>
            </div>
          </fieldset>
        </div>
        <div id="view-panel-browse" role="tabpanel" aria-labelledby="view-tab-browse">
          <fieldset>
            <legend>翻页模式</legend>
            <div class="browse-options">
              <label><input type="radio" name="browse" value="more" checked><i class="fa-solid fa-list-ul" aria-hidden="true"></i><span>加载更多</span></label>
              <label><input type="radio" name="browse" value="pages"><i class="fa-solid fa-book-open" aria-hidden="true"></i><span>分页切换</span></label>
              <label><input type="radio" name="browse" value="auto"><i class="fa-solid fa-infinity" aria-hidden="true"></i><span>自动滚动</span></label>
            </div>
            <label class="view-page-size" for="view-page-size">每页显示数量
              <select id="view-page-size" name="pageSize">
                <option value="12" selected>12</option>
                <option value="24">24</option>
                <option value="48">48</option>
                <option value="96">96</option>
              </select>
            </label>
          </fieldset>
        </div>
      </div>
      <div class="view-heading view-actions">
        <button type="submit" class="button button-primary">完成</button>
      </div>
    </form>
  </dialog>`;
}
