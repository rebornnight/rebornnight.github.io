import type { NavItem } from "./page-transition";

export type ActivePage = "home" | "work" | "writing" | "about";

export const SITE_NAV_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Work", href: "/work/" },
  { label: "Hobby", href: "/writing/" },
  { label: "About", href: "/about/" }
];
