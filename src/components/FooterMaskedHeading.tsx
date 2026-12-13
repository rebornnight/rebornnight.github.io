'use client';

import { useEffect, useRef, useState } from 'react';
import MaskedHeading from './MaskedHeading';

type SiteLanguage = 'en' | 'zh-CN';

// Original two-line layout, kept as two explicit lines so the masked
// heading can never collapse into one overflowing line.
const HEADING_LINES: Record<SiteLanguage, [string, string]> = {
  en: ['Let’s make', 'something real.'],
  'zh-CN': ['一起做点', '真实的东西。']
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

// Original heading size: clamp(40px, min(6.125vw, 12svh), 122px),
// and 10vw on small screens.
const targetFontSize = (): number => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return vw <= 600 ? vw * 0.1 : Math.min(122, Math.max(40, Math.min(vw * 0.06125, vh * 0.12)));
};

const FooterMaskedHeading = () => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [lang, setLang] = useState<SiteLanguage>('en');
  const [metrics, setMetrics] = useState({ fontSize: 48, hostWidth: 800, gap: 25 });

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

    const sync = () => {
      setMetrics({
        fontSize: targetFontSize(),
        hostWidth: host.clientWidth || 800,
        gap: window.innerWidth <= 600 ? 12 : 25
      });
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(host);
    window.addEventListener('resize', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  const { fontSize, hostWidth, gap } = metrics;
  const avatarSize = Math.round(fontSize * 0.95);
  const firstLineWidth = Math.max(120, hostWidth - avatarSize - gap);
  const [firstLine, secondLine] = HEADING_LINES[lang];

  const sharedProps = {
    tag: 'h2',
    mediaType: 'video' as const,
    src: 'https://www.reactbits.dev/assets/video/masked-heading.mp4',
    align: 'left' as const,
    weight: 600,
    tracking: -0.02,
    lineHeight: 1.06
  };

  return (
    <div ref={hostRef} className="footer-masked-heading" data-preserve-language>
      <div className="footer-masked-heading__line" style={{ gap }}>
        <img
          src="/rebornnight-avatar.png"
          alt=""
          width={avatarSize}
          height={avatarSize}
          style={{ width: avatarSize, height: avatarSize }}
        />
        <MaskedHeading
          key={`${lang}-first`}
          text={firstLine}
          textScale={fontSize / firstLineWidth}
          {...sharedProps}
        />
      </div>
      <MaskedHeading
        key={`${lang}-second`}
        text={secondLine}
        textScale={fontSize / hostWidth}
        {...sharedProps}
      />
    </div>
  );
};

export default FooterMaskedHeading;
