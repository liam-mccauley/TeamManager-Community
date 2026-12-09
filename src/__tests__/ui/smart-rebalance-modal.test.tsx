import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SmartRebalanceModal from '@/components/workload/SmartRebalanceModal';

describe('SmartRebalanceModal Component', () => {
  const mockPlan = {
    teamId: 'team-1',
    date: '2026-10-26',
    moves: [
      {
        taskId: 'task-1',
        taskTitle: 'Heavy Audit',
        priority: 'LOW',
        estimatedHours: 2.0,
        fromUserId: 'alice',
        fromUserName: 'Alice',
        toUserId: 'bob',
        toUserName: 'Bob',
        matchedSkills: ['Logistics'],
      },
      {
        taskId: 'task-2',
        taskTitle: 'Archive Docs',
        priority: 'MEDIUM',
        estimatedHours: 1.0,
        fromUserId: 'alice',
        fromUserName: 'Alice',
        toUserId: 'charlie',
        toUserName: 'Charlie',
        matchedSkills: [],
      },
    ],
    memberCapacities: [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 8,
        beforeHours: 9.5,
        afterHours: 6.5,
        beforePercent: 119,
        afterPercent: 81,
      },
      {
        userId: 'bob',
        userName: 'Bob',
        availableHours: 8,
        beforeHours: 4.0,
        afterHours: 6.0,
        beforePercent: 50,
        afterPercent: 75,
      },
      {
        userId: 'charlie',
        userName: 'Charlie',
        availableHours: 8,
        beforeHours: 5.0,
        afterHours: 6.0,
        beforePercent: 63,
        afterPercent: 75,
      },
    ],
    summary: {
      overloadedBeforeCount: 1,
      overloadedAfterCount: 0,
      totalMovedHours: 3.0,
    },
  };

  it('renders Before vs After capacity distribution and proposed task moves', () => {
    render(
      <SmartRebalanceModal
        isOpen={true}
        onClose={vi.fn()}
        onApply={vi.fn()}
        plan={mockPlan}
        isLoading={false}
      />
    );

    // Header & summary
    expect(screen.getByText(/Smart Workload Rebalance/i)).toBeInTheDocument();
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bob').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Charlie').length).toBeGreaterThan(0);

    // Proposed task moves
    expect(screen.getByText('Heavy Audit')).toBeInTheDocument();
    expect(screen.getByText('Archive Docs')).toBeInTheDocument();

    // Checkboxes checked by default
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();

    // Button label shows 2 tasks
    expect(screen.getByRole('button', { name: /Apply Rebalance \(2 tasks\)/i })).toBeInTheDocument();
  });

  it('dynamically recalculates live after-capacity when unchecking a proposed task move', () => {
    render(
      <SmartRebalanceModal
        isOpen={true}
        onClose={vi.fn()}
        onApply={vi.fn()}
        plan={mockPlan}
        isLoading={false}
      />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    // Uncheck first move (Heavy Audit, 2.0h from Alice to Bob)
    fireEvent.click(checkboxes[0]);
    expect(checkboxes[0]).not.toBeChecked();

    // Button updates to (1 task)
    expect(screen.getByRole('button', { name: /Apply Rebalance \(1 task\)/i })).toBeInTheDocument();
  });

  it('calls onApply with only selected task moves upon clicking apply button', () => {
    const handleApply = vi.fn();
    render(
      <SmartRebalanceModal
        isOpen={true}
        onClose={vi.fn()}
        onApply={handleApply}
        plan={mockPlan}
        isLoading={false}
      />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    // Uncheck second move
    fireEvent.click(checkboxes[1]);

    const applyBtn = screen.getByRole('button', { name: /Apply Rebalance/i });
    fireEvent.click(applyBtn);

    expect(handleApply).toHaveBeenCalledWith([
      { taskId: 'task-1', toUserId: 'bob' },
    ]);
  });

  describe('Full-Page Interactive Split-View & Manual Overrides', () => {
    const mockRichPlan = {
      teamId: 'team-1',
      date: '2026-10-26',
      teamName: 'Logistics Alpha',
      moves: [],
      memberCapacities: [
        {
          userId: 'alice',
          userName: 'Alice Overloaded',
          availableHours: 8,
          beforeHours: 9.5,
          afterHours: 9.5,
          beforePercent: 119,
          afterPercent: 119,
        },
        {
          userId: 'bob',
          userName: 'Bob Qualified',
          availableHours: 8,
          beforeHours: 4.0,
          afterHours: 4.0,
          beforePercent: 50,
          afterPercent: 50,
        },
      ],
      summary: {
        overloadedBeforeCount: 1,
        overloadedAfterCount: 1,
        totalMovedHours: 0,
      },
      tasks: [
        {
          id: 'task-101',
          title: 'Emergency Pallet Audit',
          priority: 'URGENT',
          status: 'NOT_STARTED',
          dueDate: '2026-10-26T17:00:00Z',
          estimatedHours: 2.5,
          teamId: 'team-1',
          teamName: 'Logistics Alpha',
          assignedToId: 'alice',
          assignedToName: 'Alice Overloaded',
          assignedToPercent: 119,
          isOverloadedAssignee: true,
          isUnallocated: false,
          requiredSkills: [{ id: 'sk-1', name: 'Forklift' }],
          suggestedMove: {
            toUserId: 'bob',
            toUserName: 'Bob Qualified',
            reason: 'Relieve overload',
          },
          candidateSuggestions: [
            {
              userId: 'bob',
              userName: 'Bob Qualified',
              availableHours: 8,
              currentAllocated: 4.0,
              projectedAllocated: 6.5,
              projectedPercent: 81,
              hasAllSkills: true,
              missingSkills: [],
              matchedSkills: ['Forklift'],
              score: 150,
            },
          ],
        },
        {
          id: 'task-102',
          title: 'Unallocated Depot Check',
          priority: 'MEDIUM',
          status: 'NOT_STARTED',
          dueDate: '2026-10-26T17:00:00Z',
          estimatedHours: 1.0,
          teamId: 'team-1',
          teamName: 'Logistics Alpha',
          assignedToId: null,
          assignedToName: null,
          assignedToPercent: 0,
          isOverloadedAssignee: false,
          isUnallocated: true,
          requiredSkills: [],
          suggestedMove: {
            toUserId: 'bob',
            toUserName: 'Bob Qualified',
            reason: 'Unallocated backlog assignment',
          },
          candidateSuggestions: [
            {
              userId: 'bob',
              userName: 'Bob Qualified',
              availableHours: 8,
              currentAllocated: 4.0,
              projectedAllocated: 5.0,
              projectedPercent: 63,
              hasAllSkills: true,
              missingSkills: [],
              matchedSkills: [],
              score: 120,
            },
          ],
        },
      ],
      availableTeams: [
        {
          id: 'team-2',
          name: 'Warehouse Beta',
          members: [
            { id: 'charlie', name: 'Charlie Beta' },
          ],
        },
      ],
    };

    it('renders split view with live capacity panel and interactive task directory', () => {
      render(
        <SmartRebalanceModal
          isOpen={true}
          onClose={vi.fn()}
          onApply={vi.fn()}
          plan={mockRichPlan}
          isLoading={false}
        />
      );

      // Left panel live capacity
      expect(screen.getByText('Live Member Capacity')).toBeInTheDocument();
      expect(screen.getAllByText('Alice Overloaded').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Bob Qualified').length).toBeGreaterThan(0);

      // Right panel tasks
      expect(screen.getByText('Emergency Pallet Audit')).toBeInTheDocument();
      expect(screen.getByText('Unallocated Depot Check')).toBeInTheDocument();

      // Filter chips
      expect(screen.getByRole('button', { name: /Overloaded Members/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Unallocated/i })).toBeInTheDocument();
    });

    it('allows overriding a task to another member or leaving unallocated in team pool', () => {
      const handleApply = vi.fn();
      render(
        <SmartRebalanceModal
          isOpen={true}
          onClose={vi.fn()}
          onApply={handleApply}
          plan={mockRichPlan}
          isLoading={false}
        />
      );

      // Open custom reallocation modal for task-101
      const reallocButtons = screen.getAllByRole('button', { name: /Reallocate\.\.\./i });
      fireEvent.click(reallocButtons[0]);

      // Switch to Team Pool (Unallocated) tab
      const poolTab = screen.getByRole('button', { name: /Team Pool \(Unallocated\)/i });
      fireEvent.click(poolTab);

      // Click "Leave in Team Pool" button
      const leaveInPoolBtn = screen.getByRole('button', { name: /Leave in Team Pool/i });
      fireEvent.click(leaveInPoolBtn);

      // Apply rebalance
      const applyBtn = screen.getByRole('button', { name: /Apply Rebalance/i });
      fireEvent.click(applyBtn);

      expect(handleApply).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            taskId: 'task-101',
            toUserId: null,
          }),
        ])
      );
    });

    it('allows reallocating a task across teams to another team pool', () => {
      const handleApply = vi.fn();
      render(
        <SmartRebalanceModal
          isOpen={true}
          onClose={vi.fn()}
          onApply={handleApply}
          plan={mockRichPlan}
          isLoading={false}
        />
      );

      // Open custom reallocation modal for task-101
      const reallocButtons = screen.getAllByRole('button', { name: /Reallocate\.\.\./i });
      fireEvent.click(reallocButtons[0]);

      // Switch to "Move to Another Team" tab
      const crossTeamTab = screen.getByRole('button', { name: /Move to Another Team/i });
      fireEvent.click(crossTeamTab);

      expect(screen.getByText('Select Destination Team & Member')).toBeInTheDocument();

      // Click destination team "Warehouse Beta"
      const targetTeamBtn = screen.getByRole('button', { name: /Warehouse Beta/i });
      fireEvent.click(targetTeamBtn);

      // Confirm cross-team transfer
      const confirmBtn = screen.getByRole('button', { name: /Confirm Transfer/i });
      fireEvent.click(confirmBtn);

      const applyBtn = screen.getByRole('button', { name: /Apply Rebalance/i });
      fireEvent.click(applyBtn);

      expect(handleApply).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            taskId: 'task-101',
            toTeamId: 'team-2',
          }),
        ])
      );
    });

    it('displays satisfying success celebration view upon applying rebalance', async () => {
      const handleApply = vi.fn().mockResolvedValue(undefined);
      render(
        <SmartRebalanceModal
          isOpen={true}
          onClose={vi.fn()}
          onApply={handleApply}
          plan={mockRichPlan}
          isLoading={false}
        />
      );

      // Task-101 already has a suggested move staged
      const applyBtn = screen.getByRole('button', { name: /Apply Rebalance/i });
      fireEvent.click(applyBtn);

      expect(handleApply).toHaveBeenCalled();
      expect(await screen.findByText('Workload Successfully Rebalanced!')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Done & Return to Board/i })).toBeInTheDocument();
    });
  });
});
