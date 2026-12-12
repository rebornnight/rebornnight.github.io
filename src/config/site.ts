export const SITE_URL =
  import.meta.env.PUBLIC_SITE_URL || "https://rebornnight.github.io";

export const siteConfig = {
  name: "rebornnight",
  chineseName: "rebornnight",
  displayName: "rebornnight",
  title: "rebornnight | AI Projects, Writing & Experiments",
  description:
    "Explore rebornnight's AI projects, open-source tools and writing, with field notes from learning, building and collaborating beyond school.",
  tagline: "在喧嚣中保持理智，在数字世界中探索同步。",
  language: "en",
  locale: "en_US",
  siteUrl: SITE_URL,
  social: {
    x: "https://x.com/rebornnight",
    github: "https://github.com/rebornnight",
    telegram: "https://t.me/reborn_night",
    // TODO: 有公开联系邮箱后填入 mailto: 链接；为空时页面不会显示入口。
    email: "",
    wechat: "/wechat/",
    qq: "/qq/"
  },
  kosx: {
    name: "KOSX.ai",
    url: "https://kosx.ai"
  },
  keywords: [
    "rebornnight",
    "AI个人成长",
    "07后",
    "学习系统",
    "Building in public",
    "个人系统",
    "AI创业",
    "Web3学习"
  ]
} as const;

/**
 * Hero 字符场用到的两个文字常量。
 * MASK_WORD   —— 画布遮罩形状（对应 .static-name 的品牌名）
 * FLUID_TEXT  —— 铺满 hero 背景的字符序列（空格会留白）
 */
export const MASK_WORD = "rebornnight";
export const FLUID_TEXT = "rebornnight";
