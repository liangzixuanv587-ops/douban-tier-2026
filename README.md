# 2026 豆瓣年度观影锐评 · 从夯到拉

输入任意公开的豆瓣 ID（或主页链接），拉取 2026 年（或任意年份）看过的影视作品与高清封面、个人评分和短评，自由拖拽摆放「夯 → 顶级 → 人上人 → NPC → 拉完了」段位，并导出 2× Retina 高清 PNG 长图。

同时支持 **本地 Node 局域网运行** 与 **Cloudflare Pages + Functions 免费公网部署**。

---

## 项目目录结构

```text
douban-tier-list/
├── public/                      # 【上线部署】前端静态站点（约 306 KB，免费不限流量）
│   ├── index.html               # 三幕式主页面（待机螺旋 / 3D粒子加载 / 磨砂段位榜）
│   ├── styles.css               # 暗调视觉、磨砂下落动效、横竖屏自适应布局
│   ├── app.js                   # 交互状态、拖拽引擎、横竖屏海报错峰飞入、本地/浏览器存档
│   ├── export.js                # 2× Retina PNG 长图渲染器（支持「神秘观影客 #42」匿名模式）
│   ├── _routes.json             # 锁定仅 /api/* 触发边缘函数，静态文件 0 额度消耗
│   ├── _headers                 # Cloudflare Pages 缓存与安全响应头
│   └── assets/
│       ├── standby-stage.js     # 第一幕：60fps 对角拧麻花玻璃海报螺旋循环资产
│       ├── standby-stage.css
│       ├── standby-preview.html # 独立预览第一幕待机动画
│       ├── loading-stage.js     # 第二幕：3D 鼠标交互粒子字「夯/拉」+ 品牌渐变主飘带
│       └── stars/               # 段位角标精确抠图素材（stars_1.png ~ stars_5.png）
│
├── functions/                   # 【上线部署】Cloudflare Pages Functions 边缘接口（约 20 KB）
│   └── api/
│       ├── _lib.js              # 公共工具、豆瓣数据结构归一化、2026 示例片单
│       ├── demo.js              # GET  /api/demo           示例片单
│       ├── poster.js            # GET  /api/poster         豆瓣防盗链海报代理 + 边缘缓存
│       ├── charts/2026.js       # GET  /api/charts/2026    2026 豆瓣电影榜单（待机海报源）
│       └── douban/
│           ├── fetch.js         # POST /api/douban/fetch   NDJSON 流式拉取用户观影记录
│           └── search.js        # GET  /api/douban/search  豆瓣搜片补片
│
├── server.js                    # 【仅本地运行】零依赖 Node 后端（含本地磁盘缓存与局域网共享）
├── start.bat                    # 【仅本地运行】Windows 一键双击启动脚本
├── wrangler.toml                # Cloudflare Pages 项目配置
├── package.json                 # 常用启动与 Cloudflare 部署命令脚本
├── .gitignore                   # 强制忽略 data/（避免把上百 MB 本地缓存和私人存档推到线上）
└── data/                        # 【仅本地保留，不上线】本地海报缓存、用户缓存、私人存档
```

---

## 本地启动（局域网 / 本机开发）

- **双击启动**：直接双击 `start.bat`，打开 `http://127.0.0.1:18430`。
- **命令行启动**：
  ```bash
  npm start
  ```

---

## Cloudflare Pages 公网发布（路线 A，零费用起步）

> **注意**：因为项目包含 `functions/api/*` 后端代理接口，**不要**用 Cloudflare 网页控制台的「拖拽文件夹上传」（拖拽上传不会编译 `functions/`）。请使用下面两种方式之一：

### 方式 A1：命令行 1 分钟直传（最快，无需 GitHub）

```bash
cd e:\Work\反重力工作区1\douban-tier-list

# 1. 首次登录 Cloudflare（自动弹浏览器授权，免费账号免绑卡）
npm run cf:login

# 2. （可选）先在本地用 Cloudflare 运行时模拟测试 http://127.0.0.1:8788
npm run cf:dev

# 3. 一键上线！自动同时打包上传 public/ 与 functions/
npm run cf:deploy
```

### 方式 A2：连接 GitHub 自动部署（适合长期迭代）

1. 在本目录执行 `git init` 并推送到你的 GitHub 仓库（`.gitignore` 会自动排除 `data/`，只推约 380 KB 纯代码与素材）。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** 选择仓库。
3. 构建配置填写：
   - **Framework preset**：`None`
   - **Build command**：留空
   - **Build output directory**：`public`
4. 点击 **Save and Deploy**，Cloudflare 会自动编译 `functions/` 并分配 `https://douban-tier-2026.pages.dev`；后续每次 `git push` 自动更新线上版本。
