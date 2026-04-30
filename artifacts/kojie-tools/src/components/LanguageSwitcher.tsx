import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, setStoredLang, type LangCode } from '@/lib/i18n';

interface Props {
  className?: string;
}

export function LanguageSwitcher({ className = '' }: Props) {
  const { i18n } = useTranslation();
  const current = i18n.language as LangCode;
  const other = SUPPORTED_LANGUAGES.find(l => l.code !== current);
  if (!other) return null;

  return (
    <button
      onClick={() => { setStoredLang(other.code); i18n.changeLanguage(other.code); }}
      className={`text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded border border-transparent hover:border-border ${className}`}
      aria-label={`Switch to ${other.label}`}
    >
      {other.nativeLabel}
    </button>
  );
}
