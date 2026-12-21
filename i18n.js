// 言語設定（ゲームは15言語、Web サイトのページは日本語・英語）
window.SushiLang = (() => {
  'use strict';
  const KEY = 'sushi-lang';
  const SUPPORTED = ['ja', 'en', 'es', 'pt', 'de', 'fr', 'it', 'ko', 'zh-TW', 'id', 'ru', 'vi', 'tr', 'th', 'ar'];

  // "pt-BR" → "pt"、"zh-Hant-TW" → "zh-TW"、"in" → "id" のように、対応している言語のコードにそろえる
  function normalize(code) {
    if (!code) return null;
    const c = String(code).toLowerCase().replace('_', '-');
    if (c.startsWith('zh')) return 'zh-TW';
    if (c === 'in' || c.startsWith('in-')) return 'id';
    const base = c.split('-')[0];
    return SUPPORTED.find(s => s.toLowerCase() === base) || null;
  }
  function saved() { try { return normalize(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* ignore */ } }
  // 端末の言語（優先順に見て、最初に対応しているもの）。どれもなければ英語
  function browser() {
    const list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (const l of list) { const n = normalize(l); if (n) return n; }
    return 'en';
  }

  // ページ固有の言語（<html data-page-lang="en">）があればそれを優先
  const pageLang = normalize(document.documentElement.getAttribute('data-page-lang'));
  const q = normalize(new URLSearchParams(location.search).get('lang'));
  const lang = pageLang || q || saved() || browser();
  if (pageLang || q) save(lang);
  document.documentElement.lang = lang;

  return { lang, save, saved, browser, normalize, SUPPORTED, isEn: lang === 'en', isJa: lang === 'ja' };
})();
