// Unified Chinese contribution & direct invite code submission dialog.
export function renderContributionDialog(prefix = "./") {
  if (!["./", "../", "../../"].includes(prefix)) throw Error("Unexpected page path");
  const repo = "https://github.com/paipiange2/musecode";
  const github = repo + "/issues/new?template=share-code.yml";
  return `  <dialog id="contribute" class="contribute-dialog" aria-labelledby="contribute-title" aria-describedby="contribute-intro">
    <div class="contribute-dialog-head">
      <div><p class="section-kicker">社区互助共享</p><h2 id="contribute-title">输入并分享 Muse 邀请码</h2></div>
      <button class="contribute-dialog-close" type="button" data-contribute-close aria-label="关闭提交弹窗"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </div>
    <p id="contribute-intro" class="contribute-dialog-intro">输入 6 位字母或数字的 Muse 邀请码：可立即添加到本机码池置顶复制，也可一键提交到 GitHub 全站共享池自动收录上线。</p>
    <form class="submit-code-form" id="dialog-submit-form" data-submit-code-form novalidate>
      <div class="submit-field-row">
        <label class="submit-field">
          <span>邀请码（必填，6 位字母/数字，可填多个用逗号或空格分隔）</span>
          <input type="text" name="code" placeholder="例如：ABC123 或 ABC123, DEF456" autocomplete="off" spellcheck="false" maxlength="120" required>
        </label>
      </div>
      <div class="submit-field-grid">
        <label class="submit-field">
          <span>剩余可用次数（可选，0–30）</span>
          <input type="number" name="remaining" min="0" max="30" inputmode="numeric" placeholder="例如：18">
        </label>
        <label class="submit-field">
          <span>分享者昵称 / 备注（可选）</span>
          <input type="text" name="note" maxlength="120" placeholder="例如：刚领的新码，欢迎互助">
        </label>
      </div>
      <p class="submit-form-status" data-submit-status role="status" aria-live="polite"></p>
      <div class="submit-form-actions">
        <button type="button" class="button button-primary" data-submit-action="local"><i class="fa-solid fa-bolt" aria-hidden="true"></i> 立即加入本机码池</button>
        <button type="button" class="button button-outlined" data-submit-action="github"><i class="fa-brands fa-github" aria-hidden="true"></i> 提交到全站共享池（自动收录）</button>
      </div>
    </form>
    <div class="contribute-dialog-links">
      <a class="contribute-mini-link" href="${github}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-github" aria-hidden="true"></i> 直接打开 GitHub 提交表单</a>
      <a class="contribute-mini-link" data-contribute-feedback href="${prefix}#codes"><i class="fa-regular fa-comment-dots" aria-hidden="true"></i> 返回码池复制或反馈状态</a>
    </div>
    <p class="contribute-dialog-safety"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> 仅分享公开的 6 位邀请码，切勿输入密码、验证码或任何隐私凭证。提交到 GitHub 后由自动化流程校验去重并发布上线。</p>
  </dialog>`;
}
