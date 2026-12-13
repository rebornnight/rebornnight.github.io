'use client';

import { useEffect, useRef, useState } from 'react';
import CircularText from './CircularText';

type SiteLanguage = 'en' | 'zh-CN';

const RING_COPY: Record<SiteLanguage, string> = {
  en: 'GET IN TOUCH • GET IN TOUCH • ',
  'zh-CN': '保持联系 • 一起做点酷东西 • '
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

const FooterContactOrb = () => {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const [lang, setLang] = useState<SiteLanguage>('en');
  const [diameter, setDiameter] = useState(152);

  useEffect(() => {
    setLang(readLanguage());

    const onLanguageChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setLang(detail === 'zh-CN' ? 'zh-CN' : 'en');
    };

    window.addEventListener('site:languagechange', onLanguageChange);
    return () => {
      window.removeEventListener('site:languagechange', onLanguageChange);
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const syncSize = () => {
      const w = host.clientWidth;
      if (w > 40) setDiameter(Math.round(w));
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const ringSize = Math.max(88, diameter - 16);
  const fontSize = Math.max(10, Math.round(ringSize * (lang === 'zh-CN' ? 0.098 : 0.088)));
  const iconSize = Math.max(20, Math.round(ringSize * 0.22));

  return (
    <span ref={hostRef} className="footer-contact-orb" data-preserve-language>
      <CircularText
        text={RING_COPY[lang]}
        onHover="speedUp"
        direction="clockwise"
        spinDuration={18}
        size={ringSize}
        fontSize={fontSize}
        fontWeight={lang === 'zh-CN' ? 600 : 700}
        color="#fdfdfd"
        ring
        ringColor="rgba(253, 253, 253, 0.26)"
        hoverTilt={18}
        className="footer-contact-circular"
      >
        <svg
          className="footer-contact-orb-arrow"
          width={iconSize}
          height={iconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M7 17L17 7M9 7h8v8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </CircularText>
    </span>
  );
};

export default FooterContactOrb;
