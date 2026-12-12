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
    alt: "Attack on Titan",
    title: "Attack on Titan"
  },
  {
    src: "/images/hobby/anime/02-vinland-saga.jpg",
    alt: "Vinland Saga",
    title: "Vinland Saga"
  },
  {
    src: "/images/hobby/anime/03-berserk-anime.jpg",
    alt: "Berserk",
    title: "Berserk"
  },
  {
    src: "/images/hobby/anime/04-higurashi.jpg",
    alt: "Higurashi: When They Cry",
    title: "Higurashi: When They Cry"
  },
  {
    src: "/images/hobby/anime/05-devilman-crybaby.png",
    alt: "Devilman Crybaby",
    title: "Devilman Crybaby"
  },
  {
    src: "/images/hobby/anime/06-death-note.jpg",
    alt: "Death Note",
    title: "Death Note"
  },
  {
    src: "/images/hobby/anime/07-steins-gate.jpg",
    alt: "Steins;Gate",
    title: "Steins;Gate"
  },
  {
    src: "/images/hobby/anime/08-fire-punch.jpg",
    alt: "Fire Punch",
    title: "Fire Punch"
  },
  {
    src: "/images/hobby/anime/09-parasyte.jpg",
    alt: "Parasyte: The Maxim",
    title: "Parasyte: The Maxim"
  }
];

export const movieItems: FlexCarouselItem[] = [
  {
    src: "/images/hobby/movies/01-farewell-my-concubine.jpg",
    alt: "Farewell My Concubine theatrical poster and widescreen cover",
    title: "Farewell My Concubine"
  },
  {
    src: "/images/hobby/movies/02-the-shawshank-redemption.jpg",
    alt: "The Shawshank Redemption theatrical poster and horizontal cover",
    title: "The Shawshank Redemption"
  },
  {
    src: "/images/hobby/movies/03-to-live.jpg",
    alt: "To Live landscape poster and alternate horizontal cover",
    title: "To Live"
  },
  {
    src: "/images/hobby/movies/04-teahouse.jpg",
    alt: "Teahouse theatrical poster and horizontal illustrated cover",
    title: "Teahouse"
  },
  {
    src: "/images/hobby/movies/05-a-chinese-odyssey-wide.jpg",
    wideSrc: "/images/hobby/movies/05-a-chinese-odyssey.jpg",
    alt: "A Chinese Odyssey square cover and widescreen painted poster",
    title: "A Chinese Odyssey"
  },
  {
    src: "/images/hobby/movies/06-the-invisible-guest.jpg",
    alt: "The Invisible Guest theatrical poster and horizontal cover",
    title: "The Invisible Guest"
  },
  {
    src: "/images/hobby/movies/07-the-truman-show.jpg",
    alt: "The Truman Show mosaic horizontal poster and sky staircase cover",
    title: "The Truman Show"
  },
  {
    src: "/images/hobby/movies/08-witness-for-the-prosecution.jpg",
    alt: "Witness for the Prosecution theatrical poster and vintage quad poster",
    title: "Witness for the Prosecution"
  },
  {
    src: "/images/hobby/movies/09-identity.jpg",
    alt: "Identity horizontal poster and neon motel widescreen cover",
    title: "Identity"
  },
  {
    src: "/images/hobby/movies/10-the-butterfly-effect.jpg",
    alt: "The Butterfly Effect theatrical poster and horizontal wings cover",
    title: "The Butterfly Effect"
  },
  {
    src: "/images/hobby/movies/11-shutter-island.jpg",
    alt: "Shutter Island quad poster and lighthouse horizontal cover",
    title: "Shutter Island"
  },
  {
    src: "/images/hobby/movies/12-inception.jpg",
    alt: "Inception theatrical poster and horizontal cityscape banner",
    title: "Inception"
  },
  {
    src: "/images/hobby/movies/13-memento.jpg",
    alt: "Memento horizontal Polaroid cover and UK quad poster",
    title: "Memento"
  }
];

export const gameItems: FlexCarouselItem[] = [
  {
    src: "/images/hobby/games/01-it-takes-two.jpg",
    alt: "It Takes Two vertical cover and widescreen dandelion cover",
    title: "It Takes Two"
  },
  {
    src: "/images/hobby/games/02-detroit-become-human.jpg",
    alt: "Detroit: Become Human vertical cover and horizontal trio key art",
    title: "Detroit: Become Human"
  },
  {
    src: "/images/hobby/games/03-unheard.jpg",
    alt: "Unheard: Voices of Crime horizontal cover and Black-Faced Guanyin cover",
    title: "Unheard: Voices of Crime"
  },
  {
    src: "/images/hobby/games/04-cyberpunk-2077.jpg",
    alt: "Cyberpunk 2077 vertical cover and widescreen Night City key art",
    title: "Cyberpunk 2077"
  },
  {
    src: "/images/hobby/games/05-red-dead-redemption-2.jpg",
    alt: "Red Dead Redemption 2 square box cover and crimson horizon banner",
    title: "Red Dead Redemption 2"
  },
  {
    src: "/images/hobby/games/06-phantom-blade-zero.jpg",
    alt: "Phantom Blade Zero vertical poster and dusk calligraphy cover",
    title: "Phantom Blade Zero"
  },
  {
    src: "/images/hobby/games/07-black-myth-wukong.jpg",
    alt: "Black Myth: Wukong Destined One cover and golden armor banner",
    title: "Black Myth: Wukong"
  },
  {
    src: "/images/hobby/games/08-to-the-moon.jpg",
    alt: "To the Moon vertical cover and starry crescent moon banner",
    title: "To the Moon"
  },
  {
    src: "/images/hobby/games/09-escape-the-backrooms.jpg",
    alt: "Escape the Backrooms dark corridor cover and yellow hallway cover",
    title: "Escape the Backrooms"
  },
  {
    src: "/images/hobby/games/10-resident-evil-4.jpg",
    alt: "Resident Evil 4 vertical box cover and widescreen key art",
    title: "Resident Evil 4"
  },
  {
    src: "/images/hobby/games/11-dying-light.jpg",
    alt: "Dying Light daylight cover and nocturnal rooftop banner",
    title: "Dying Light"
  },
  {
    src: "/images/hobby/games/12-chained-together.jpg",
    alt: "Chained Together vertical cover and top-down horizontal cover",
    title: "Chained Together"
  },
  {
    src: "/images/hobby/games/13-paranormal-hk.jpg",
    alt: "Paranormal HK Kowloon neon cover and crimson opera cover",
    title: "Paranormal HK"
  }
];

const bookItems: FlexCarouselItem[] = [
  {
    src: "/images/hobby/books/01-dream-of-the-red-chamber.jpg",
    alt: "Dream of the Red Chamber book cover",
    title: "Dream of the Red Chamber"
  },
  {
    src: "/images/hobby/books/02-one-hundred-years-of-solitude.jpg",
    alt: "One Hundred Years of Solitude book cover",
    title: "One Hundred Years of Solitude"
  },
  {
    src: "/images/hobby/books/03-romance-of-the-three-kingdoms.jpg",
    alt: "Romance of the Three Kingdoms vertical book cover",
    title: "Romance of the Three Kingdoms"
  },
  {
    src: "/images/hobby/books/04-the-little-prince.jpg",
    alt: "The Little Prince book cover",
    title: "The Little Prince"
  },
  {
    src: "/images/hobby/books/05-no-longer-human.jpg",
    alt: "No Longer Human vertical book cover",
    title: "No Longer Human"
  },
  {
    src: "/images/hobby/books/06-brothers.jpg",
    alt: "Brothers by Yu Hua book cover",
    title: "Brothers"
  },
  {
    src: "/images/hobby/books/07-to-live.jpg",
    alt: "To Live by Yu Hua vertical book cover",
    title: "To Live"
  },
  {
    src: "/images/hobby/books/08-the-moon-and-sixpence.jpg",
    alt: "The Moon and Sixpence book cover",
    title: "The Moon and Sixpence"
  },
  {
    src: "/images/hobby/books/09-the-three-body-problem.jpg",
    alt: "The Three-Body Problem vertical book cover",
    title: "The Three-Body Problem"
  },
  {
    src: "/images/hobby/books/10-diary-of-a-madman.jpg",
    alt: "Diary of a Madman book cover",
    title: "Diary of a Madman"
  },
  {
    src: "/images/hobby/books/11-the-razors-edge.jpg",
    alt: "The Razor's Edge vertical book cover",
    title: "The Razor's Edge"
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
    href: "/hobby/movies/",
    items: movieItems
  },
  {
    slug: "games",
    number: "03",
    title: "Games",
    description: "Games played, mechanics, and thoughts.",
    href: "/hobby/games/",
    items: gameItems
  },
  {
    slug: "books",
    number: "04",
    title: "Books",
    description: "Books read, excerpts, and scattered notes.",
    href: "/hobby/books/",
    items: bookItems
  }
];
