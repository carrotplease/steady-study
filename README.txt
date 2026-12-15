稳稳向前 · 每日执行（离线网页版）
==================================

文件内容
- index.html：网页本体
- manifest.json：添加到手机主屏幕所需配置
- service-worker.js：首次联网后缓存网页，支持离线打开
- icon-192.png / icon-512.png：主屏幕图标

重要说明
1. 这是一个静态网页应用（PWA）。为了让 iPhone 能安装到主屏幕并离线运行，需要先把整个文件夹部署到一个 HTTPS 网站。
2. 不能只把 index.html 当作本地文件打开后就期待离线安装；Service Worker 需要 HTTPS（localhost 开发环境除外）。
3. 网页数据保存在当前浏览器/设备的本地存储中，不会自动同步到其他设备。建议偶尔使用“导出记录”备份 JSON 文件。

部署方式（GitHub Pages 示例）
1. 登录 GitHub，新建一个公开仓库，例如 steady-forward。
2. 把本文件夹里的五个文件上传到仓库根目录（index.html、manifest.json、service-worker.js、icon-192.png、icon-512.png）。
3. 在仓库 Settings → Pages 中，选择从 main 分支 / root 发布。
4. 等待 GitHub Pages 显示 HTTPS 网站地址，复制该地址。

添加到 iPhone 主屏幕
1. 用 iPhone 的 Safari 打开刚部署好的 HTTPS 地址（不要用微信内置浏览器）。
2. 点 Safari 的分享按钮。
3. 选择“添加到主屏幕”，确认添加。
4. 从主屏幕图标打开一次，等待页面加载完成、缓存生效。
5. 可开启飞行模式再打开测试离线使用。

使用与数据
- 每天的勾选和文字输入会自动保存在本机。
- 可用日期按钮或最近七天区域查看、补记历史记录。
- “导出记录”可备份数据；“导入记录”可恢复或合并备份。
- 清除 Safari 网站数据、卸载/清理浏览器数据可能导致本地记录丢失，请定期导出备份。

如果更新网页版本
修改代码后重新上传文件；更改 service-worker.js 里的 CACHE_NAME（例如 steady-forward-v2），可触发更新缓存。
