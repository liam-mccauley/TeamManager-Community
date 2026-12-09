import { describe, it, expect } from 'vitest';
import {
  formatCalendarUtcDate,
  generateGoogleCalendarUrl,
  generateIcsFeed,
  CalendarTask,
} from '@/lib/calendar';

describe('Calendar Integration Utilities', () => {
  const sampleTask: CalendarTask = {
    id: 'task-101',
    title: 'Customs Manifest Filing',
    description: 'Verify bill of lading and submit manifest to port authorities',
    dueDate: new Date('2026-08-20T14:30:00.000Z'),
    estimatedHours: 2,
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    team: { name: 'Ocean Customs Desk' },
    category: { name: 'Regulatory Clearance' },
  };

  it('formats UTC Date to standard iCalendar/Google format', () => {
    const d = new Date('2026-08-20T14:30:00.000Z');
    const formatted = formatCalendarUtcDate(d);
    expect(formatted).toBe('20260820T143000Z');
  });

  it('generates a valid 1-Click Google Calendar Web Intent URL', () => {
    const url = generateGoogleCalendarUrl(sampleTask, 'http://localhost:3000');

    expect(url).toContain('https://calendar.google.com/calendar/render');
    expect(url).toContain('action=TEMPLATE');
    expect(url).toContain('text=%5BTeamManager%5D+Customs+Manifest+Filing');
    expect(url).toContain('dates=20260820T143000Z%2F20260820T163000Z');
    expect(url).toContain('location=Ocean+Customs+Desk+Ops');
    expect(url).toContain('http%3A%2F%2Flocalhost%3A3000%2Ftasks%2Ftask-101');
  });

  it('generates a compliant RFC 5545 .ics calendar feed stream', () => {
    const user = { name: 'Liam Operations Lead', email: 'liam@example.com' };
    const icsContent = generateIcsFeed(user, [sampleTask], 'http://localhost:3000');

    expect(icsContent).toContain('BEGIN:VCALENDAR');
    expect(icsContent).toContain('VERSION:2.0');
    expect(icsContent).toContain('PRODID:-//TeamManager//Task Schedule Feed//EN');
    expect(icsContent).toContain('X-WR-CALNAME:TeamManager - Liam Operations Lead');
    expect(icsContent).toContain('X-PUBLISHED-TTL:PT15M');
    expect(icsContent).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT15M');
    expect(icsContent).toContain('BEGIN:VEVENT');
    expect(icsContent).toContain('UID:tm-task-task-101@teammanager');
    expect(icsContent).toContain('DTSTART:20260820T143000Z');
    expect(icsContent).toContain('DTEND:20260820T163000Z');
    expect(icsContent).toContain('SUMMARY:[HIGH] Customs Manifest Filing');
    expect(icsContent).toContain('STATUS:CONFIRMED');
    expect(icsContent).toContain('PRIORITY:1');
    expect(icsContent).toContain('URL:http://localhost:3000/tasks/task-101');
    expect(icsContent).toContain('END:VEVENT');
    expect(icsContent).toContain('END:VCALENDAR');
  });
});
