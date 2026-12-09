import {
  toLocalDateKey,
  selectTasksForDayReassignment,
  suggestRecipients,
  DayReassignmentTaskInput,
} from '@/lib/day-reassignment';

describe('day-reassignment pure logic', () => {
  describe('toLocalDateKey', () => {
    it('formats a Date object or YYYY-MM-DD string into local YYYY-MM-DD', () => {
      const d = new Date(2026, 9, 29, 14, 30, 0); // Oct 29, 2026 local
      expect(toLocalDateKey(d)).toBe('2026-10-29');
      expect(toLocalDateKey('2026-10-29')).toBe('2026-10-29');
      expect(toLocalDateKey('2026-10-29T09:00:00.000Z')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('selectTasksForDayReassignment', () => {
    const todayKey = '2026-10-29';
    const tomorrowKey = '2026-10-30';

    const makeTask = (overrides: Partial<DayReassignmentTaskInput> & { id: string; title: string }): DayReassignmentTaskInput => ({
      priority: 'MEDIUM',
      status: 'NOT_STARTED',
      dueDate: new Date(2026, 9, 29, 12, 0, 0),
      estimatedHours: 1,
      assignedToId: 'user-bob',
      isConfidential: false,
      isRollover: false,
      isRecurring: false,
      recurringTemplateId: null,
      isProjectedRecurring: false,
      collaborators: [],
      requiredSkills: [],
      ...overrides,
    });

    it('includes NOT_STARTED and IN_PROGRESS assigned tasks due on dateKey, and excludes COMPLETE or other days', () => {
      const tasks: DayReassignmentTaskInput[] = [
        makeTask({ id: 't-not-started', title: 'Task 1', status: 'NOT_STARTED' }),
        makeTask({ id: 't-in-progress', title: 'Task 2', status: 'IN_PROGRESS' }),
        makeTask({ id: 't-complete', title: 'Task 3', status: 'COMPLETE' }),
        makeTask({
          id: 't-other-day',
          title: 'Task 4',
          dueDate: new Date(2026, 9, 30, 12, 0, 0),
        }),
      ];

      const result = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: todayKey,
        todayKey,
      });

      expect(result.assigned.map((t) => t.id)).toEqual(['t-not-started', 't-in-progress']);
      expect(result.collaborating).toEqual([]);
      expect(result.confidentialCount).toBe(0);
    });

    it('includes overdue and rollover tasks ONLY when dateKey === todayKey', () => {
      const tasks: DayReassignmentTaskInput[] = [
        makeTask({
          id: 't-overdue',
          title: 'Overdue Task',
          dueDate: new Date(2026, 9, 27, 12, 0, 0),
        }),
        makeTask({
          id: 't-rollover',
          title: 'Rollover Task',
          dueDate: new Date(2026, 9, 28, 12, 0, 0),
          isRollover: true,
        }),
        makeTask({
          id: 't-tomorrow',
          title: 'Tomorrow Task',
          dueDate: new Date(2026, 9, 30, 12, 0, 0),
        }),
      ];

      const todayResult = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: todayKey,
        todayKey,
      });
      expect(todayResult.assigned.map((t) => t.id)).toEqual(['t-overdue', 't-rollover']);

      const tomorrowResult = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: tomorrowKey,
        todayKey,
      });
      expect(tomorrowResult.assigned.map((t) => t.id)).toEqual(['t-tomorrow']);
    });

    it('includes concrete recurring instances due on dateKey and excludes virtual projected recurring occurrences', () => {
      const tasks: DayReassignmentTaskInput[] = [
        makeTask({
          id: 't-concrete-rec',
          title: 'Concrete Recurring Instance',
          isRecurring: true,
          recurringTemplateId: 'tmpl-1',
          isProjectedRecurring: false,
        }),
        makeTask({
          id: 't-projected-rec',
          title: 'Projected Recurring Occurrence',
          isRecurring: true,
          isProjectedRecurring: true,
        }),
      ];

      const result = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: todayKey,
        todayKey,
      });

      expect(result.assigned.map((t) => t.id)).toEqual(['t-concrete-rec']);
    });

    it('places tasks where userId is a collaborator (and not primary assignee) into collaborating', () => {
      const tasks: DayReassignmentTaskInput[] = [
        makeTask({
          id: 't-collab',
          title: 'Shared Task',
          assignedToId: 'user-alice',
          collaborators: [{ userId: 'user-bob', status: 'IN_PROGRESS' }],
        }),
        makeTask({
          id: 't-collab-complete',
          title: 'Shared Task Where Bob Finished His Part',
          assignedToId: 'user-alice',
          collaborators: [{ userId: 'user-bob', status: 'COMPLETE' }],
        }),
      ];

      const result = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: todayKey,
        todayKey,
      });

      expect(result.assigned).toEqual([]);
      expect(result.collaborating.map((t) => t.id)).toEqual(['t-collab']);
    });

    it('excludes confidential tasks from both lists and increments confidentialCount', () => {
      const tasks: DayReassignmentTaskInput[] = [
        makeTask({
          id: 't-conf-assigned',
          title: 'Secret Assigned',
          isConfidential: true,
        }),
        makeTask({
          id: 't-conf-collab',
          title: 'Secret Collab',
          assignedToId: 'user-alice',
          isConfidential: true,
          collaborators: [{ userId: 'user-bob', status: 'NOT_STARTED' }],
        }),
        makeTask({
          id: 't-public',
          title: 'Public Task',
          isConfidential: false,
        }),
      ];

      const result = selectTasksForDayReassignment({
        tasks,
        userId: 'user-bob',
        dateKey: todayKey,
        todayKey,
      });

      expect(result.assigned.map((t) => t.id)).toEqual(['t-public']);
      expect(result.collaborating).toEqual([]);
      expect(result.confidentialCount).toBe(2);
    });
  });

  describe('suggestRecipients', () => {
    it('never suggests excludeUserId, prefers qualified members with remaining capacity, and updates running allocation', () => {
      const members = [
        {
          userId: 'user-bob',
          userName: 'Bob',
          availableHours: 8,
          allocatedHours: 4,
          isOnLeave: false,
          skillIds: ['sk-forklift'],
        },
        {
          userId: 'user-alice',
          userName: 'Alice',
          availableHours: 8,
          allocatedHours: 2,
          isOnLeave: false,
          skillIds: ['sk-forklift'],
        },
        {
          userId: 'user-charlie',
          userName: 'Charlie',
          availableHours: 8,
          allocatedHours: 1,
          isOnLeave: false,
          skillIds: [],
        },
      ];

      const tasks: Array<DayReassignmentTaskInput & { role: 'ASSIGNEE' | 'COLLABORATOR' }> = [
        {
          id: 't-urgent-skill',
          title: 'Forklift Unload',
          priority: 'URGENT',
          status: 'NOT_STARTED',
          dueDate: '2026-10-29',
          estimatedHours: 5,
          assignedToId: 'user-bob',
          role: 'ASSIGNEE',
          requiredSkills: [{ skillId: 'sk-forklift', skill: { id: 'sk-forklift', name: 'Forklift' } }],
        },
        {
          id: 't-general',
          title: 'General Packing',
          priority: 'MEDIUM',
          status: 'NOT_STARTED',
          dueDate: '2026-10-29',
          estimatedHours: 3,
          assignedToId: 'user-bob',
          role: 'ASSIGNEE',
          requiredSkills: [],
        },
      ];

      const suggestions = suggestRecipients({
        tasks,
        members,
        excludeUserId: 'user-bob',
        skillsEnabled: true,
      });

      const first = suggestions.find((s) => s.taskId === 't-urgent-skill')!;
      const second = suggestions.find((s) => s.taskId === 't-general')!;

      // Never suggests Bob
      expect(first.suggestedToUserId).not.toBe('user-bob');
      expect(first.candidateSuggestions.some((c) => c.userId === 'user-bob')).toBe(false);

      // Urgent forklift task goes to Alice (has forklift skill)
      expect(first.suggestedToUserId).toBe('user-alice');

      // After Alice takes 5h (now at 7h/8h), general 3h task goes to Charlie (at 1h/8h)
      expect(second.suggestedToUserId).toBe('user-charlie');
    });

    it('returns null (Team Unallocated queue) when no eligible candidate exists, and excludes existing assignee/collaborators for COLLABORATOR tasks', () => {
      const members = [
        {
          userId: 'user-bob',
          userName: 'Bob',
          availableHours: 8,
          allocatedHours: 2,
          isOnLeave: false,
          skillIds: [],
        },
        {
          userId: 'user-alice',
          userName: 'Alice',
          availableHours: 8,
          allocatedHours: 2,
          isOnLeave: false,
          skillIds: [],
        },
      ];

      const collabTask: DayReassignmentTaskInput & { role: 'ASSIGNEE' | 'COLLABORATOR' } = {
        id: 't-collab-only',
        title: 'Alice Primary Task With Bob Collaborating',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        dueDate: '2026-10-29',
        estimatedHours: 2,
        assignedToId: 'user-alice',
        collaborators: [{ userId: 'user-bob', status: 'IN_PROGRESS' }],
        role: 'COLLABORATOR',
      };

      const suggestions = suggestRecipients({
        tasks: [collabTask],
        members,
        excludeUserId: 'user-bob',
        skillsEnabled: true,
      });

      // Alice is already the primary assignee on t-collab-only, and Bob is excluded, so no replacement collaborator is available -> null (remove collaborator)
      expect(suggestions[0].suggestedToUserId).toBeNull();
    });
  });
});
