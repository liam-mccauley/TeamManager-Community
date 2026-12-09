import { describe, it, expect } from 'vitest';
import { calculateDailyShiftHours, calculateWeeklyAvailableHours } from '@/lib/workload';

describe('Workload Lunch Break Calculation', () => {
  it('deducts lunch break from standard daily shift hours', () => {
    // 09:00 to 17:00 is 8 hours total span.
    // With 60 minutes (1 hour) lunch break, daily net capacity should be 7.0 hours.
    const hours = calculateDailyShiftHours({
      shiftStart: '09:00',
      shiftEnd: '17:00',
      lunchMinutes: 60,
    });
    expect(hours).toBe(7.0);
  });

  it('handles 30 minute lunch break correctly', () => {
    // 09:00 to 17:00 is 8 hours total span.
    // With 30 minutes (0.5 hour) lunch break, daily net capacity should be 7.5 hours.
    const hours = calculateDailyShiftHours({
      shiftStart: '09:00',
      shiftEnd: '17:00',
      lunchMinutes: 30,
    });
    expect(hours).toBe(7.5);
  });

  it('handles 0 minute lunch break (no lunch deduction)', () => {
    const hours = calculateDailyShiftHours({
      shiftStart: '09:00',
      shiftEnd: '17:00',
      lunchMinutes: 0,
    });
    expect(hours).toBe(8.0);
  });

  it('falls back to company default lunch minutes when member lunchMinutes is undefined', () => {
    const hours = calculateDailyShiftHours({
      shiftStart: '09:00',
      shiftEnd: '17:00',
      lunchMinutes: undefined,
      companyDefaultLunchMinutes: 45,
    });
    // 8h - 0.75h = 7.25h (rounds to 7.3)
    expect(hours).toBe(7.3);
  });

  it('never returns negative daily capacity if lunch exceeds shift duration', () => {
    const hours = calculateDailyShiftHours({
      shiftStart: '09:00',
      shiftEnd: '10:00',
      lunchMinutes: 90,
    });
    expect(hours).toBe(0);
  });

  it('calculates weekly available hours based on isLunchPaid flag', () => {
    // Paid lunch: weekly available hours equals the full contracted hours (e.g. 40h)
    const paidWeekly = calculateWeeklyAvailableHours({
      hoursPerWeek: 40,
      lunchMinutes: 60,
      workingDaysCount: 5,
      isLunchPaid: true,
    });
    expect(paidWeekly).toBe(40);

    // Unpaid lunch: weekly available hours deducts the unpaid lunch time (40h - 5*1h = 35h)
    const unpaidWeekly = calculateWeeklyAvailableHours({
      hoursPerWeek: 40,
      lunchMinutes: 60,
      workingDaysCount: 5,
      isLunchPaid: false,
    });
    expect(unpaidWeekly).toBe(35);
  });
});
