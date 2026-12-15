# 开发预览地址部署说明

## 预览地址

部署完成后，预览页面位于：

`https://carrotplease.github.io/steady-study/preview/`

正式页面仍位于：

`https://carrotplease.github.io/steady-study/`

## 页面内容如何组装

GitHub Actions 每次在 main 或 integration-dev 的网站源码变更时：
- 把 main 当前内容部署到网站根目录。
- 把 integration-dev 当前内容部署到 /preview/ 子目录。
- 根目录内容来自 main，不会把开发分支页面覆盖到正式首页。

开发预览页使用独立的 localStorage 键和 IndexedDB 数据库名，避免预览测试记录混入正式网站。预览 Service Worker 使用与当前旧版兼容的缓存名称，避免旧版正式站点激活时误删预览缓存。

## 首次启用步骤

当前 Pages 站点使用 GitHub Pages 的自动分支构建（仓库已有 main 分支 Pages 部署记录）。要同时发布正式根目录和 /preview/，需要把 Pages 的发布来源切换为 GitHub Actions。

1. 打开仓库 Settings → Pages：
   https://github.com/carrotplease/steady-study/settings/pages
2. 找到 Build and deployment。
3. 在 Source 中选择 **GitHub Actions**。
4. 保存设置。
5. 返回对话告知已经切换完成。届时对 integration-dev 的网站文件做一次小提交触发工作流，并检查部署状态。

注意：在 Pages Source 切换之前，不会产生新的预览网站。切换后，工作流会把 main 的原有页面放在根路径，并把 integration-dev 放在 /preview/。不要选择 integration-dev 作为分支发布源，否则会让开发页面占据网站根路径。

## 回滚

如需恢复当前 GitHub Pages 的分支发布方式，可在同一设置页将 Source 改回 Deploy from a branch，并选 main / root。main 的网站源文件在本次预览部署准备中不会被修改。

## 数据与离线注意事项

- 预览版数据和正式版数据使用不同的存储键 / 数据库名。
- 两个站点都在 GitHub Pages 同一域名下，仍建议不要在正式站与预览站同时打开同一个设备的旧版页面进行迁移操作。
- 首次打开和版本更新需要网络；离线能力仍需在真实设备上完成断网测试。
- 预览部署成功不代表手机飞行模式测试已经通过。
