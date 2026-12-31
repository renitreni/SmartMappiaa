// ---------------------------------------------------------------------
// English / Arabic.
//
// tr('English text') returns the Arabic when Arabic is on. The English text
// is the key, so a missing translation shows English, never a blank or a code
// name. Values go in braces: tr('Hello {name}', { name }); a value may be a
// React element, and then the result can only be used as page content.
//
// The language is fixed while a page is open: LanguageToggle saves the choice
// and reloads. That is what lets tr() be used in plain constants. boot.jsx
// loads the Arabic text before anything else, and the script in index.html
// sets the page direction before first paint. Keep the key in step with it.
// ---------------------------------------------------------------------
import { createElement, Fragment } from 'react';

const KEY = 'sm_lang';

function readLang() {
  try {
    return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export const lang = readLang();
export const isRTL = lang === 'ar';
// For dates and numbers. Undefined in English, where each call keeps its own
// format. Arabic asks for normal digits and the Gregorian calendar, because
// plain 'ar-SA' gives Hijri dates.
export const LOCALE = isRTL ? 'ar-u-nu-latn-ca-gregory' : undefined;

// Each language is written in its own script, so it can be found by someone
// who cannot read the other. `short` is for crowded phone headers.
export const OTHER_LANGUAGE = isRTL
  ? { id: 'en', label: 'English', short: 'EN' }
  : { id: 'ar', label: 'العربية', short: 'عربي' };

let messages = {};
export function setMessages(next) {
  messages = next || {};
}

export function setLang(next) {
  try {
    localStorage.setItem(KEY, next === 'ar' ? 'ar' : 'en');
  } catch {
    return; // private mode: nothing to come back to after a reload
  }
  window.location.reload();
}

const isEmpty = (value) => value == null || typeof value === 'boolean';
// Keeps a phone number, code or English name in order inside Arabic text.
const isolate = (value) => (isRTL && value !== '' ? `\u2068${value}\u2069` : String(value));

function fill(text, vars) {
  const parts = text.split(/\{(\w+)\}/);
  let plain = true;
  const out = parts.map((part, i) => {
    if (i % 2 === 0) return part;
    if (!(part in vars)) return `{${part}}`;
    const value = vars[part];
    if (isEmpty(value)) return '';
    if (typeof value === 'object') {
      plain = false;
      return createElement(Fragment, { key: i }, value);
    }
    return isolate(value);
  });
  return plain ? out.join('') : out.filter((part) => part !== '');
}

export function tr(text, vars) {
  if (typeof text !== 'string') return text;
  const found = isRTL && Object.hasOwn(messages, text) ? messages[text] : text;
  return vars ? fill(found, vars) : found;
}

// A status word or an amount inside a server message.
const valueOf = (word) => (/^SAR [\d.,]+$/.test(word) ? tr('SAR {amount}', { amount: word.slice(4) }) : tr(word));

// Messages written by the server arrive complete, with the numbers already in
// them, so those are matched against the texts that have {values}.
let patterns = null;
export function trServer(text) {
  if (!isRTL || typeof text !== 'string' || Object.hasOwn(messages, text)) return tr(text);
  patterns ??= Object.keys(messages)
    .filter((key) => key.includes('{') && key.replace(/\{\w+\}/g, '').length >= 8)
    .map((key) => {
      const names = [];
      const source = key.split(/\{(\w+)\}/).map((part, i) => {
        if (i % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        names.push(part);
        return '(.+?)';
      }).join('');
      return { key, names, re: new RegExp(`^${source}$`) };
    });
  for (const { key, names, re } of patterns) {
    const match = re.exec(text);
    if (match) return tr(key, Object.fromEntries(names.map((name, i) => [name, valueOf(match[i + 1])])));
  }
  return text;
}
