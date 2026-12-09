import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WHATS_NEW_CONFIG,
  parseWhatsNewConfig,
  validateWhatsNewConfig,
  serializeWhatsNewConfig,
  WhatsNewConfig,
} from '@/lib/whats-new';

describe('Whats New Configuration Library', () => {
  it('defines default config with 4 items in the requested order (Improvement, Fix, New, Improvement)', () => {
    expect(DEFAULT_WHATS_NEW_CONFIG.version).toBe('v1.4');
    expect(DEFAULT_WHATS_NEW_CONFIG.date).toBe('October 2026');
    expect(DEFAULT_WHATS_NEW_CONFIG.isEnabled).toBe(true);
    expect(DEFAULT_WHATS_NEW_CONFIG.items).toHaveLength(4);

    expect(DEFAULT_WHATS_NEW_CONFIG.items[0].type).toBe('improvement');
    expect(DEFAULT_WHATS_NEW_CONFIG.items[1].type).toBe('fix');
    expect(DEFAULT_WHATS_NEW_CONFIG.items[2].type).toBe('feature'); // Displays as "New"
    expect(DEFAULT_WHATS_NEW_CONFIG.items[3].type).toBe('improvement');
  });

  describe('parseWhatsNewConfig', () => {
    it('returns default config when input is null or undefined', () => {
      expect(parseWhatsNewConfig(null)).toEqual(DEFAULT_WHATS_NEW_CONFIG);
      expect(parseWhatsNewConfig(undefined)).toEqual(DEFAULT_WHATS_NEW_CONFIG);
      expect(parseWhatsNewConfig('')).toEqual(DEFAULT_WHATS_NEW_CONFIG);
    });

    it('returns default config when input is malformed JSON', () => {
      expect(parseWhatsNewConfig('{ bad-json ')).toEqual(DEFAULT_WHATS_NEW_CONFIG);
    });

    it('parses valid JSON string into a structured WhatsNewConfig', () => {
      const custom: WhatsNewConfig = {
        version: 'v2.0',
        date: 'November 2026',
        isEnabled: false,
        items: [
          {
            id: 'item-1',
            type: 'improvement',
            title: 'Speed Up',
            description: 'Queries are 50% faster',
          },
        ],
      };

      const raw = JSON.stringify(custom);
      const parsed = parseWhatsNewConfig(raw);

      expect(parsed.version).toBe('v2.0');
      expect(parsed.date).toBe('November 2026');
      expect(parsed.isEnabled).toBe(false);
      expect(parsed.items).toHaveLength(1);
      expect(parsed.items[0].title).toBe('Speed Up');
    });
  });

  describe('validateWhatsNewConfig', () => {
    it('validates a valid configuration', () => {
      const validConfig = {
        version: 'v1.5',
        date: 'December 2026',
        isEnabled: true,
        items: [
          {
            id: '1',
            type: 'improvement',
            title: 'Better UI',
            description: 'Updated colors',
          },
          {
            id: '2',
            type: 'fix',
            title: 'Bug Fixed',
            description: 'Resolved crash',
          },
          {
            id: '3',
            type: 'feature',
            title: 'Dark Mode',
            description: 'Added toggle',
          },
          {
            id: '4',
            type: 'improvement',
            title: 'Faster Search',
            description: 'Optimized index',
          },
        ],
      };

      const result = validateWhatsNewConfig(validConfig);
      expect(result.valid).toBe(true);
      expect(result.sanitized?.version).toBe('v1.5');
      expect(result.sanitized?.items).toHaveLength(4);
    });

    it('rejects missing or empty version and date', () => {
      const invalid = {
        version: '',
        date: 'Nov 2026',
        items: [],
      };
      const result = validateWhatsNewConfig(invalid);
      expect(result.valid).toBe(false);
      expect(result.error).toMatch(/version/i);
    });

    it('rejects invalid item types', () => {
      const invalid = {
        version: 'v1.5',
        date: 'Nov 2026',
        items: [
          {
            id: '1',
            type: 'unknown-type',
            title: 'Title',
            description: 'Desc',
          },
        ],
      };
      const result = validateWhatsNewConfig(invalid);
      expect(result.valid).toBe(false);
      expect(result.error).toMatch(/type/i);
    });

    it('generates item ids if missing in input', () => {
      const config = {
        version: 'v1.5',
        date: 'Dec 2026',
        items: [
          {
            type: 'improvement',
            title: 'Title',
            description: 'Desc',
          },
        ],
      };
      const result = validateWhatsNewConfig(config);
      expect(result.valid).toBe(true);
      expect(result.sanitized?.items[0].id).toBeDefined();
    });
  });

  describe('serializeWhatsNewConfig', () => {
    it('serializes a config object into a valid JSON string', () => {
      const str = serializeWhatsNewConfig(DEFAULT_WHATS_NEW_CONFIG);
      expect(typeof str).toBe('string');
      const parsed = JSON.parse(str);
      expect(parsed.version).toBe(DEFAULT_WHATS_NEW_CONFIG.version);
    });
  });
});
