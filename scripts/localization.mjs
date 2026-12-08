import { MODULE_ID } from "./constants.mjs";

/**
 * Resolve a localized string via game.i18n with graceful fallback.
 * @param {string} key
 * @param {Record<string, string|number>} [data]
 * @param {string} [fallback]
 * @returns {string}
 */
export function localize(key, data, fallback) {
  const i18n = globalThis.game?.i18n;
  if (i18n) {
    if (data && typeof i18n.format === "function") {
      const formatted = i18n.format(key, data);
      if (formatted !== key || !fallback) return formatted;
      return fallback;
    }
    if (typeof i18n.localize === "function") {
      const translated = i18n.localize(key);
      if (translated !== key || !fallback) return translated;
      return fallback;
    }
  }
  return fallback ?? key;
}

/**
 * Format a localized template string with placeholder interpolation.
 * @param {string} key
 * @param {Record<string, string|number>} [data]
 * @returns {string}
 */
export function format(key, data = {}) {
  return localize(key, data, key);
}

/**
 * Check if an i18n key exists in the active game.i18n dictionary.
 * @param {string} key
 * @returns {boolean}
 */
export function has(key) {
  const i18n = globalThis.game?.i18n;
  if (!i18n) return false;
  if (typeof i18n.has === "function") return i18n.has(key);
  return typeof i18n.localize === "function" && i18n.localize(key) !== key;
}

/**
 * Prefixed module logger.
 * @param {string} message
 * @param {"log"|"warn"|"error"} [level]
 * @param {...unknown} args
 */
export function log(message, level = "log", ...args) {
  const fn = console[level] ?? console.log;
  fn(`${MODULE_ID} | ${message}`, ...args);
}
