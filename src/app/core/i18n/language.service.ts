import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

const STORAGE_KEY = 'pixpro.lang';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);

  readonly languages = SUPPORTED_LANGUAGES;
  readonly current = signal<Language>(resolveInitialLanguage());

  constructor() {
    this.translate.use(this.current());
    this.applyHtmlLang(this.current());
  }

  setLanguage(lang: Language): void {
    if (lang === this.current()) {
      return;
    }
    this.current.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* storage unavailable (private mode) — keep in-memory only */
    }
    this.translate.use(lang);
    this.applyHtmlLang(lang);
  }

  isSupported(value: string): value is Language {
    return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
  }

  private applyHtmlLang(lang: Language): void {
    document.documentElement.lang = lang;
  }
}

function resolveInitialLanguage(): Language {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  if (stored) {
    if ((SUPPORTED_LANGUAGES as readonly string[]).includes(stored)) {
      return stored as Language;
    }
    if (stored.toLowerCase().startsWith('pt')) {
      return 'pt-BR';
    }
    if (stored.toLowerCase().startsWith('en')) {
      return 'en';
    }
  }
  const browser = typeof navigator !== 'undefined' ? navigator.language : 'pt-BR';
  return browser.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}
