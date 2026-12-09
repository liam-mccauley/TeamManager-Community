export type WhatsNewItemType = 'feature' | 'improvement' | 'fix';

export interface WhatsNewItem {
  id: string;
  type: WhatsNewItemType;
  title: string;
  description: string;
}

export interface WhatsNewConfig {
  version: string;
  date: string;
  isEnabled: boolean;
  items: WhatsNewItem[];
}

export const DEFAULT_WHATS_NEW_CONFIG: WhatsNewConfig = {
  version: 'v1.4',
  date: 'October 2026',
  isEnabled: true,
  items: [
    {
      id: 'durations',
      type: 'improvement',
      title: 'Human-Friendly Durations',
      description:
        'Workload and shift hours across member pickers, task lists, and modals now display cleanly as 5h 30m instead of decimal numbers.',
    },
    {
      id: 'rollover-times',
      type: 'fix',
      title: 'Rollover Task Time Preservation',
      description:
        'Overdue tasks moved to today preserve their original scheduled hours and minutes, with rollover provenance tracking on timelines.',
    },
    {
      id: 'day-capacity',
      type: 'feature',
      title: 'Day-of-Week Workload Filtering',
      description:
        'Clicking daily capacity tabs (MON, TUE, etc.) filters tasks to that specific day with ↻ Projected Recurring indicators and total duration sums.',
    },
    {
      id: 'date-filters',
      type: 'improvement',
      title: 'Expanded Overdue Task Visibility',
      description:
        'Past overdue incomplete tasks are now automatically included when viewing Due This Week and Due This Month.',
    },
  ],
};

/**
 * Parses raw text value from the database into a WhatsNewConfig object.
 * Falls back safely to DEFAULT_WHATS_NEW_CONFIG on any parse error or empty input.
 */
export function parseWhatsNewConfig(rawValue?: string | null): WhatsNewConfig {
  if (!rawValue || typeof rawValue !== 'string' || !rawValue.trim()) {
    return DEFAULT_WHATS_NEW_CONFIG;
  }

  try {
    const parsed = JSON.parse(rawValue);
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_WHATS_NEW_CONFIG;
    }

    const version = typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : DEFAULT_WHATS_NEW_CONFIG.version;

    const date = typeof parsed.date === 'string' && parsed.date.trim()
      ? parsed.date.trim()
      : DEFAULT_WHATS_NEW_CONFIG.date;

    const isEnabled = typeof parsed.isEnabled === 'boolean'
      ? parsed.isEnabled
      : true;

    let items: WhatsNewItem[] = [];
    if (Array.isArray(parsed.items)) {
      items = parsed.items
        .map((item: any, idx: number) => {
          if (!item || typeof item !== 'object') return null;
          const type: WhatsNewItemType =
            item.type === 'feature' || item.type === 'fix' ? item.type : 'improvement';
          const title = typeof item.title === 'string' ? item.title.trim() : '';
          const description = typeof item.description === 'string' ? item.description.trim() : '';
          const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `item-${idx + 1}`;

          if (!title) return null;
          return { id, type, title, description };
        })
        .filter((item: WhatsNewItem | null): item is WhatsNewItem => item !== null);
    }

    if (items.length === 0) {
      items = DEFAULT_WHATS_NEW_CONFIG.items;
    }

    return {
      version,
      date,
      isEnabled,
      items,
    };
  } catch (_err) {
    return DEFAULT_WHATS_NEW_CONFIG;
  }
}

/**
 * Serialises a WhatsNewConfig object into a JSON string suitable for LongText DB storage.
 */
export function serializeWhatsNewConfig(config: WhatsNewConfig): string {
  return JSON.stringify(config);
}

/**
 * Validates user input before saving to database.
 */
export function validateWhatsNewConfig(input: any): {
  valid: boolean;
  error?: string;
  sanitized?: WhatsNewConfig;
} {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Invalid configuration payload' };
  }

  const version = typeof input.version === 'string' ? input.version.trim() : '';
  if (!version) {
    return { valid: false, error: 'Version string is required' };
  }

  const date = typeof input.date === 'string' ? input.date.trim() : '';
  if (!date) {
    return { valid: false, error: 'Release date is required' };
  }

  const isEnabled = input.isEnabled !== false;

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { valid: false, error: 'At least one changelog item is required' };
  }

  const sanitizedItems: WhatsNewItem[] = [];

  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Item ${i + 1} is invalid` };
    }

    const type = item.type;
    if (type !== 'feature' && type !== 'improvement' && type !== 'fix') {
      return {
        valid: false,
        error: `Item ${i + 1} type must be "feature" (New), "improvement", or "fix"`,
      };
    }

    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) {
      return { valid: false, error: `Item ${i + 1} title is required` };
    }

    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `item-${i + 1}-${Date.now()}`;

    sanitizedItems.push({
      id,
      type,
      title,
      description,
    });
  }

  return {
    valid: true,
    sanitized: {
      version,
      date,
      isEnabled,
      items: sanitizedItems,
    },
  };
}
