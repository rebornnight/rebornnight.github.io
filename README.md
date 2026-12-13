# rebornnight

个人网站源码仓库：`rebornnight/rebornnight.github.io`。线上地址：<https://rebornnight.github.io> 。

## 技术栈

- Astro 5 + React 19（`@astrojs/react`）+ TypeScript（严格模式）
- WebGL / 3D / 动效：`ogl`、`three`、`d3-geo`、`gsap`、`lenis`
- 原生 CSS 与页面内中英文切换（`src/lib/i18n.ts`、`src/data/translations.json`）
- `@astrojs/sitemap`、ESLint + `@astrojs/check`
- Node.js 20（仓库包含 `.nvmrc`）

## 安装与本地运行

```bash
npm install
npm run dev
```

开发服务器启动后访问终端输出地址，默认为 `http://localhost:4321`。

## 检查与生产构建

```bash
npm run lint
npm run typecheck
npm run build
npm run preview
```

也可执行 `npm run check` 串行运行上述检查与构建。静态产物输出至 `dist/`；`astro.config.mjs` 为开发服务器与检查/构建设置了独立的 Vite 缓存目录（`ansyn-dev` 与 `ansyn-check-build`），互不干扰。

## 站点结构

- `/` 首页（`src/pages/index.astro`）：字符阵列开场 Hero、连续交互地球与城市坐标记录（Chongqing / Jiangxi）、`Now at KOSX.ai`、首页索引目录与暗色联系页脚
- `/work/` 项目与交付（`src/pages/work.astro`）：展示个人独立与 KOSX 社区协作项目，展开 `VOIDTYPE` 后可在黑框内体验实时粒子交互
- `/hobby/` 兴趣陈列（`src/pages/hobby/index.astro`）：双语打字机导语（`HobbyHeroType.tsx` / `TextType.tsx`）与 **Anime**、**Movies**、**Games**、**Books** 四个 WebGL 弯曲传送带轮播（`FlexCarousel.tsx`），支持拖拽、点击居中放大、横向滚动与手机端竖向滚动穿透
- `/about/` 关于页（`src/pages/about.astro`）：两行大标题、照片视差、三栏能力介绍、KOSX 经历与暗色联系页脚
- `/wechat/` 与 `/qq/`（`src/pages/wechat.astro`、`src/pages/qq.astro`）：微信与 QQ 二维码联系页（`public/qr-wechat.png`、`public/qr-qq.png`），支持互相切换与页转场动画
- `/404.html` 与 `/robots.txt`

全站导航共用 `src/components/Header.astro` 与 `src/lib/site-navigation.ts`（`Work / Hobby / About / Contact` 与语言切换，滚动下滑后收起为右上角圆形菜单）；联系页脚共用 `src/components/AboutFooter.astro`（Wechat、QQ、Telegram、X `/ @rebornnight`、`Get in touch` 默认前往 `/wechat/`，底部展示 GitHub 入口与 `UTC+08:00` 本地时间）。站内跳转与刷新转场位于 `PageTransition.astro`、`src/lib/page-transition.ts` 与 `src/config/page-transitions.ts`，并尊重系统的减少动态效果偏好（`prefers-reduced-motion`）。

## 日常内容与配置维护

### 更新 Hobby 清单与封面图

Hobby 条目统一维护在 `src/data/hobby.ts`（包含 `animeItems`、`movieItems`、`gameItems`、`bookItems` 与 `hobbyCategories`），对应封面存放在 `public/images/hobby/` 的四个分类目录中，当前已统一压缩为 `.webp` 格式。

新增或替换条目时：

1. 将封面放入 `public/images/hobby/<分类>/`（建议转为 `.webp` 以控制首屏加载体积）。
2. 在 `src/data/hobby.ts` 对应数组中更新或追加 `{ src, alt, title }`。
3. `/hobby/` 页面会自动读取首栏封面进行首屏预加载，无需手动修改页面模板。

### 修改项目与交付

精选项目（5 项）与 KOSX 社区协作项目（4 项）统一维护在 `src/config/projects.ts`，首页目录预览与 `/work/` 共用该配置。

### 修改地球坐标与城市照片

地球展示位置维护在 `src/config/globe-locations.ts`（当前配置为重庆 `Chongqing` 与江西 `Jiangxi`），世界地图矢量数据位于 `public/data/countries.json`。

### 修改个人信息与社交链接

编辑 `src/config/site.ts`：

- 名称、简介与关键词在 `siteConfig` 中。
- `siteConfig.social` 维护 `x`、`github`、`telegram`、`email`、`wechat`、`qq`（`email` 为空时页面不会显示入口）。
- `PUBLIC_SITE_URL` 默认为 `https://rebornnight.github.io`，用于生成 canonical、Open Graph、X Card、结构化数据、`robots.txt` 与 sitemap 地址。

### 多语言与搜索元数据

界面双语对照文案维护在 `src/data/translations.json` 与 `src/lib/i18n.ts`；`BaseLayout.astro` 负责输出页面 `title`、`description`、Open Graph 及 JSON-LD 结构化数据。

## 部署与上线

### GitHub Pages（当前主部署方式）

仓库内置 `.github/workflows/deploy.yml`：推送至 `main` 分支（或手动触发 workflow）后，会自动使用 Node.js 20 安装依赖、注入 `PUBLIC_SITE_URL=https://rebornnight.github.io` 执行 `npm run build`，并将 `./dist` 发布到 GitHub Pages。

### 其他静态平台（Vercel / Netlify / Cloudflare Pages）

- Build command：`npm run build`
- Output directory：`dist`
- Node.js：`20.x`
- 环境变量：`PUBLIC_SITE_URL=https://你的正式域名`（若使用自定义域名跳转，可一并检查根目录 `vercel.json`）
