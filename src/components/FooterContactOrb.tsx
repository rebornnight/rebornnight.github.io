'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import CircularText from './CircularText';

type SiteLanguage = 'en' | 'zh-CN';

const RING_COPY: Record<SiteLanguage, string> = {
  en: 'GET*IN*TOUCH*',
  'zh-CN': '保持联系*一起做点酷东西*'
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

const getInitialDiameter = (): number => {
  if (typeof window === 'undefined') return 168;
  if (window.innerWidth <= 600) return 132;
  if (window.innerWidth <= 840) return 152;
  return Math.round(Math.min(192, Math.max(156, window.innerWidth * 0.13)));
};

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const FooterContactOrb = () => {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const [lang, setLang] = useState<SiteLanguage>('en');
  const [diameter, setDiameter] = useState<number>(getInitialDiameter);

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

  useIsomorphicLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const syncSize = () => {
      const w = host.clientWidth;
      if (w > 40) {
        const next = Math.round(w);
        setDiameter(prev => (prev === next ? prev : next));
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const ringSize = Math.max(96, diameter - 4);
  const fontSize = Math.max(16, Math.round(ringSize * (lang === 'zh-CN' ? 0.165 : 0.185)));
  const iconSize = Math.max(28, Math.round(ringSize * 0.3));

  // The orb sits inside a link: a drag-to-spin must not turn into a click
  // navigation on release, while a plain tap/click still follows the link.
  const handlePointerDownCapture = (event: ReactPointerEvent<HTMLSpanElement>) => {
    dragStartRef.current = { x: event.clientX, y: event.clientY };
    suppressClickRef.current = false;
  };

  const handlePointerUpCapture = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) {
      suppressClickRef.current = true;
    }
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLSpanElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <span
      ref={hostRef}
      className="footer-contact-orb"
      data-preserve-language
      onPointerDownCapture={handlePointerDownCapture}
      onPointerUpCapture={handlePointerUpCapture}
      onClickCapture={handleClickCapture}
    >
      <CircularText
        text={RING_COPY[lang]}
        onHover="speedUp"
        direction="clockwise"
        spinDuration={18}
        size={ringSize}
        fontSize={fontSize}
        fontWeight={800}
        color="#fdfdfd"
        ring={false}
        hoverTilt={18}
        draggable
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
            d="M17 7L7 17M15 17H7V9"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </CircularText>
    </span>
  );
};

export default FooterContactOrb;
