/**
 * Helper to sort items alphabetically by their name property (case-insensitive, locale-aware)
 */
export function sortMembersAlphabetically<T extends { name?: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const nameA = a.name || '';
    const nameB = b.name || '';
    return nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
  });
}
