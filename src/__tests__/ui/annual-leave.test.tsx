import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProfileForm from '@/components/profile/ProfileForm';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';
import MemberDrillDownView from '@/components/dashboard/MemberDrillDownView';
import { api } from '@/lib/api';

// Mock Next router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

// Mock API
vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Annual Leave & Conflict Warning Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockUser = {
    id: 'user-1',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    role: 'STAFF',
    companyName: 'Acme Corp',
    siteName: 'HQ',
    theme: 'dark',
    leaveStart: '2026-09-01',
    leaveEnd: '2026-09-10',
    leaveReason: 'Vacation',
  };

  it('renders Annual Leave section in ProfileForm with active leave banner', () => {
    (api.get as any).mockResolvedValue({ tasks: [] });

    render(<ProfileForm initialUser={mockUser} />);

    expect(screen.getByText('Annual Leave & Out of Office')).toBeInTheDocument();
    expect(screen.getByText(/On Leave:/i)).toBeInTheDocument();
    expect(screen.getByText('Clear Leave')).toBeInTheDocument();
  });

  it('queries overlapping tasks when leave dates are picked in ProfileForm', async () => {
    const mockTasks = [
      {
        id: 'task-101',
        title: 'Quarterly Inventory Audit',
        dueDate: '2026-09-05T12:00:00Z',
        estimatedHours: 4,
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        team: {
          id: 'team-1',
          name: 'Operations',
          members: [
            { user: { id: 'user-2', name: 'Bob Smith', email: 'bob@example.com' } },
          ],
        },
      },
    ];

    (api.get as any).mockResolvedValue({ tasks: mockTasks });

    render(<ProfileForm initialUser={mockUser} />);

    await waitFor(() => {
      expect(screen.getByText('Quarterly Inventory Audit')).toBeInTheDocument();
      expect(screen.getByText(/Save Leave & Reassign/i)).toBeInTheDocument();
    });
  });

  it('displays real-time leave conflict notice in TaskCreateModal when assigning during leave window', async () => {
    const mockTeams = [
      {
        id: 'team-1',
        name: 'Logistics Team',
        members: [
          {
            user: {
              id: 'user-1',
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'STAFF',
              leaveStart: '2026-09-01T00:00:00.000Z',
              leaveEnd: '2026-09-10T23:59:59.000Z',
              leaveReason: 'Family Trip',
            },
          },
        ],
      },
    ];

    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/categories') return Promise.resolve([]);
      if (url === '/api/processes') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    // Wait for team to load
    await waitFor(() => {
      expect(screen.getByDisplayValue('Logistics Team')).toBeInTheDocument();
    });

    // Assign Alice Johnson using 2-step selector
    fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
    fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'user-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

    // Set task due date within Alice's leave window (2026-09-05)
    const dueDateInput = screen.getByLabelText(/Due Date \*/i);
    fireEvent.change(dueDateInput, { target: { value: '2026-09-05' } });

    await waitFor(() => {
      expect(screen.getByText(/Assignee Annual Leave Conflict Notice/i)).toBeInTheDocument();
      expect(screen.getByText(/Family Trip/i)).toBeInTheDocument();
    });
  });

  it('does NOT show [🏖️ On Leave] badge in assignee dropdown when dueDate is outside leave period', async () => {
    const mockTeams = [
      {
        id: 'team-1',
        name: 'Logistics Team',
        members: [
          {
            user: {
              id: 'user-1',
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'STAFF',
              leaveStart: '2026-09-01T00:00:00.000Z',
              leaveEnd: '2026-09-10T23:59:59.000Z',
              leaveReason: 'Family Trip',
            },
          },
        ],
      },
    ];

    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/categories') return Promise.resolve([]);
      if (url === '/api/processes') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Logistics Team')).toBeInTheDocument();
    });

    // Open 2-step selector
    fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));

    // Set due date to Sept 20 (outside Alice's Sept 1 - 10 leave)
    const dueDateInput = screen.getByLabelText(/Due Date \*/i);
    fireEvent.change(dueDateInput, { target: { value: '2026-09-20' } });

    // Option should display 'Alice Johnson' without '[🏖️ On Leave]'
    const option = screen.getByRole('option', { name: 'Alice Johnson' });
    expect(option).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Alice Johnson.*\[🏖️ On Leave\]/i })).not.toBeInTheDocument();
  });

  it('dynamically adds [🏖️ On Leave] badge when dueDate is changed into leave period and removes it when changed out', async () => {
    const mockTeams = [
      {
        id: 'team-1',
        name: 'Logistics Team',
        members: [
          {
            user: {
              id: 'user-1',
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'STAFF',
              leaveStart: '2026-09-01T00:00:00.000Z',
              leaveEnd: '2026-09-10T23:59:59.000Z',
              leaveReason: 'Family Trip',
            },
          },
        ],
      },
    ];

    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/categories') return Promise.resolve([]);
      if (url === '/api/processes') return Promise.resolve([]);
      return Promise.resolve([]);
    });

    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Logistics Team')).toBeInTheDocument();
    });

    // Open 2-step selector
    fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));

    const dueDateInput = screen.getByLabelText(/Due Date \*/i);

    // 1. Set due date inside leave period (2026-09-05)
    fireEvent.change(dueDateInput, { target: { value: '2026-09-05' } });
    expect(screen.getByRole('option', { name: /Alice Johnson \[🏖️ On Leave\]/i })).toBeInTheDocument();

    // 2. Change due date outside leave period (2026-09-25)
    fireEvent.change(dueDateInput, { target: { value: '2026-09-25' } });
    expect(screen.getByRole('option', { name: 'Alice Johnson' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Alice Johnson \[🏖️ On Leave\]/i })).not.toBeInTheDocument();
  });

  it('renders Member Leave status in MemberDrillDownView and opens leave configuration modal', async () => {
    const memberWithLeave = {
      id: 'user-1',
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'STAFF',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      workingDays: '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
      hoursPerWeek: 40,
      leaveStart: '2026-09-01',
      leaveEnd: '2026-09-10',
      leaveReason: 'Holiday',
    };

    (api.get as any).mockResolvedValue({ tasks: [] });

    render(
      <MemberDrillDownView
        member={memberWithLeave}
        initialTasks={[]}
        eligibleAssignees={[]}
      />
    );

    expect(screen.getByText(/🏖️ On Leave:/i)).toBeInTheDocument();

    const editLeaveBtn = screen.getByText('Edit Member Leave');
    expect(editLeaveBtn).toBeInTheDocument();

    fireEvent.click(editLeaveBtn);
    expect(screen.getByText(/Annual Leave & Out of Office — Alice Johnson/i)).toBeInTheDocument();
  });
});
