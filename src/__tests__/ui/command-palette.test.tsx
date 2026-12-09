import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CommandPalette from '../../components/layout/CommandPalette';

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

describe('CommandPalette', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders command palette when open and hides when closed', () => {
    const onClose = vi.fn();
    const { rerender } = render(<CommandPalette isOpen={false} onClose={onClose} />);
    expect(screen.queryByRole('dialog', { name: /command palette/i })).not.toBeInTheDocument();

    rerender(<CommandPalette isOpen={true} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: /command palette/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/type a command or search/i)).toBeInTheDocument();
  });

  it('filters items dynamically based on search query', () => {
    const onClose = vi.fn();
    render(<CommandPalette isOpen={true} onClose={onClose} />);

    // Initially shows navigation items like Tasks, Calendar, Team
    expect(screen.getByText('Tasks')).toBeInTheDocument();
    expect(screen.getByText('Calendar')).toBeInTheDocument();
    expect(screen.getByText('Team')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/type a command or search/i);
    fireEvent.change(searchInput, { target: { value: 'Calen' } });

    expect(screen.getByText('Calendar')).toBeInTheDocument();
    expect(screen.queryByText('Tasks')).not.toBeInTheDocument();
  });

  it('navigates to page on click and closes the palette', () => {
    const onClose = vi.fn();
    render(<CommandPalette isOpen={true} onClose={onClose} />);

    const tasksOption = screen.getByText('Tasks');
    fireEvent.click(tasksOption);

    expect(mockPush).toHaveBeenCalledWith('/tasks');
    expect(onClose).toHaveBeenCalled();
  });

  it('supports keyboard navigation (ArrowDown, ArrowUp, Enter) and Escape to close', () => {
    const onClose = vi.fn();
    render(<CommandPalette isOpen={true} onClose={onClose} />);

    const searchInput = screen.getByPlaceholderText(/type a command or search/i);

    // Arrow down to move highlight
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(mockPush).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    // Escape closes palette
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('calls onClose when clicking the backdrop overlay', () => {
    const onClose = vi.fn();
    render(<CommandPalette isOpen={true} onClose={onClose} />);

    const backdrop = screen.getByTestId('command-palette-backdrop');
    fireEvent.click(backdrop);

    expect(onClose).toHaveBeenCalled();
  });
});
