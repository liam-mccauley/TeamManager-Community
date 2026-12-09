import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ShiftEditorModal from '@/components/users/ShiftEditorModal';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn().mockResolvedValue({ success: true }),
  },
}));

describe('ShiftEditorModal Component', () => {
  const mockUser = {
    id: 'user-42',
    name: 'Sarah Connor',
    shiftStart: '09:00',
    shiftEnd: '17:00',
    hoursPerWeek: 37.5,
    lunchMinutes: 60,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with pre-filled shift values and calculated statistics', () => {
    render(
      <ShiftEditorModal
        isOpen={true}
        onClose={vi.fn()}
        user={mockUser}
      />
    );

    expect(screen.getByText('Edit Shift: Sarah Connor')).toBeInTheDocument();
    expect(screen.getByLabelText('Shift Start')).toHaveValue('09:00');
    expect(screen.getByLabelText('Shift End')).toHaveValue('17:00');
    expect(screen.getByLabelText('Contract Hours / Week')).toHaveValue(37.5);
    expect(screen.getByLabelText('Lunch Break (Minutes)')).toHaveValue(60);

    // Calculated breakdown stats
    expect(screen.getByText('8h / day')).toBeInTheDocument();
    expect(screen.getByText('60m / day • 5h / week')).toBeInTheDocument();
    expect(screen.getByText('7h / day')).toBeInTheDocument();
  });

  it('validates that shift end must be after shift start', () => {
    render(
      <ShiftEditorModal
        isOpen={true}
        onClose={vi.fn()}
        user={mockUser}
      />
    );

    const endInput = screen.getByLabelText('Shift End');
    fireEvent.change(endInput, { target: { value: '08:00' } });

    expect(screen.getByRole('button', { name: /Save Shift/i })).toBeDisabled();

    const form = endInput.closest('form')!;
    fireEvent.submit(form);

    expect(screen.getByText(/Shift end time must be after shift start time/i)).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('validates that lunch break cannot exceed shift duration', () => {
    render(
      <ShiftEditorModal
        isOpen={true}
        onClose={vi.fn()}
        user={mockUser}
      />
    );

    const lunchInput = screen.getByLabelText('Lunch Break (Minutes)');
    // Shift is 8h (480m), set lunch to 500m
    fireEvent.change(lunchInput, { target: { value: '500' } });

    expect(screen.getByRole('button', { name: /Save Shift/i })).toBeDisabled();

    const form = lunchInput.closest('form')!;
    fireEvent.submit(form);

    expect(screen.getByText(/Lunch break cannot meet or exceed the total shift duration/i)).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('successfully submits valid shift updates and calls onSuccess callback', async () => {
    const handleSuccess = vi.fn();
    const handleClose = vi.fn();

    render(
      <ShiftEditorModal
        isOpen={true}
        onClose={handleClose}
        user={mockUser}
        onSuccess={handleSuccess}
      />
    );

    const startInput = screen.getByLabelText('Shift Start');
    const endInput = screen.getByLabelText('Shift End');
    const lunchInput = screen.getByLabelText('Lunch Break (Minutes)');
    const hpwInput = screen.getByLabelText('Contract Hours / Week');

    fireEvent.change(startInput, { target: { value: '08:30' } });
    fireEvent.change(endInput, { target: { value: '16:30' } });
    fireEvent.change(lunchInput, { target: { value: '45' } });
    fireEvent.change(hpwInput, { target: { value: '40' } });

    const saveButton = screen.getByRole('button', { name: /Save Shift/i });
    expect(saveButton).not.toBeDisabled();
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/users/user-42', {
        shiftStart: '08:30',
        shiftEnd: '16:30',
        hoursPerWeek: 40,
        lunchMinutes: 45,
      });
      expect(handleSuccess).toHaveBeenCalledWith({
        shiftStart: '08:30',
        shiftEnd: '16:30',
        hoursPerWeek: 40,
        lunchMinutes: 45,
      });
      expect(screen.getByText(/Shift schedule updated successfully/i)).toBeInTheDocument();
    });
  });
});
