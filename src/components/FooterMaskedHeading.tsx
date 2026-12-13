'use client';

import { useEffect, useState } from 'react';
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

const FooterMaskedHeading = () => {
  const [lang, setLang] = useState<SiteLanguage>('en');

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

  return (
    <div className="footer-masked-heading" data-preserve-language>
      <img src="/rebornnight-avatar.png" alt="" width="80" height="80" />
      <MaskedHeading
        key={lang}
        text={HEADING_COPY[lang]}
        tag="h2"
        src="/rebornnight-avatar.png"
        align="left"
        weight={600}
        tracking={-0.035}
        lineHeight={1.06}
        textScale={0.115}
        fillScale={1.3}
        parallax={22}
        drift={14}
        brightness={1.05}
        saturation={1.1}
        outline
        outlineColor="rgba(253, 253, 253, 0.35)"
        outlineWidth={1}
        reveal="rise"
        trigger="view"
      />
    </div>
  );
};

export default FooterMaskedHeading;
