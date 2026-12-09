import { describe, it, expect } from 'vitest';
import {
  computeWorkloadRebalancePlan,
  canUseSmartRebalancer,
  RebalanceMemberInput,
  RebalanceTaskInput,
} from '@/lib/rebalancer';

describe('Smart Workload Rebalancer: Authorization Guard (canUseSmartRebalancer)', () => {
  const baseTeam = { id: 'team-1', companyId: 'company-1', managerId: 'mgr-1' };

  it('allows SUPER_ADMIN and COMPANY_ADMIN', () => {
    expect(canUseSmartRebalancer({ id: 'user-1', role: 'SUPER_ADMIN' }, baseTeam)).toBe(true);
    expect(canUseSmartRebalancer({ id: 'user-2', role: 'COMPANY_ADMIN' }, baseTeam)).toBe(true);
  });

  it('allows team manager matching team.managerId regardless of role', () => {
    expect(canUseSmartRebalancer({ id: 'mgr-1', role: 'STAFF' }, baseTeam)).toBe(true);
    expect(canUseSmartRebalancer({ id: 'mgr-1', role: 'MANAGER' }, baseTeam)).toBe(true);
  });

  it('allows actor with canReallocateTasks: true', () => {
    expect(canUseSmartRebalancer({ id: 'user-lead', role: 'STAFF', canReallocateTasks: true }, baseTeam)).toBe(true);
  });

  it('denies regular STAFF and non-manager without permissions', () => {
    expect(canUseSmartRebalancer({ id: 'user-other', role: 'STAFF' }, baseTeam)).toBe(false);
    expect(canUseSmartRebalancer({ id: 'user-other', role: 'STAFF', canReallocateTasks: false }, baseTeam)).toBe(false);
    expect(canUseSmartRebalancer(null, baseTeam)).toBe(false);
    expect(canUseSmartRebalancer({ id: 'user-1', role: 'STAFF' }, null)).toBe(false);
  });
});

describe('Smart Workload Rebalancer: Algorithm Optimization (computeWorkloadRebalancePlan)', () => {
  it('relieves overload by prioritizing lowest priority and largest duration tasks first', () => {
    // Alice is at 115% (9.2h allocated / 8h capacity). Overload threshold is 95% (7.6h).
    // Tasks:
    // 1. URGENT (2.0h)
    // 2. MEDIUM (2.0h)
    // 3. LOW (1.0h)
    // 4. LOW (2.0h)
    // Moving the LOW (2.0h) task immediately drops Alice to 7.2h (90% <= 95%),
    // so only 1 task is moved, preserving higher priority work.
    const members: RebalanceMemberInput[] = [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 8,
        allocatedHours: 9.2,
        isOnLeave: false,
        skillIds: ['skill-a'],
      },
      {
        userId: 'bob',
        userName: 'Bob',
        availableHours: 8,
        allocatedHours: 4.0, // 50% utilisation
        isOnLeave: false,
        skillIds: ['skill-a'],
      },
    ];

    const tasks: RebalanceTaskInput[] = [
      {
        id: 'task-urgent',
        title: 'Server Crash Emergency',
        priority: 'URGENT',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [{ skillId: 'skill-a', skill: { id: 'skill-a', name: 'DevOps' } }],
      },
      {
        id: 'task-med',
        title: 'Review Deploy Script',
        priority: 'MEDIUM',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [{ skillId: 'skill-a', skill: { id: 'skill-a', name: 'DevOps' } }],
      },
      {
        id: 'task-low-1',
        title: 'Clean Temp Logs',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 1.0,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [{ skillId: 'skill-a', skill: { id: 'skill-a', name: 'DevOps' } }],
      },
      {
        id: 'task-low-2',
        title: 'Archive Old Backups',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [{ skillId: 'skill-a', skill: { id: 'skill-a', name: 'DevOps' } }],
      },
    ];

    const plan = computeWorkloadRebalancePlan({
      members,
      tasks,
      skillsEnabled: true,
      overloadThreshold: 95,
      targetCeilingPercent: 85,
    });

    expect(plan.moves).toHaveLength(1);
    expect(plan.moves[0]).toMatchObject({
      taskId: 'task-low-2',
      fromUserId: 'alice',
      toUserId: 'bob',
      estimatedHours: 2.0,
    });

    // Check capacity before/after for Alice
    const aliceCap = plan.memberCapacities.find((c) => c.userId === 'alice');
    expect(aliceCap).toBeDefined();
    expect(aliceCap?.beforePercent).toBe(115);
    expect(aliceCap?.afterHours).toBe(7.2);
    expect(aliceCap?.afterPercent).toBe(90);

    // Check capacity before/after for Bob
    const bobCap = plan.memberCapacities.find((c) => c.userId === 'bob');
    expect(bobCap).toBeDefined();
    expect(bobCap?.beforePercent).toBe(50);
    expect(bobCap?.afterHours).toBe(6.0);
    expect(bobCap?.afterPercent).toBe(75);
  });

  it('skips ineligible tasks: IN_PROGRESS, confidential, blocked, or collaborative', () => {
    const members: RebalanceMemberInput[] = [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 8,
        allocatedHours: 10,
        isOnLeave: false,
        skillIds: ['skill-a'],
      },
      {
        userId: 'bob',
        userName: 'Bob',
        availableHours: 8,
        allocatedHours: 2,
        isOnLeave: false,
        skillIds: ['skill-a'],
      },
    ];

    const tasks: RebalanceTaskInput[] = [
      {
        id: 'task-started',
        title: 'In Progress Task',
        priority: 'LOW',
        status: 'IN_PROGRESS',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
      },
      {
        id: 'task-confidential',
        title: 'Executive Task',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: true,
      },
      {
        id: 'task-blocked',
        title: 'Blocked Task',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
        blockedBy: [{ dependsOn: { status: 'IN_PROGRESS' } }],
      },
      {
        id: 'task-collab',
        title: 'Collaborative Task',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 2.0,
        assignedToId: 'alice',
        isConfidential: false,
        collaborators: [{ userId: 'collab-1' }],
      },
    ];

    const plan = computeWorkloadRebalancePlan({
      members,
      tasks,
      skillsEnabled: true,
      overloadThreshold: 95,
      targetCeilingPercent: 85,
    });

    // None of the tasks are eligible to move
    expect(plan.moves).toHaveLength(0);
  });

  it('strictly respects required skills and on-leave status when selecting recipient', () => {
    // Alice overloaded (10h / 8h = 125%)
    // Bob has 4h / 8h (50%), but lacks 'skill-specialist'
    // Charlie has 4h / 8h (50%), has 'skill-specialist', but is ON LEAVE
    // Dana has 5h / 8h (62.5%), has 'skill-specialist', and is active
    const members: RebalanceMemberInput[] = [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 8,
        allocatedHours: 10,
        isOnLeave: false,
        skillIds: ['skill-specialist'],
      },
      {
        userId: 'bob',
        userName: 'Bob',
        availableHours: 8,
        allocatedHours: 4,
        isOnLeave: false,
        skillIds: ['skill-basic'],
      },
      {
        userId: 'charlie',
        userName: 'Charlie',
        availableHours: 8,
        allocatedHours: 4,
        isOnLeave: true,
        skillIds: ['skill-specialist'],
      },
      {
        userId: 'dana',
        userName: 'Dana',
        availableHours: 8,
        allocatedHours: 5,
        isOnLeave: false,
        skillIds: ['skill-specialist'],
      },
    ];

    const tasks: RebalanceTaskInput[] = [
      {
        id: 'task-specialist',
        title: 'Specialized Hardware Calibration',
        priority: 'MEDIUM',
        status: 'NOT_STARTED',
        estimatedHours: 1.5,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [{ skillId: 'skill-specialist', skill: { id: 'skill-specialist', name: 'Specialist' } }],
      },
    ];

    const plan = computeWorkloadRebalancePlan({
      members,
      tasks,
      skillsEnabled: true,
      overloadThreshold: 95,
      targetCeilingPercent: 85,
    });

    expect(plan.moves).toHaveLength(1);
    expect(plan.moves[0].toUserId).toBe('dana');
  });

  it('enforces target capacity ceiling (<=85%) and rejects candidate if move would overload them', () => {
    // Alice is at 100% (8h / 8h) with threshold 95%.
    // Bob is at 80% (6.4h / 8h).
    // Task is 1.0h. Moving to Bob would put Bob at 7.4h / 8h = 92.5% (> 85% ceiling!).
    // Bob must be rejected, and task remains unmoved if no other candidate satisfies <= 85%.
    const members: RebalanceMemberInput[] = [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 8,
        allocatedHours: 8.0,
        isOnLeave: false,
        skillIds: ['skill-general'],
      },
      {
        userId: 'bob',
        userName: 'Bob',
        availableHours: 8,
        allocatedHours: 6.4,
        isOnLeave: false,
        skillIds: ['skill-general'],
      },
    ];

    const tasks: RebalanceTaskInput[] = [
      {
        id: 'task-1',
        title: 'Standard Inspection',
        priority: 'LOW',
        status: 'NOT_STARTED',
        estimatedHours: 1.0,
        assignedToId: 'alice',
        isConfidential: false,
        requiredSkills: [],
      },
    ];

    const plan = computeWorkloadRebalancePlan({
      members,
      tasks,
      skillsEnabled: true,
      overloadThreshold: 95,
      targetCeilingPercent: 85,
    });

    expect(plan.moves).toHaveLength(0);
  });
});
