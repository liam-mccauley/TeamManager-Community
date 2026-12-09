import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskModal from '@/components/tasks/TaskModal';
import TaskCard from '@/components/tasks/TaskCard';
import TeamMemberPicker from '@/components/tasks/TeamMemberPicker';
import MemberSkillsModal from '@/components/team/MemberSkillsModal';
import SkillsDirectoryPage from '@/app/(dashboard)/admin/skills/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/admin/skills',
}));

describe('Skills Management & Assignee Suggestions UI', () => {
  const mockSkills = [
    { id: 'skill-1', name: 'Forklift Certified', description: 'Heavy machinery license', _count: { users: 2, tasks: 1 } },
    { id: 'skill-2', name: 'First Aid Level 2', description: 'Emergency medical qualification', _count: { users: 1, tasks: 0 } },
    { id: 'skill-3', name: 'HAZMAT Handling', description: 'Hazardous materials protocol', _count: { users: 0, tasks: 0 } },
  ];

  const mockTeams = [
    {
      id: 'team-1',
      name: 'Warehouse Ops',
      members: [
        {
          user: {
            id: 'user-1',
            name: 'Bob Warehouse',
            email: 'bob@example.com',
            role: 'STAFF',
            skills: [{ id: 'skill-1', name: 'Forklift Certified' }],
          },
        },
        {
          user: {
            id: 'user-2',
            name: 'Charlie Ops',
            email: 'charlie@example.com',
            role: 'STAFF',
            skills: [],
          },
        },
      ],
      manager: null,
    },
    {
      id: 'team-2',
      name: 'Safety & Compliance',
      members: [
        {
          user: {
            id: 'user-3',
            name: 'Dana Inspector',
            email: 'dana@example.com',
            role: 'STAFF',
            skills: [
              { id: 'skill-1', name: 'Forklift Certified' },
              { id: 'skill-2', name: 'First Aid Level 2' },
            ],
          },
        },
      ],
      manager: null,
    },
  ];

  const mockUsers = [
    {
      id: 'user-1',
      name: 'Bob Warehouse',
      email: 'bob@example.com',
      role: 'STAFF',
      skills: [{ id: 'skill-1', name: 'Forklift Certified' }],
    },
    {
      id: 'user-2',
      name: 'Charlie Ops',
      email: 'charlie@example.com',
      role: 'STAFF',
      skills: [],
    },
    {
      id: 'user-3',
      name: 'Dana Inspector',
      email: 'dana@example.com',
      role: 'STAFF',
      skills: [
        { id: 'skill-1', name: 'Forklift Certified' },
        { id: 'skill-2', name: 'First Aid Level 2' },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Skills Directory Admin Page (/admin/skills)', () => {
    it('renders disabled screen when skillsEnabled is false', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve({ id: 'u-1', skillsEnabled: false });
        return Promise.resolve([]);
      });

      render(<SkillsDirectoryPage />);

      await waitFor(() => {
        expect(screen.getByText(/Skills & Qualifications Module is Disabled/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Back to Admin Overview/i })).toBeInTheDocument();
      });
    });

    it('renders company skills with search filter and creation card', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve({ id: 'u-1', skillsEnabled: true });
        if (url === '/api/skills') return Promise.resolve(mockSkills);
        return Promise.resolve([]);
      });

      render(<SkillsDirectoryPage />);

      await waitFor(() => {
        expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
        expect(screen.getByText('First Aid Level 2')).toBeInTheDocument();
        expect(screen.getByText('HAZMAT Handling')).toBeInTheDocument();
      });

      // Filter by search query
      const searchInput = screen.getByPlaceholderText(/Search skills/i);
      fireEvent.change(searchInput, { target: { value: 'First Aid' } });

      expect(screen.getByText('First Aid Level 2')).toBeInTheDocument();
      expect(screen.queryByText('Forklift Certified')).not.toBeInTheDocument();
    });

    it('creates a new skill via POST /api/skills', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve({ id: 'u-1', skillsEnabled: true });
        if (url === '/api/skills') return Promise.resolve(mockSkills);
        return Promise.resolve([]);
      });
      (api.post as any).mockResolvedValue({
        id: 'skill-4',
        name: 'Electrical Safety',
        description: 'High voltage handling',
        _count: { users: 0, tasks: 0 },
      });

      render(<SkillsDirectoryPage />);

      await waitFor(() => {
        expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByPlaceholderText(/e\.g\. Forklift Certified/i), {
        target: { value: 'Electrical Safety' },
      });
      fireEvent.change(screen.getByPlaceholderText(/e\.g\. Counterbalance licen[cs]e/i), {
        target: { value: 'High voltage handling' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Create Skill/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/api/skills', expect.objectContaining({
          name: 'Electrical Safety',
          description: 'High voltage handling',
        }));
      });
    });
  });

  describe('TaskModal Skills Selection & Soft Warnings', () => {
    it('renders required skills badges and soft warning when assignee lacks skills', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve(mockUsers[0]);
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/skills') return Promise.resolve(mockSkills);
        if (url.startsWith('/api/tasks/suggestions')) {
          return Promise.resolve({
            teamId: 'team-1',
            requiredSkillIds: ['skill-1', 'skill-2'],
            recommended: [],
            other: [
              {
                id: 'user-1',
                name: 'Bob Warehouse',
                email: 'bob@example.com',
                remainingHours: 35,
                matchingSkillsCount: 1,
                missingSkills: ['First Aid Level 2'],
                onLeave: false,
              },
            ],
            otherTeamsWithQualifiedMembers: [],
          });
        }
        return Promise.resolve([]);
      });

      const handleSuccess = vi.fn();
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={handleSuccess}
          currentUser={mockUsers[0]}
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Search and select required qualifications/i)).toBeInTheDocument();
        expect(screen.getByDisplayValue('Warehouse Ops')).toBeInTheDocument();
      });

      // Open multi-select dropdown and select Forklift Certified and First Aid Level 2
      fireEvent.click(screen.getByText(/Search and select required qualifications/i));
      await waitFor(() => {
        expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
        expect(screen.getByText('First Aid Level 2')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Forklift Certified'));
      fireEvent.click(screen.getByText('First Aid Level 2'));

      // Assign Bob using 2-step selector (who only has Forklift, missing First Aid)
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
      const step2Select = screen.getByLabelText(/Step 2: Choose Member/i);
      fireEvent.change(step2Select, { target: { value: 'user-1' } });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Confirm Member/i })).toBeEnabled();
      });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      // Soft warning should appear
      await waitFor(() => {
        expect(screen.getByText(/Skill Requirement Notice/i)).toBeInTheDocument();
        expect(screen.getByText(/does not hold all required skills for this task/i)).toBeInTheDocument();
        expect(screen.getAllByText(/First Aid Level 2/i).length).toBeGreaterThan(0);
      });

      // Task creation should NOT be blocked (soft warning allows assignment)
      fireEvent.change(screen.getByLabelText(/Task Title \*/i), {
        target: { value: 'Urgent Machinery Maintenance' },
      });

      (api.post as any).mockResolvedValue({ id: 'task-new-1', title: 'Urgent Machinery Maintenance' });

      fireEvent.click(screen.getByRole('button', { name: /Create Task/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'Urgent Machinery Maintenance',
            requiredSkillIds: ['skill-1', 'skill-2'],
            assignedToId: 'user-1',
          })
        );
        expect(handleSuccess).toHaveBeenCalled();
      });
    });

    it('hides required skills section when currentUser has skillsEnabled: false', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve({ ...mockUsers[0], skillsEnabled: false });
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/skills') return Promise.resolve(mockSkills);
        return Promise.resolve([]);
      });

      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          currentUser={{ ...mockUsers[0], skillsEnabled: false }}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Warehouse Ops')).toBeInTheDocument();
      });

      expect(screen.queryByText(/Required Skills & Qualifications/i)).not.toBeInTheDocument();
      expect(screen.queryByText('Forklift Certified')).not.toBeInTheDocument();
    });
  });

  describe('TeamMemberPicker Smart Suggestions & Cross-Team Hints', () => {
    it('fetches suggestions and renders recommended vs other candidates and cross-team hint', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.startsWith('/api/tasks/suggestions')) {
          return Promise.resolve({
            teamId: 'team-1',
            requiredSkillIds: ['skill-1'],
            recommended: [
              {
                id: 'user-1',
                name: 'Bob Warehouse',
                email: 'bob@example.com',
                remainingHours: 35,
                matchingSkillsCount: 1,
                missingSkills: [],
                onLeave: false,
              },
            ],
            other: [
              {
                id: 'user-2',
                name: 'Charlie Ops',
                email: 'charlie@example.com',
                remainingHours: 40,
                matchingSkillsCount: 0,
                missingSkills: ['Forklift Certified'],
                onLeave: false,
              },
            ],
            otherTeamsWithQualifiedMembers: [
              {
                teamId: 'team-2',
                teamName: 'Safety & Compliance',
                qualifiedCount: 1,
              },
            ],
          });
        }
        return Promise.resolve([]);
      });

      const handleConfirm = vi.fn();
      render(
        <TeamMemberPicker
          teams={mockTeams}
          dueDate="2026-10-15"
          defaultTeamId="team-1"
          requiredSkillIds={['skill-1']}
          variant="stepper"
          onConfirm={handleConfirm}
          onCancel={vi.fn()}
        />
      );

      // Advance to step 2 (Members)
      fireEvent.click(screen.getByRole('button', { name: /Continue to Members/i }));

      await waitFor(() => {
        // Cross-team qualified staff hint
        expect(screen.getByText(/Qualified staff found in other teams:/i)).toBeInTheDocument();
        expect(screen.getByText(/Safety & Compliance \(1\)/i)).toBeInTheDocument();

        // Recommended candidate Bob Warehouse
        expect(screen.getByText('Bob Warehouse')).toBeInTheDocument();
        expect(screen.getByText(/35h capacity free/i)).toBeInTheDocument();

        // Other team member Charlie Ops
        expect(screen.getByText('Charlie Ops')).toBeInTheDocument();
        expect(screen.getByText(/Missing: Forklift Certified/i)).toBeInTheDocument();
      });

      // Clicking cross-team button switches team
      fireEvent.click(screen.getByText(/Safety & Compliance \(1\)/i));

      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith(
          expect.stringContaining('teamId=team-2')
        );
      });
    });
  });

  describe('TaskCard Required Skills Badge Pills', () => {
    it('renders skill pills when task has requiredSkills', () => {
      const mockTask = {
        id: 'task-101',
        title: 'Safety Inspection',
        description: 'Inspect warehouse lifting equipment',
        status: 'NOT_STARTED',
        priority: 'HIGH',
        dueDate: new Date('2026-10-20T14:00:00Z'),
        estimatedHours: 2,
        team: { id: 'team-1', name: 'Warehouse Ops' },
        requiredSkills: [
          { id: 'ts-1', skillId: 'skill-1', skill: { id: 'skill-1', name: 'Forklift Certified' } },
          { id: 'ts-2', skillId: 'skill-2', skill: { id: 'skill-2', name: 'First Aid Level 2' } },
        ],
      };

      render(<TaskCard task={mockTask} />);

      expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
      expect(screen.getByText('First Aid Level 2')).toBeInTheDocument();
      expect(screen.getByText('Warehouse Ops')).toBeInTheDocument();
    });
  });

  describe('MemberSkillsModal Component', () => {
    const targetMember = {
      id: 'user-1',
      name: 'Bob Warehouse',
      skills: [{ id: 'skill-1', name: 'Forklift Certified' }],
    };

    it('renders assigned and unassigned skills and toggles selection', async () => {
      const handleSuccess = vi.fn();
      const handleClose = vi.fn();
      (api.patch as any).mockResolvedValue({ id: 'user-1', name: 'Bob Warehouse' });

      render(
        <MemberSkillsModal
          isOpen={true}
          onClose={handleClose}
          user={targetMember}
          availableSkills={mockSkills}
          onSuccess={handleSuccess}
        />
      );

      expect(screen.getByText('Manage Member Qualifications')).toBeInTheDocument();
      expect(screen.getByText('Bob Warehouse')).toBeInTheDocument();
      expect(screen.getByText('1 Assigned')).toBeInTheDocument();
      expect(screen.getByText('Forklift Certified')).toBeInTheDocument();
      expect(screen.getByText('First Aid Level 2')).toBeInTheDocument();

      // Click First Aid Level 2 to select it
      fireEvent.click(screen.getByText('First Aid Level 2'));
      expect(screen.getByText('2 Assigned')).toBeInTheDocument();

      // Save changes
      fireEvent.click(screen.getByRole('button', { name: /Save Skills/i }));

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith('/api/users/user-1', {
          skillIds: ['skill-1', 'skill-2'],
        });
        expect(handleSuccess).toHaveBeenCalled();
        expect(handleClose).toHaveBeenCalled();
      });
    });

    it('allows searching skills when more than 5 available', () => {
      const manySkills = [
        ...mockSkills,
        { id: 'skill-4', name: 'Rigging' },
        { id: 'skill-5', name: 'Scaffolding' },
        { id: 'skill-6', name: 'Electrical Work' },
      ];

      render(
        <MemberSkillsModal
          isOpen={true}
          onClose={vi.fn()}
          user={targetMember}
          availableSkills={manySkills}
        />
      );

      const searchInput = screen.getByPlaceholderText(/Search available skills/i);
      fireEvent.change(searchInput, { target: { value: 'Scaffolding' } });

      expect(screen.getByText('Scaffolding')).toBeInTheDocument();
      expect(screen.queryByText('Forklift Certified')).not.toBeInTheDocument();
    });
  });
});
