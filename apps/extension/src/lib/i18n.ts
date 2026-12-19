// Textes de l'extension : clé du référentiel (`extension.tasks.acceptButton`) → nom Chrome (`extension_tasks_acceptButton`) : P4-T008.

/** Texte traduit ; `subs` remplacent `$1`, `$2`… ; une clé sans traduction rend la clé elle-même, jamais une chaîne vide. */
export function t(key: string, ...subs: string[]): string {
  return chrome.i18n.getMessage(key.replace(/\./g, '_'), subs.length > 0 ? subs : undefined) || key;
}
