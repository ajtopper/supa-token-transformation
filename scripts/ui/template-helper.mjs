/**
 * Resolve Foundry V13/V14 Handlebars template renderer safely.
 * @param {string} path
 * @param {object} data
 * @returns {Promise<string>}
 */
export async function renderTemplateHtml(path, data) {
  const fn = globalThis.foundry?.applications?.handlebars?.renderTemplate ?? globalThis.renderTemplate;
  if (typeof fn !== "function") return "";
  return fn(path, data);
}

/**
 * Resolve FormDataExtended cleanly across Foundry V13/V14 namespaces.
 */
export function getFormDataExtendedClass() {
  return globalThis.foundry?.applications?.ux?.FormDataExtended
    ?? globalThis.foundry?.applications?.fields?.FormDataExtended
    ?? globalThis.FormDataExtended;
}
