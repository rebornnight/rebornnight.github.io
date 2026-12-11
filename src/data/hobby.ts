export interface HobbyNoteItem {
  id: string;
  title: string;
  summary: string;
  date: string;
  tag?: string;
}

export type HobbyCategoryKey = "anime" | "movies" | "games" | "books";

export interface HobbyCategorySection {
  key: HobbyCategoryKey;
  slug: string;
  label: string;
  englishLabel: string;
  description: string;
  items: HobbyNoteItem[];
}

export const HOBBY_LEAD = "当你感到无聊的时候，你可以看看...";

export const HOBBY_CATEGORIES: HobbyCategorySection[] = [
  {
    key: "anime",
    slug: "anime",
    label: "动漫",
    englishLabel: "Anime",
    description: "番剧、剧场版与动画短片记录。后续可直接在这里新增文章条目。",
    items: []
  },
  {
    key: "movies",
    slug: "movies",
    label: "电影",
    englishLabel: "Movies",
    description: "院线片、老片与纪录片观影随笔。后续可直接在这里新增文章条目。",
    items: []
  },
  {
    key: "games",
    slug: "games",
    label: "游戏",
    englishLabel: "Games",
    description: "通关体验、机制观察与游玩笔记。后续可直接在这里新增文章条目。",
    items: []
  },
  {
    key: "books",
    slug: "books",
    label: "书籍",
    englishLabel: "Books",
    description: "小说、随笔与技术/思想类书籍摘录与读后感。后续可直接在这里新增文章条目。",
    items: []
  }
];
