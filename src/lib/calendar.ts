/**
 * Calendar utilities for Google Calendar Web Intent export and RFC 5545 iCal / .ics feed generation.
 */

export interface CalendarTask {
  id: string;
  title: string;
  description?: string | null;
  dueDate: string | Date;
  estimatedHours?: number;
  priority?: string;
  status?: string;
  category?: { name?: string | null } | null;
  process?: { name?: string | null } | null;
  team?: { name?: string | null } | null;
}

/**
 * Format a Date to UTC iCalendar / Google Calendar format: YYYYMMDDTHHmmssZ
 */
export function formatCalendarUtcDate(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const seconds = String(d.getUTCSeconds()).padStart(2, '0');
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * Option 1: 1-Click Google Calendar Web Intent URL
 * Opens a pre-filled Google Calendar event creation template in the user's browser.
 */
export function generateGoogleCalendarUrl(task: CalendarTask, appBaseUrl?: string): string {
  const start = new Date(task.dueDate);
  const durationHours = task.estimatedHours && task.estimatedHours > 0 ? task.estimatedHours : 1;
  const end = new Date(start.getTime() + durationHours * 3600000);

  const startStr = formatCalendarUtcDate(start);
  const endStr = formatCalendarUtcDate(end);

  // Fall back to AUTH_URL on the server so SSR/email links don't point at localhost in production.
  const baseUrl =
    appBaseUrl ||
    (typeof window !== 'undefined' ? window.location.origin : process.env.AUTH_URL || 'http://localhost:3000');
  const taskLink = `${baseUrl}/tasks/${task.id}`;

  let details = '';
  if (task.description) {
    details += `${task.description}\n\n`;
  }
  details += `--- TeamManager Details ---\n`;
  if (task.team?.name) details += `Team: ${task.team.name}\n`;
  if (task.priority) details += `Priority: ${task.priority}\n`;
  if (task.status) details += `Status: ${task.status}\n`;
  if (task.category?.name) details += `Category: ${task.category.name}\n`;
  details += `Open in TeamManager: ${taskLink}`;

  const title = `[TeamManager] ${task.title}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startStr}/${endStr}`,
    details: details,
    location: task.team?.name ? `${task.team.name} Ops` : 'TeamManager',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Escape text according to RFC 5545 iCalendar specification
 */
function escapeIcsText(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Option 2: RFC 5545 .ics Calendar Feed Generator
 * Generates an iCalendar text stream for live calendar subscriptions (Google Calendar, Outlook, Apple Calendar).
 */
export function generateIcsFeed(
  user: { name: string; email: string },
  tasks: CalendarTask[],
  appBaseUrl: string = process.env.AUTH_URL || 'http://localhost:3000'
): string {
  const nowStr = formatCalendarUtcDate(new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TeamManager//Task Schedule Feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`TeamManager - ${user.name}`)}`,
    'X-WR-CALDESC:Live operational task assignments and milestones from TeamManager.',
    'X-WR-TIMEZONE:UTC',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
  ];

  for (const task of tasks) {
    const start = new Date(task.dueDate);
    const durationHours = task.estimatedHours && task.estimatedHours > 0 ? task.estimatedHours : 1;
    const end = new Date(start.getTime() + durationHours * 3600000);

    const startStr = formatCalendarUtcDate(start);
    const endStr = formatCalendarUtcDate(end);
    const taskUrl = `${appBaseUrl}/tasks/${task.id}`;

    let desc = '';
    if (task.description) {
      desc += `${task.description}\n\n`;
    }
    if (task.team?.name) desc += `Team: ${task.team.name}\n`;
    if (task.priority) desc += `Priority: ${task.priority}\n`;
    if (task.status) desc += `Status: ${task.status}\n`;
    desc += `Link: ${taskUrl}`;

    // RFC 5545 Priority: 1 = Urgent/High, 5 = Medium, 9 = Low
    let icsPriority = '5';
    if (task.priority === 'URGENT' || task.priority === 'HIGH') icsPriority = '1';
    else if (task.priority === 'LOW') icsPriority = '9';

    const icsStatus = task.status === 'COMPLETE' ? 'COMPLETED' : 'CONFIRMED';

    // Keep UIDs stable across regenerations so subscribing calendar clients update events in place rather than duplicating them.
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:tm-task-${task.id}@teammanager`);
    lines.push(`DTSTAMP:${nowStr}`);
    lines.push(`DTSTART:${startStr}`);
    lines.push(`DTEND:${endStr}`);
    lines.push(`SUMMARY:${escapeIcsText(`[${task.priority || 'TASK'}] ${task.title}`)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    lines.push(`URL:${taskUrl}`);
    lines.push(`STATUS:${icsStatus}`);
    lines.push(`PRIORITY:${icsPriority}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  // Format lines with CRLF per RFC 5545 standard
  return lines.join('\r\n');
}
