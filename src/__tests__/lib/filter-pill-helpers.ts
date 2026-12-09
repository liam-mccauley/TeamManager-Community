import { screen, fireEvent, within } from '@testing-library/react';

/**
 * Helpers for interacting with <FilterPill> facets (which replaced native
 * <select> filters in the ui-upgrade Phase 2 redesign).
 */
export function getFilterPill(facet: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${facet} filter$`, 'i') });
}

function openListbox(facet: string): HTMLElement {
  fireEvent.click(getFilterPill(facet));
  return screen.getByRole('listbox', { name: new RegExp(`^${facet} options$`, 'i') });
}

/** Open a facet, choose an option by its visible label. */
export function pickFilterOption(facet: string, optionLabel: string): void {
  const listbox = openListbox(facet);
  fireEvent.click(within(listbox).getByRole('option', { name: optionLabel }));
}

/** Open a facet, read all option labels, then close it again. */
export function getFilterOptionLabels(facet: string): (string | null)[] {
  const listbox = openListbox(facet);
  const labels = within(listbox)
    .getAllByRole('option')
    .map((o) => o.textContent);
  fireEvent.keyDown(document, { key: 'Escape' });
  return labels;
}

/** Assert-friendly: the pill shows only its facet name when no value is set. */
export const UNSET_PILL_TEXT = (facet: string) => new RegExp(`^${facet}$`);
