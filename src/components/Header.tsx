'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useState } from 'react';
import { Globe, Menu, Moon, Sun, X } from 'lucide-react';

const NAV = [['content', 'schedule'], ['mcp', 'mcp'], ['automations', 'instagram-automation'], ['funnels', 'funnel'], ['support', 'agents-showcase'], ['plans', 'pricing'], ['faq', 'faq']];

export default function Header() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const toggleTheme = () => {
    const html = document.documentElement;
    const theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
    html.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  };

  return (
    <header className="header">
      <div className="header-bar">
        <Link href="/" className="logo">
          <img src="/logo.png" alt="" width={52} height={52} />
          AutomateFlow
        </Link>

        <nav id="menu" className="nav" data-open={open}>
          {NAV.map(([key, id]) => (
            <Link key={id} href={`/#${id}`} onClick={() => setOpen(false)}>{t(key)}</Link>
          ))}
          <a href="https://app.automateflow.chat/accounts/login/" className="nav-login">{t('login')}</a>
        </nav>

        <div className="header-actions">
          <label className="lang">
            <Globe size={18} aria-hidden="true" />
            <select
              aria-label={t('selectLanguage')}
              value={locale}
              onChange={(e) => router.replace(pathname, { locale: e.target.value as 'en' | 'pt' | 'es' })}
            >
              <option value="pt">Português</option>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </label>
          <button type="button" className="icon-btn theme-btn" onClick={toggleTheme} aria-label={t('theme')}>
            <Moon size={18} /><Sun size={18} />
          </button>
          <a href="https://app.automateflow.chat/accounts/login/" className="login">{t('login')}</a>
          <a href="https://app.automateflow.chat/accounts/signup/" className="btn btn-primary btn-sm">{t('startFree')}</a>
          <button type="button" className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" aria-label={t('menu')}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </header>
  );
}
