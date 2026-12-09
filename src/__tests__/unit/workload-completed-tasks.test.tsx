import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import CapacityBarMeter from '@/components/dashboard/CapacityBarMeter';
import { calculateShiftRunway } from '@/lib/workload';
import { GET as getTeamWorkload } from '@/app/api/workload/team/[id]/route';
import { GET as getOperationsTeams } from '@/app/api/operations/teams/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
    },
    company: {
      findUnique: vi.fn(),
    },
  },
}));

describe('Team Workload Completed Tasks & Shift Runway', () => {
  describe('CapacityBarMeter (3-Segment Progress Bar)', () => {
    it('renders completed tasks segment (emerald) alongside active and recurring', () => {
      render(
        <CapacityBarMeter
          completedHours={3.5}
          committedHours={2.5}
          recurringHours={1.0}
          totalAvailableHours={7.5}
          showLegend={true}
        />
      );

      // Total allocated = 3.5 + 2.5 + 1.0 = 7.0h of 7.5h -> 93%
      expect(screen.getByText('93%')).toBeInTheDocument();
      expect(screen.getByText('Busy')).toBeInTheDocument();

      // Legend items
      expect(screen.getByText(/3h 30m\s+done/i)).toBeInTheDocument();
      expect(screen.getByText(/2h 30m\s+active/i)).toBeInTheDocument();
      expect(screen.getByText(/1h\s+recurring/i)).toBeInTheDocument();

      const progressbar = screen.getByRole('progressbar');
      expect(progressbar).toHaveAttribute('aria-valuenow', '93');
    });

    it('renders 100% completed day as Completed without dropping allocation', () => {
      render(
        <CapacityBarMeter
          completedHours={8.0}
          committedHours={0}
          recurringHours={0}
          totalAvailableHours={8.0}
        />
      );

      expect(screen.getByText('100%')).toBeInTheDocument();
      const progressbar = screen.getByRole('progressbar');
      expect(progressbar).toHaveAttribute('aria-valuenow', '100');
    });
  });

  describe('calculateShiftRunway', () => {
    it('calculates free runway when active work is less than remaining shift time', () => {
      // Shift 09:00 - 17:00 (8 hours). Current time: 13:00 (4 hours left = 240 mins)
      // Active tasks: 2.5 hours = 150 mins
      const now = new Date('2026-10-26T13:00:00');
      const result = calculateShiftRunway({
        shiftStart: '09:00',
        shiftEnd: '17:00',
        activeHours: 2.5,
        now,
      });

      expect(result.pacingState).toBe('DURING_SHIFT');
      expect(result.shiftRemainingMinutes).toBe(240);
      expect(result.shiftRemainingHours).toBe(4);
      expect(result.isOverrun).toBe(false);
      expect(result.runwayMinutes).toBe(90); // 240 - 150 = 90 mins free
      expect(result.overrunMinutes).toBe(0);
      expect(result.label).toContain('Free Runway');
    });

    it('calculates overrun risk when active work exceeds remaining shift time', () => {
      // Shift 09:00 - 17:00. Current time: 15:30 (1.5 hours left = 90 mins)
      // Active tasks: 3.0 hours = 180 mins
      const now = new Date('2026-10-26T15:30:00');
      const result = calculateShiftRunway({
        shiftStart: '09:00',
        shiftEnd: '17:00',
        activeHours: 3.0,
        now,
      });

      expect(result.pacingState).toBe('DURING_SHIFT');
      expect(result.shiftRemainingMinutes).toBe(90);
      expect(result.isOverrun).toBe(true);
      expect(result.overrunMinutes).toBe(90); // 180 - 90 = 90 mins overrun
      expect(result.runwayMinutes).toBe(0);
      expect(result.label).toContain('Overrun Risk');
    });

    it('identifies before shift state', () => {
      const now = new Date('2026-10-26T08:15:00');
      const result = calculateShiftRunway({
        shiftStart: '09:00',
        shiftEnd: '17:00',
        activeHours: 5.0,
        now,
      });

      expect(result.pacingState).toBe('BEFORE_SHIFT');
      expect(result.isOverrun).toBe(false);
      expect(result.label).toContain('Shift starts at 09:00');
    });

    it('identifies after shift state with carryover active work', () => {
      const now = new Date('2026-10-26T17:45:00');
      const result = calculateShiftRunway({
        shiftStart: '09:00',
        shiftEnd: '17:00',
        activeHours: 2.0,
        now,
      });

      expect(result.pacingState).toBe('AFTER_SHIFT');
      expect(result.isOverrun).toBe(true);
      expect(result.overrunMinutes).toBe(120);
      expect(result.label).toContain('Carryover tasks');
    });
  });

  describe('Workload Team Route Integration', () => {
    const mockActor = {
      id: 'manager-1',
      companyId: 'company-1',
      role: 'MANAGER',
    };

    const mockTeam = {
      id: 'team-1',
      name: 'Logistics Alpha',
      companyId: 'company-1',
      company: { defaultLunchMinutes: 60, isLunchPaid: true },
      members: [
        {
          user: {
            id: 'worker-1',
            name: 'Alex Operator',
            email: 'alex@example.com',
            role: 'STAFF',
            shiftStart: '09:00',
            shiftEnd: '17:00',
            hoursPerWeek: 40,
            lunchMinutes: 60,
            teams: [{ teamId: 'team-1' }],
          },
        },
      ],
    };

    beforeEach(() => {
      vi.clearAllMocks();
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
    });

    it('includes completed tasks in daily allocated capacity alongside active tasks', async () => {
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      const now = new Date();
      const todayISO = now.toISOString();

      const mockTasks = [
        {
          id: 'task-done-1',
          title: 'Morning Route Inspection',
          teamId: 'team-1',
          companyId: 'company-1',
          assignedToId: 'worker-1',
          estimatedHours: 3.8,
          status: 'COMPLETE',
          completedAt: now,
          dueDate: todayISO,
          assignedTo: { id: 'worker-1', name: 'Alex Operator', email: 'alex@example.com' },
          team: { id: 'team-1', name: 'Logistics Alpha' },
        },
        {
          id: 'task-active-1',
          title: 'Afternoon Depot Dispatch',
          teamId: 'team-1',
          companyId: 'company-1',
          assignedToId: 'worker-1',
          estimatedHours: 3.2,
          status: 'IN_PROGRESS',
          dueDate: todayISO,
          assignedTo: { id: 'worker-1', name: 'Alex Operator', email: 'alex@example.com' },
          team: { id: 'team-1', name: 'Logistics Alpha' },
        },
      ];

      (db.task.findMany as any).mockResolvedValue(mockTasks);

      const req = new Request('http://localhost:3000/api/workload/team/team-1');
      const res = await getTeamWorkload(req, { params: Promise.resolve({ id: 'team-1' }) });

      expect(res.status).toBe(200);
      const data = await res.json();
      const alex = data.membersWorkload[0];

      // Verify today's capacity contains completed hours + active hours
      const todayKey = data.rollingDays[0].dateKey;
      const todayCap = alex.dailyCapacity[todayKey];

      expect(todayCap.completedHours).toBe(3.8);
      expect(todayCap.projectHours).toBe(3.2);
      expect(todayCap.allocatedHours).toBe(7.0);
      expect(todayCap.completedTaskCount).toBe(1);

      // On 7h shift: 7.0 / 7.0 = 100% utilisation (NOT 46% if completed was dropped!)
      expect(todayCap.utilPercent).toBe(100);
    });
  });

  describe('Operations Teams Route Integration', () => {
    it('includes today completed tasks in member allocatedHours and team utilisation', async () => {
      const mockActor = {
        id: 'manager-1',
        companyId: 'company-1',
        role: 'MANAGER',
      };
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
      vi.spyOn(authHelpers, 'isManagerOrAbove').mockReturnValue(true);

      const now = new Date();
      const mockTeams = [
        {
          id: 'team-1',
          name: 'Logistics Alpha',
          companyId: 'company-1',
          members: [
            {
              isLeader: false,
              user: {
                id: 'worker-1',
                name: 'Alex Operator',
                email: 'alex@example.com',
                role: 'STAFF',
                shiftStart: '09:00',
                shiftEnd: '17:00',
                hoursPerWeek: 40,
                lunchMinutes: 60,
              },
            },
          ],
          tasks: [
            {
              id: 'task-done-1',
              title: 'Morning Route Inspection',
              teamId: 'team-1',
              companyId: 'company-1',
              assignedToId: 'worker-1',
              estimatedHours: 4.0,
              status: 'COMPLETE',
              completedAt: now,
              dueDate: now.toISOString(),
            },
            {
              id: 'task-active-1',
              title: 'Afternoon Depot Dispatch',
              teamId: 'team-1',
              companyId: 'company-1',
              assignedToId: 'worker-1',
              estimatedHours: 3.0,
              status: 'IN_PROGRESS',
              dueDate: now.toISOString(),
            },
          ],
        },
      ];

      (db.team.findMany as any).mockResolvedValue(mockTeams);

      const req = new Request('http://localhost:3000/api/operations/teams');
      const res = await getOperationsTeams(req);

      expect(res.status).toBe(200);
      const data = await res.json();
      const team = data.teams[0];
      const member = team.members[0];

      // Completed (4.0h) + Active (3.0h) = 7.0h allocated
      expect(member.completedHours).toBe(4.0);
      expect(member.activeHours).toBe(3.0);
      expect(member.allocatedHours).toBe(7.0);
      expect(member.completedTodayTaskCount).toBe(1);
      expect(member.activeTaskCount).toBe(1);
    });
  });
});
