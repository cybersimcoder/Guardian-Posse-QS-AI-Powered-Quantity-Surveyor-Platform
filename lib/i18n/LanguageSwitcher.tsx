import React from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, setStoredLang, type LangCode } from './index';

interface Props {
  className?: string;
  variant?: 'minimal' | 'full';
}

export function LanguageSwitcher({ className = '', variant = 'minimal' }: Props) {
  const { i18n } = useTranslation();
  const current = i18n.language as LangCode;

  function switchTo(code: LangCode) {
    setStoredLang(code);
    i18n.changeLanguage(code);
  }

  if (variant === 'minimal') {
    const other = SUPPORTED_LANGUAGES.find(l => l.code !== current);
    if (!other) return null;
    return (
      <button
        onClick={() => switchTo(other.code)}
        className={`text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded border border-transparent hover:border-border ${className}`}
        aria-label={`Switch to ${other.label}`}
      >
        {other.nativeLabel}
      </button>
    );
  }

  return (
    <div className={`flex items-center gap-1 ${className}`} role="group" aria-label="Language selector">
      {SUPPORTED_LANGUAGES.map(lang => (
        <button
          key={lang.code}
          onClick={() => switchTo(lang.code)}
          className={`text-xs font-mono uppercase tracking-widest px-2 py-1 rounded transition-colors ${
            current === lang.code
              ? 'bg-primary/15 text-primary border border-primary/30'
              : 'text-muted-foreground hover:text-foreground border border-transparent hover:border-border'
          }`}
          aria-pressed={current === lang.code}
        >
          {lang.nativeLabel}
        </button>
      ))}
    </div>
  );
}
