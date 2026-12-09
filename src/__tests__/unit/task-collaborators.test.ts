import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  computeOverallTaskStatus,
  updateCollaboratorStatus,
} from '@/lib/task-collaborators';
import { db } from '@/lib/db';
import * as unblockHelper from '@/lib/task-dependencies';

vi.mock('@/lib/db', () => ({
  db: {
    taskCollaborator: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    task: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn(),
}));

vi.mock('@/lib/task-dependencies', () => ({
  checkAndNotifyUnblockedDownstreamTasks: vi.fn(),
}));

vi.mock('@/lib/recurrence', () => ({
  spawnNextRecurringInstance: vi.fn(),
}));

describe('Task Collaborators & Status Rollup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('computeOverallTaskStatus', () => {
    it('returns NOT_STARTED when all collaborators are NOT_STARTED', () => {
      const collaborators = [{ status: 'NOT_STARTED' }, { status: 'NOT_STARTED' }];
      expect(computeOverallTaskStatus(collaborators)).toBe('NOT_STARTED');
    });

    it('returns IN_PROGRESS when at least one collaborator has started', () => {
      const collaborators = [
        { status: 'NOT_STARTED' },
        { status: 'IN_PROGRESS' },
        { status: 'NOT_STARTED' },
      ];
      expect(computeOverallTaskStatus(collaborators)).toBe('IN_PROGRESS');
    });

    it('returns IN_PROGRESS when one collaborator completed their portion but others are pending', () => {
      const collaborators = [
        { status: 'COMPLETE' },
        { status: 'NOT_STARTED' },
      ];
      expect(computeOverallTaskStatus(collaborators)).toBe('IN_PROGRESS');
    });

    it('returns SUPPORT_REQUIRED immediately if ANY collaborator requests support', () => {
      const collaborators = [
        { status: 'COMPLETE' },
        { status: 'IN_PROGRESS' },
        { status: 'SUPPORT_REQUIRED' },
      ];
      expect(computeOverallTaskStatus(collaborators)).toBe('SUPPORT_REQUIRED');
    });

    it('returns WAITING when all non-completed collaborators are waiting', () => {
      const collaborators = [
        { status: 'WAITING' },
        { status: 'WAITING' },
      ];
      expect(computeOverallTaskStatus(collaborators)).toBe('WAITING');
    });

    it('returns COMPLETE only when 100% of collaborators are COMPLETE', () => {
      const collaborators = [
        { status: 'COMPLETE' },
        { status: 'COMPLETE' },
        { status: 'COMPLETE' },
      ];
      expect(computeOverallTaskStatus(collaborators)).toBe('COMPLETE');
    });
  });

  describe('updateCollaboratorStatus', () => {
    it('updates individual collaborator status and sets overall to IN_PROGRESS when partial', async () => {
      const existingCollaborator = {
        id: 'collab-1',
        taskId: 'task-100',
        userId: 'user-1',
        status: 'NOT_STARTED',
        completedAt: null,
      };

      (db.taskCollaborator.findUnique as any).mockResolvedValue(existingCollaborator);
      (db.taskCollaborator.update as any).mockResolvedValue({
        ...existingCollaborator,
        status: 'IN_PROGRESS',
      });

      // 2 collaborators on task-100: user-1 now IN_PROGRESS, user-2 still NOT_STARTED
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'collab-1', userId: 'user-1', status: 'IN_PROGRESS' },
        { id: 'collab-2', userId: 'user-2', status: 'NOT_STARTED' },
      ]);

      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-100',
        companyId: 'company-1',
        status: 'NOT_STARTED',
        isRecurring: false,
      });

      (db.task.update as any).mockResolvedValue({
        id: 'task-100',
        status: 'IN_PROGRESS',
      });

      const result = await updateCollaboratorStatus(
        'task-100',
        'user-1',
        'IN_PROGRESS',
        'user-1',
        db
      );

      expect(db.taskCollaborator.update).toHaveBeenCalledWith({
        where: { id: 'collab-1' },
        data: expect.objectContaining({
          status: 'IN_PROGRESS',
          completedAt: null,
        }),
      });

      expect(db.task.update).toHaveBeenCalledWith({
        where: { id: 'task-100' },
        data: expect.objectContaining({
          status: 'IN_PROGRESS',
        }),
      });

      expect(result.overallStatus).toBe('IN_PROGRESS');
    });

    it('rolls overall task status to COMPLETE when the final collaborator finishes', async () => {
      const existingCollaborator2 = {
        id: 'collab-2',
        taskId: 'task-100',
        userId: 'user-2',
        status: 'IN_PROGRESS',
        completedAt: null,
      };

      (db.taskCollaborator.findUnique as any).mockResolvedValue(existingCollaborator2);
      (db.taskCollaborator.update as any).mockResolvedValue({
        ...existingCollaborator2,
        status: 'COMPLETE',
        completedAt: new Date(),
      });

      // user-1 was already COMPLETE, now user-2 completes
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'collab-1', userId: 'user-1', status: 'COMPLETE' },
        { id: 'collab-2', userId: 'user-2', status: 'COMPLETE' },
      ]);

      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-100',
        companyId: 'company-1',
        status: 'IN_PROGRESS',
        isRecurring: false,
      });

      (db.task.update as any).mockResolvedValue({
        id: 'task-100',
        status: 'COMPLETE',
      });

      const result = await updateCollaboratorStatus(
        'task-100',
        'user-2',
        'COMPLETE',
        'user-2',
        db
      );

      expect(db.task.update).toHaveBeenCalledWith({
        where: { id: 'task-100' },
        data: expect.objectContaining({
          status: 'COMPLETE',
          completedAt: expect.any(Date),
        }),
      });

      expect(result.overallStatus).toBe('COMPLETE');
      // Downstream unblock hook should be called
      expect(unblockHelper.checkAndNotifyUnblockedDownstreamTasks).toHaveBeenCalledWith(
        'task-100',
        db
      );
    });
  });
});
