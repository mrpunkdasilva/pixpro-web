import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { LanguageService, SUPPORTED_LANGUAGES } from '@core/i18n';

describe('LanguageService', () => {
  let service: LanguageService;
  let translate: TranslateService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideTranslateService({ fallbackLang: 'pt-BR' })] });
    translate = TestBed.inject(TranslateService);
    service = TestBed.inject(LanguageService);
  });

  afterEach(() => localStorage.clear());

  it('exposes the supported languages', () => {
    expect(service.languages).toBe(SUPPORTED_LANGUAGES);
    expect(service.languages).toEqual(['pt-BR', 'en']);
  });

  it('defaults to english when the browser locale is english', () => {
    expect(service.current()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('setLanguage switches the active language and persists it', () => {
    const useSpy = jest.spyOn(translate, 'use');

    service.setLanguage('pt-BR');

    expect(service.current()).toBe('pt-BR');
    expect(localStorage.getItem('pixpro.lang')).toBe('pt-BR');
    expect(document.documentElement.lang).toBe('pt-BR');
    expect(useSpy).toHaveBeenCalledWith('pt-BR');
  });

  it('setLanguage is a no-op for the current language', () => {
    const useSpy = jest.spyOn(translate, 'use');

    service.setLanguage(service.current());

    expect(useSpy).not.toHaveBeenCalled();
  });

  it('restores the persisted language on construction', () => {
    localStorage.setItem('pixpro.lang', 'pt-BR');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTranslateService({ fallbackLang: 'pt-BR' })] });
    const restored = TestBed.inject(LanguageService);

    expect(restored.current()).toBe('pt-BR');
  });

  it('falls back to browser detection when storage is unavailable', () => {
    const removeItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTranslateService({ fallbackLang: 'pt-BR' })] });
    const restored = TestBed.inject(LanguageService);

    expect(restored.current()).toBe('en');
    removeItem.mockRestore();
  });

  it('isSupported validates language codes', () => {
    expect(service.isSupported('pt-BR')).toBe(true);
    expect(service.isSupported('en')).toBe(true);
    expect(service.isSupported('fr')).toBe(false);
  });
});
