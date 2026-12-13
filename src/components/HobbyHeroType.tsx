'use client';

import { useEffect, useState } from 'react';
import TextType from './TextType';

type SiteLanguage = 'en' | 'zh-CN';

const COPY: Record<SiteLanguage, string[]> = {
  en: ['Feeling bored?', 'Why not try these...'],
  'zh-CN': ['感到无聊枯燥?', '不妨试试这些...']
};

const readLanguage = (): SiteLanguage => {
  if (typeof window === 'undefined') return 'en';
  if (document.documentElement.lang === 'zh-CN') return 'zh-CN';
  try {
    return localStorage.getItem('rebornnight-language') === 'zh-CN' ? 'zh-CN' : 'en';
  } catch {
    return 'en';
  }
};

const HobbyHeroType = () => {
  const [lang, setLang] = useState<SiteLanguage>('en');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setLang(readLanguage());
    setMounted(true);

    const onLanguageChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setLang(detail === 'zh-CN' ? 'zh-CN' : 'en');
    };

    window.addEventListener('site:languagechange', onLanguageChange);
    return () => {
      window.removeEventListener('site:languagechange', onLanguageChange);
    };
  }, []);

  if (!mounted) {
    return (
      <h1 className="hobby-hero-title" data-preserve-language aria-label="Feeling bored? Why not try these...">
        &nbsp;
      </h1>
    );
  }

  return (
    <h1 className="hobby-hero-title" data-preserve-language lang={lang}>
      <TextType
        key={lang}
        as="span"
        text={COPY[lang]}
        initialDelay={3000}
        typingSpeed={lang === 'zh-CN' ? 110 : 75}
        deletingSpeed={lang === 'zh-CN' ? 60 : 40}
        pauseDuration={1400}
        deletePauseDuration={220}
        loopDelay={5000}
        loop
        showCursor
        cursorCharacter="|"
        cursorBlinkDuration={0.5}
      />
    </h1>
  );
};

export default HobbyHeroType;
