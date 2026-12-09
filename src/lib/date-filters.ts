/**
 * Helpers for filtering tasks by due date timeframe or custom calendar date range.
 */

export type DueTimeframe = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'ALL' | 'CUSTOM';

export function isDueInRange(
  dueDateStr: string | Date | null | undefined,
  timeframe: DueTimeframe = 'TODAY',
  dueDateFrom?: string,
  dueDateTo?: string,
  taskStatus?: string
): boolean {
  if (!dueDateStr) return false;
  const dueDate = new Date(dueDateStr);
  if (isNaN(dueDate.getTime())) return false;

  if (timeframe === 'ALL') return true;

  const now = new Date();

  if (timeframe === 'TODAY') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Future tasks
    if (dueDate > endOfToday) return false;

    // Due today
    if (dueDate >= startOfToday && dueDate <= endOfToday) return true;

    // Overdue items in the past: include if not marked as complete
    if (dueDate < startOfToday) {
      return taskStatus !== 'COMPLETE';
    }
  }

  if (timeframe === 'THIS_WEEK') {
    const day = now.getDay();
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

    // Future tasks
    if (dueDate > endOfWeek) return false;

    // Due this week
    if (dueDate >= startOfWeek && dueDate <= endOfWeek) return true;

    // Overdue items in the past: include if not marked as complete
    if (dueDate < startOfWeek) {
      return taskStatus !== 'COMPLETE';
    }
  }

  if (timeframe === 'THIS_MONTH') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    // Future tasks
    if (dueDate > endOfMonth) return false;

    // Due this month
    if (dueDate >= startOfMonth && dueDate <= endOfMonth) return true;

    // Overdue items in the past: include if not marked as complete
    if (dueDate < startOfMonth) {
      return taskStatus !== 'COMPLETE';
    }
  }

  if (timeframe === 'CUSTOM') {
    let valid = true;
    if (dueDateFrom) {
      // Parse YYYY-MM-DD local start of day
      const [y, m, d] = dueDateFrom.split('-').map(Number);
      const from = new Date(y, m - 1, d, 0, 0, 0, 0);
      if (dueDate < from) valid = false;
    }
    if (dueDateTo) {
      // Parse YYYY-MM-DD local end of day
      const [y, m, d] = dueDateTo.split('-').map(Number);
      const to = new Date(y, m - 1, d, 23, 59, 59, 999);
      if (dueDate > to) valid = false;
    }
    return valid;
  }

  return true;
}

/**
 * Normalises a date or date string to YYYY-MM-DD calendar day.
 * Returns null if the value is missing or invalid.
 */
function toCalendarDateString(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const d = new Date(trimmed);
      if (isNaN(d.getTime())) return null;
      return `${match[1]}-${match[2]}-${match[3]}`;
    }
    const d = new Date(trimmed);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const day = String(val.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return null;
}

/**
 * Check if a user is scheduled on annual leave on a given task due date.
 * Evaluates whether the task's calendar date falls within [leaveStart, leaveEnd].
 */
export function isUserOnLeaveOnDate(
  user: { leaveStart?: string | Date | null; leaveEnd?: string | Date | null },
  dueDate: string | Date | null | undefined
): boolean {
  if (!user || !user.leaveStart || !user.leaveEnd || !dueDate) return false;

  const startStr = toCalendarDateString(user.leaveStart);
  const endStr = toCalendarDateString(user.leaveEnd);
  const dueStr = toCalendarDateString(dueDate);

  if (!startStr || !endStr || !dueStr) return false;

  return dueStr >= startStr && dueStr <= endStr;
}


