import { describe, it, expect } from 'vitest';
import { formatDuration, formatHours, formatDurationDetailed, hoursToMinutes, minutesToHours } from '@/lib/duration';

describe('duration helpers', () => {
  it('formats hours into friendly strings', () => {
    expect(formatDuration(0.5)).toBe('30m');
    expect(formatDuration(0.25)).toBe('15m');
    expect(formatDuration(1)).toBe('1h');
    expect(formatDuration(1.5)).toBe('1h 30m');
    expect(formatDuration(2.75)).toBe('2h 45m');
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
  });

  it('converts hours to minutes correctly', () => {
    expect(hoursToMinutes(0.5)).toBe(30);
    expect(hoursToMinutes(1)).toBe(60);
    expect(hoursToMinutes(1.5)).toBe(90);
    expect(hoursToMinutes(null)).toBe(30);
  });

  it('converts minutes to hours correctly', () => {
    expect(minutesToHours(30)).toBe(0.5);
    expect(minutesToHours(45)).toBe(0.75);
    expect(minutesToHours(60)).toBe(1);
    expect(minutesToHours(90)).toBe(1.5);
    expect(minutesToHours(null)).toBe(0.5);
  });

  it('formats hours into friendly hour and minute strings', () => {
    expect(formatHours(0.333333333)).toBe('20m');
    expect(formatHours(1.5)).toBe('1h 30m');
    expect(formatHours(40)).toBe('40h');
    expect(formatHours(37.5)).toBe('37h 30m');
    expect(formatHours(5.5)).toBe('5h 30m');
    expect(formatHours(0)).toBe('0h');
    expect(formatHours(null)).toBe('0h');
    expect(formatHours(undefined)).toBe('0h');
  });

  it('formats duration for tooltips with hour and minute strings', () => {
    expect(formatDurationDetailed(0.333333333)).toBe('20m');
    expect(formatDurationDetailed(1.5)).toBe('1h 30m');
    expect(formatDurationDetailed(27.333333333)).toBe('27h 20m');
    expect(formatDurationDetailed(5.5)).toBe('5h 30m');
    expect(formatDurationDetailed(1)).toBe('1h');
    expect(formatDurationDetailed(0)).toBe('0m');
  });
});
