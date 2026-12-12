import type { FlexCarouselItem } from "../components/FlexCarousel";

export interface HobbyCategory {
  slug: "anime" | "movies" | "games" | "books";
  number: string;
  title: string;
  description: string;
  href: string;
  /** Optional custom items for this section's FlexCarousel; omits to use FlexCarousel defaults. */
  items?: FlexCarouselItem[];
}

const animeItems: FlexCarouselItem[] = [
  {
    src: "/images/hobby/anime/01-attack-on-titan.jpg",
    wideSrc: "/images/hobby/anime/01-attack-on-titan-wide.jpg",
    alt: "Attack on Titan",
    title: "Attack on Titan"
  },
  {
    src: "/images/hobby/anime/02-vinland-saga.jpg",
    wideSrc: "/images/hobby/anime/02-vinland-saga-wide.jpg",
    alt: "Vinland Saga",
    title: "Vinland Saga"
  },
  {
    src: "/images/hobby/anime/03-berserk-anime.jpg",
    wideSrc: "/images/hobby/anime/03-berserk-wide.jpg",
    alt: "Berserk",
    title: "Berserk"
  },
  {
    src: "/images/hobby/anime/04-higurashi.jpg",
    wideSrc: "/images/hobby/anime/04-higurashi-wide.jpg",
    alt: "Higurashi: When They Cry",
    title: "Higurashi: When They Cry"
  },
  {
    src: "/images/hobby/anime/05-devilman-crybaby.png",
    wideSrc: "/images/hobby/anime/05-devilman-crybaby-wide.jpg",
    alt: "Devilman Crybaby",
    title: "Devilman Crybaby"
  },
  {
    src: "/images/hobby/anime/06-death-note.jpg",
    wideSrc: "/images/hobby/anime/06-death-note-wide.jpg",
    alt: "Death Note",
    title: "Death Note"
  },
  {
    src: "/images/hobby/anime/07-steins-gate.jpg",
    wideSrc: "/images/hobby/anime/07-steins-gate-wide.jpg",
    alt: "Steins;Gate",
    title: "Steins;Gate"
  },
  {
    src: "/images/hobby/anime/08-fire-punch.jpg",
    wideSrc: "/images/hobby/anime/08-fire-punch-wide.jpg",
    alt: "Fire Punch",
    title: "Fire Punch"
  },
  {
    src: "/images/hobby/anime/09-parasyte.jpg",
    wideSrc: "/images/hobby/anime/09-parasyte-wide.jpg",
    alt: "Parasyte: The Maxim",
    title: "Parasyte: The Maxim"
  }
];

export const hobbyCategories: HobbyCategory[] = [
  {
    slug: "anime",
    number: "01",
    title: "Anime",
    description: "Anime series, films, and favorite scenes.",
    href: "/hobby/anime/",
    items: animeItems
  },
  {
    slug: "movies",
    number: "02",
    title: "Movies",
    description: "Feature films, shorts, and viewing notes.",
    href: "/hobby/movies/"
  },
  {
    slug: "games",
    number: "03",
    title: "Games",
    description: "Games played, mechanics, and thoughts.",
    href: "/hobby/games/"
  },
  {
    slug: "books",
    number: "04",
    title: "Books",
    description: "Books read, excerpts, and scattered notes.",
    href: "/hobby/books/"
  }
];
