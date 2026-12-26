# ✦ Muse 邀请码共享池（musecode）

一个免费、零依赖、默认简体中文的 **Muse AI 邀请码共享池**：用户可以一键复制可用邀请码，也可以直接在页面输入分享自己的邀请码，并支持通过 GitHub Issues 自动校验去重与 GitHub Pages 在线发布。

- **在线访问**：<https://paipiange2.github.io/musecode/>
- **开源仓库**：<https://github.com/paipiange2/musecode>
- **开源基础**：基于 [`ePlus-DEV/muse-invite-hub`](https://github.com/ePlus-DEV/muse-invite-hub)（MIT License）二次开发汉化与增强。

> **免责声明**：本项目为独立开源社区项目，与 Meta 或 Muse 官方无隶属或合作关系。收录的邀请码及剩余次数均来源于社区汇报，实际兑换与奖励资格以 Muse 官方为准。

## 主要功能

1. **一键复制与直达兑换**：支持卡片网格与随机抽码「票据模式」，点击即可一键复制（带已复制状态记忆与移动端剪贴板兜底），支持直达 `https://muse.ai/invite/<CODE>`。
2. **页面内直接输入分享邀请码（双轨闭环）**：
   - **立即加入本机码池**：在首页或弹窗输入 6 位邀请码（A–Z、0–9，支持一次输入多个）后，立即置顶显示在当前页面并支持一键复制或删除。
   - **一键提交到全站共享池**：自动将输入的邀请码、剩余次数与备注预填到 GitHub Issue 表单；提交后仓库自带的 GitHub Actions（`.github/workflows/accept-invite-issue.yml`）会自动校验格式、去重、写入 `data/invite-records/` 并触发 GitHub Pages 重新部署上线。
3. **搜索、筛选与本地收藏**：支持按邀请码/分享者/备注检索、按来源平台与可用状态筛选、本地浏览器收藏夹、浅色/深色/跟随系统主题与 6 种强调色切换。
4. **全球支持地区查询**：内置 Muse 官方已宣布上线的 25 个开放市场（覆盖 51 国/地区）交互地图与搜索列表。

## 本地运行与构建

无需安装任何 npm 依赖，只需 **Node.js 24+**（或支持 ESM 的现代 Node.js）：

```bash
# 1. 校验邀请码目录数据
node scripts/validate.mjs

# 2. 构建完整静态站点（生成 _site/，汇总 data/invites.json、全部详情页与 sitemap.xml）
node scripts/build-site.mjs

# 3. 启动本地预览服务器
node scripts/serve.mjs _site 8000
```

打开浏览器访问 <http://127.0.0.1:8000/> 即可预览。

## 在线部署说明（GitHub Pages）

仓库已内置完整的 GitHub Actions 自动化部署流水线：

- `.github/workflows/pages.yml`：每次推送到 `main`（或手动触发）自动构建 `_site/` 并发布到 GitHub Pages（`https://paipiange2.github.io/musecode/`）。
- `.github/workflows/accept-invite-issue.yml`：社区用户在 GitHub Issues 提交 `[Invite]` 邀请码表单后，自动校验、去重、写入 `data/invite-records/` 并自动触发站点更新。
- `.github/workflows/validate.yml`：校验目录 JSON 合法性、脚本语法与静态构建完整性。

## 开源协议与致谢

本项目沿用原仓库的 **MIT License**（详见 [LICENSE](LICENSE)），感谢 [`ePlus-DEV/muse-invite-hub`](https://github.com/ePlus-DEV/muse-invite-hub) 及所有开源社区贡献者。
