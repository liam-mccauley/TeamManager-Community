import { describe, it, expect } from 'vitest';
import { isDueInRange, isUserOnLeaveOnDate } from '@/lib/date-filters';

describe('isDueInRange', () => {
  it('returns true for timeframe ALL regardless of date', () => {
    const pastDate = new Date('2020-01-01');
    const futureDate = new Date('2030-01-01');
    expect(isDueInRange(pastDate, 'ALL')).toBe(true);
    expect(isDueInRange(futureDate, 'ALL')).toBe(true);
  });

  it('correctly checks TODAY timeframe including overdue incomplete items', () => {
    const today = new Date();
    const overduePast = new Date(Date.now() - 24 * 60 * 60 * 1000 * 2);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000 * 2);

    // Today tasks are always included
    expect(isDueInRange(today, 'TODAY', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(today, 'TODAY', undefined, undefined, 'COMPLETE')).toBe(true);

    // Overdue incomplete tasks are included
    expect(isDueInRange(overduePast, 'TODAY', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(overduePast, 'TODAY', undefined, undefined, 'IN_PROGRESS')).toBe(true);
    expect(isDueInRange(overduePast, 'TODAY', undefined, undefined, 'SUPPORT_REQUIRED')).toBe(true);

    // Overdue complete tasks are excluded
    expect(isDueInRange(overduePast, 'TODAY', undefined, undefined, 'COMPLETE')).toBe(false);

    // Future tasks are excluded
    expect(isDueInRange(tomorrow, 'TODAY', undefined, undefined, 'IN_PROGRESS')).toBe(false);
  });

  it('correctly checks THIS_WEEK timeframe including overdue incomplete items', () => {
    const now = new Date();
    const day = now.getDay();
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);

    const midWeek = new Date(startOfWeek.getTime() + 2 * 24 * 60 * 60 * 1000);
    const overdueBeforeWeek = new Date(startOfWeek.getTime() - 7 * 24 * 60 * 60 * 1000);
    const futureNextWeek = new Date(startOfWeek.getTime() + 10 * 24 * 60 * 60 * 1000);

    // This week tasks are included
    expect(isDueInRange(midWeek, 'THIS_WEEK', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(midWeek, 'THIS_WEEK', undefined, undefined, 'COMPLETE')).toBe(true);

    // Overdue tasks prior to this week: included if incomplete
    expect(isDueInRange(overdueBeforeWeek, 'THIS_WEEK', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(overdueBeforeWeek, 'THIS_WEEK', undefined, undefined, 'IN_PROGRESS')).toBe(true);
    expect(isDueInRange(overdueBeforeWeek, 'THIS_WEEK', undefined, undefined, 'SUPPORT_REQUIRED')).toBe(true);

    // Overdue tasks prior to this week: excluded if complete
    expect(isDueInRange(overdueBeforeWeek, 'THIS_WEEK', undefined, undefined, 'COMPLETE')).toBe(false);

    // Future tasks in next week: excluded
    expect(isDueInRange(futureNextWeek, 'THIS_WEEK', undefined, undefined, 'IN_PROGRESS')).toBe(false);
  });

  it('correctly checks THIS_MONTH timeframe including overdue incomplete items', () => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const midMonth = new Date(startOfMonth.getTime() + 10 * 24 * 60 * 60 * 1000);
    const overdueBeforeMonth = new Date(startOfMonth.getTime() - 15 * 24 * 60 * 60 * 1000);
    const futureNextMonth = new Date(now.getFullYear(), now.getMonth() + 2, 5, 12, 0, 0, 0);

    // This month tasks are included
    expect(isDueInRange(midMonth, 'THIS_MONTH', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(midMonth, 'THIS_MONTH', undefined, undefined, 'COMPLETE')).toBe(true);

    // Overdue tasks prior to this month: included if incomplete
    expect(isDueInRange(overdueBeforeMonth, 'THIS_MONTH', undefined, undefined, 'NOT_STARTED')).toBe(true);
    expect(isDueInRange(overdueBeforeMonth, 'THIS_MONTH', undefined, undefined, 'IN_PROGRESS')).toBe(true);
    expect(isDueInRange(overdueBeforeMonth, 'THIS_MONTH', undefined, undefined, 'SUPPORT_REQUIRED')).toBe(true);

    // Overdue tasks prior to this month: excluded if complete
    expect(isDueInRange(overdueBeforeMonth, 'THIS_MONTH', undefined, undefined, 'COMPLETE')).toBe(false);

    // Future tasks in next month: excluded
    expect(isDueInRange(futureNextMonth, 'THIS_MONTH', undefined, undefined, 'IN_PROGRESS')).toBe(false);
  });

  it('filters by CUSTOM manual calendar date range', () => {
    const target = new Date('2026-06-15T12:00:00Z');

    // Within range
    expect(isDueInRange(target, 'CUSTOM', '2026-06-10', '2026-06-20')).toBe(true);
    // Exact match boundaries
    expect(isDueInRange(target, 'CUSTOM', '2026-06-15', '2026-06-15')).toBe(true);
    // Before range
    expect(isDueInRange(target, 'CUSTOM', '2026-06-16', '2026-06-20')).toBe(false);
    // After range
    expect(isDueInRange(target, 'CUSTOM', '2026-06-01', '2026-06-14')).toBe(false);
    // Only from date
    expect(isDueInRange(target, 'CUSTOM', '2026-06-01')).toBe(true);
    expect(isDueInRange(target, 'CUSTOM', '2026-06-16')).toBe(false);
    // Only to date
    expect(isDueInRange(target, 'CUSTOM', undefined, '2026-06-20')).toBe(true);
    expect(isDueInRange(target, 'CUSTOM', undefined, '2026-06-10')).toBe(false);
  });

  it('returns false for null or invalid dates', () => {
    expect(isDueInRange(null, 'TODAY')).toBe(false);
    expect(isDueInRange(undefined, 'ALL')).toBe(false);
    expect(isDueInRange('invalid-date', 'ALL')).toBe(false);
  });
});

describe('isUserOnLeaveOnDate', () => {
  const userWithLeave = {
    leaveStart: '2026-09-01T00:00:00.000Z',
    leaveEnd: '2026-09-10T23:59:59.000Z',
  };

  it('returns false if user has no leave dates', () => {
    expect(isUserOnLeaveOnDate({}, '2026-09-05')).toBe(false);
    expect(isUserOnLeaveOnDate({ leaveStart: null, leaveEnd: null }, '2026-09-05')).toBe(false);
    expect(isUserOnLeaveOnDate({ leaveStart: '2026-09-01' }, '2026-09-05')).toBe(false);
  });

  it('returns false if dueDate is null, undefined, or empty', () => {
    expect(isUserOnLeaveOnDate(userWithLeave, null)).toBe(false);
    expect(isUserOnLeaveOnDate(userWithLeave, undefined)).toBe(false);
    expect(isUserOnLeaveOnDate(userWithLeave, '')).toBe(false);
  });

  it('returns false when dueDate is outside leave range', () => {
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-08-31')).toBe(false);
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-09-11')).toBe(false);
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-10-01')).toBe(false);
  });

  it('returns true when dueDate is within leave range', () => {
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-09-05')).toBe(true);
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-09-05T14:30:00Z')).toBe(true);
  });

  it('returns true on exact boundary dates (start of day to end of day)', () => {
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-09-01')).toBe(true);
    expect(isUserOnLeaveOnDate(userWithLeave, '2026-09-10')).toBe(true);
  });

  it('returns false for invalid date strings', () => {
    expect(isUserOnLeaveOnDate(userWithLeave, 'not-a-date')).toBe(false);
    expect(isUserOnLeaveOnDate({ leaveStart: 'invalid', leaveEnd: 'invalid' }, '2026-09-05')).toBe(false);
  });
});

