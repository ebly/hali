# 幕间 · 本地测试版

两个 HTML 页面：

- `index.html`：首页直接是《哈利波特与魔法石（全新剧集）》的 8 集列表。
- `detail.html`：与 index.html 使用同一份列表（备用入口）。

每集显示三行资源地址：

```
百度 https://...............
夸克 https://.........
迅雷 https://...........
```

这些是占位地址。可在 admin 后台里修改，或直接编辑 `assets/js/data.js` 的 `series[0].seasons[n].episodes[m].links`。
主页面每条链接后面都有「复制」按钮，点击即可复制该条链接。
每集 3 个 link：`name` + `url`。

本地预览页 `index.html` 逻辑在 `assets/js/index.js`；样式在 `assets/css/style.css`；本地预览/admin 使用本地 Vue 2 + Element UI。
导出的单页面不使用 Vue / Element UI，只有纯 HTML + 少量 CSS + 原生 JS（约 7 KB）。

## 打开

- 直接双击 `index.html`。
- 或运行 `node preview.js`，打开 `http://localhost:3000/`（只做静态预览，没有后端接口）。

## 本地管理后台 admin

```powershell
cd admin
npm start
```

- 会在终端打印地址（默认 `http://127.0.0.1:4000/`），并自动尝试打开浏览器。
- 默认账号：`admin`
- 默认密码：`admin`
- 可登录后修改：剧集标题，以及每个季各自的介绍与 百度 / 夸克 / 迅雷 链接；切换季标签时前台同步显示该季介绍。
- 每季固定 1 集、只需 1 组链接：「分季设置」下方是当前季的资源链接（百度 / 夸克 / 迅雷），切换季可分别设置；新增一季自动为 1 集。改完记得点「保存全部」。
- 点击「保存全部」会写回 `assets/js/data.js`；刷新前台页面即可看到。
- 后台只监听 `127.0.0.1`，局域网/外网都访问不到。

要改账号密码，启动前设置环境变量后运行 `npm start`：

```powershell
$env:ADMIN_USER='yourname'
$env:ADMIN_PASSWORD='your-password'
npm start
```

端口冲突时可加 `$env:ADMIN_PORT='4100'`；后台目录不需要 `npm install`（只用 Node 内置模块）。

## 导出单页面 HTML

后台底部有「导出单页 HTML」按钮：如果还有未保存的修改，会先自动保存，然后下载 `单页面.html`。
这个文件是纯 HTML + CSS + 原生 JS：约 7 KB（不再内嵌 Vue / Element UI），单独发给别人、离线双击都能打开，复制按钮也能用。

## 上传到远程服务器（SFTP）

在 admin 页面底部的「发布到远程服务器」：

1. 点「服务器连接设置」，填 SFTP 地址、端口、用户名、密码、远端根目录（例如 `/var/www/html`），保存。
2. 在「目录名」里填一个名字，例如 `harry-potter`。
3. 点「确认上传」。

会同时在本地生成 `admin/published/<目录名>/index.html`，并通过 SFTP 上传到 `远端根目录/<目录名>/index.html`。
远端目录不存在会自动创建；目录或 `index.html` 已存在会直接覆盖；如果同名路径是文件则报错不覆盖。

- 用的是 SFTP（SSH 文件传输），不是普通 FTP。
- 连接信息保存在本机 `admin/deploy-config.json`（含明文密码，不要分享这个文件）。
- 新增了 `ssh2-sftp-client` 依赖：如果 `node_modules` 不在，先在 admin 目录执行 `npm install`。

## 可选的目录名

上传成功过的目录名会自动记到 `admin/directories.json`，后台的目录名输入框会以下拉候选显示，点选或直接输入新名字都可以。
也可以手动编辑这个 JSON 数组来预置，例如：`["hp", "mujian-deploy-check"]`，刷新 admin 即可看到。

## 分季 / 季标签

admin 的「分季设置」里可以新增一季、改当前季标签（不限制长度，长名称自动换行显示）、切换季；每一季固定 1 条资源链接，01 为序号。
季 tab 左侧的 `⋮⋮` 是拖动手柄，拖到别的 tab 上即可调整季的先后顺序（也可在 tab 上按 `Alt + ← / →` 移动）；保存后前台与导出单页的季顺序同步调整。
前台和导出的单页上方都会显示季 tabs，点击即可切换。
数据结构为 `series[0].seasons = [{ name: "第1季", totalEpisodes: 8, episodes: [...] }]`。
每季固定 `totalEpisodes: 1`、`episodes` 只有 1 条，保存时写入该季这一组链接；新增季也一样，无需设置总集数。

## 网盘筛选（页脚固定）

主页和导出单页底部固定一组 tabs：`全部 / 百度 / 夸克 / 迅雷`。选择某一网盘后，每集只显示该网盘那一行；选择「全部」显示三行。
选择结果存在浏览器 localStorage 的 `mujian-drive-filter` 中，刷新后仍保留。
