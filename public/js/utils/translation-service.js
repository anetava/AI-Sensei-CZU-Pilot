// public/js/utils/translation-service.js

// Konfigurácia podporovaných jazykov
export const SUPPORTED_LANGUAGES = [
    { code: 'cs', name: 'Čeština', flag: '🇨🇿' },
    { code: 'pt-br', name: 'Português', flag: '🇧🇷' },
    { code: 'en', name: 'English', flag: '🇬🇧' }
];

export class TranslationService {
    constructor() {
        this.currentLanguage = localStorage.getItem('app_language') || 'cs';
        this.translations = {};
        this.czechTranslations = null;
        this.loadVersion = 0;
        this.listeners = [];
        this.isLoaded = false;
    }

    async init() {
        if (this.isLoaded) return;
        await this.loadTranslations(this.currentLanguage);
    }

    async readCatalog(lang) {
        try {
            const response = await fetch(`/locales/${lang}.json`, { cache: 'no-cache' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (error) {
            console.warn(`TranslationService: Could not load '${lang}'`, error);
            return null;
        }
    }

    async loadTranslations(language) {
        const lang = SUPPORTED_LANGUAGES.some(item => item.code === language) ? language : 'cs';
        const version = ++this.loadVersion;
        const [requested, fallback] = await Promise.all([
            this.readCatalog(lang),
            lang === 'cs' ? null : this.czechTranslations || this.readCatalog('cs')
        ]);
        if (version !== this.loadVersion) return;
        this.czechTranslations = (lang === 'cs' ? requested : fallback) || this.czechTranslations;
        if (!requested && !this.czechTranslations) return;
        this.translations = requested || this.czechTranslations;
        this.currentLanguage = requested ? lang : 'cs';
        this.isLoaded = true;
        document.documentElement.lang = this.currentLanguage === 'pt-br' ? 'pt-BR' : this.currentLanguage;
        localStorage.setItem('app_language', this.currentLanguage);
        this.notifyListeners();
    }

    async changeLanguage(lang) {
        await this.loadTranslations(lang);
    }

    t(key, paramsOrFallback) {
        const path = key.split('.');
        const lookup = catalog => path.reduce((entry, part) =>
            entry && Object.hasOwn(entry, part) ? entry[part] : undefined, catalog);
        const value = lookup(this.translations) ?? lookup(this.czechTranslations);
        if (typeof value !== 'string') {
            return typeof paramsOrFallback === 'string' ? paramsOrFallback : key;
        }
        if (!paramsOrFallback || typeof paramsOrFallback !== 'object') return value;
        return value.replace(/\{(\w+)\}/g, (token, name) =>
            Object.hasOwn(paramsOrFallback, name) ? String(paramsOrFallback[name]) : token);
    }

    subscribe(callback) {
        this.listeners.push(callback);
        // Hneď zavoláme callback s aktuálnym jazykom
        callback(this.currentLanguage);
        return () => {
            this.listeners = this.listeners.filter(cb => cb !== callback);
        };
    }

    notifyListeners() {
        this.listeners.forEach(cb => cb(this.currentLanguage));
    }
}

// Exportujeme inštanciu (Singleton)
export const translationService = new TranslationService();
