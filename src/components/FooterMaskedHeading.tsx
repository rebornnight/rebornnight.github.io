'use client';

import { useEffect, useRef, useState } from 'react';
import MaskedHeading from './MaskedHeading';

type SiteLanguage = 'en' | 'zh-CN';

const HEADING_COPY: Record<SiteLanguage, string> = {
  en: 'Let’s make something real.',
  'zh-CN': '一起做点 真实的东西。'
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

// Match the original heading size: clamp(40px, min(6.125vw, 12svh), 122px),
// and 10vw on small screens. MaskedHeading sizes type as a fraction of its
// container width, so convert the target size into that fraction.
const targetTextScale = (containerWidth: number): number => {
  if (!containerWidth) return 0.09;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fontSize = vw <= 600 ? vw * 0.1 : Math.min(122, Math.max(40, Math.min(vw * 0.06125, vh * 0.12)));
  return fontSize / containerWidth;
};

const FooterMaskedHeading = () => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<SiteLanguage>('en');
  const [textScale, setTextScale] = useState(0.09);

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

    const syncScale = () => setTextScale(targetTextScale(host.clientWidth));
    syncScale();
    const observer = new ResizeObserver(syncScale);
    observer.observe(host);
    window.addEventListener('resize', syncScale);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncScale);
    };
  }, []);

  return (
    <div ref={hostRef} className="footer-masked-heading" data-preserve-language>
      <img src="/rebornnight-avatar.png" alt="" width="80" height="80" />
      <MaskedHeading
        key={lang}
        text={HEADING_COPY[lang]}
        tag="h2"
        mediaType="video"
        src="https://www.reactbits.dev/assets/video/masked-heading.mp4"
        align="left"
        weight={400}
        tracking={-0.035}
        lineHeight={1.06}
        textScale={textScale}
      />
    </div>
  );
};

export default FooterMaskedHeading;
