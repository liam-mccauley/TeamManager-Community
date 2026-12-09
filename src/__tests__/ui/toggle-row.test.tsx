import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ToggleRow from '@/components/ui/ToggleRow';

describe('ToggleRow Component', () => {
  it('does NOT trigger onChange when clicking the line label or description text', () => {
    const handleChange = vi.fn();
    render(
      <ToggleRow
        id="test-toggle-row"
        label="Submit to Team"
        description="Places task into the department backlog without assigning a specific team member."
        checked={false}
        onChange={handleChange}
      />
    );

    // Click on the label text
    const labelText = screen.getByText('Submit to Team');
    fireEvent.click(labelText);
    expect(handleChange).not.toHaveBeenCalled();

    // Click on the description text
    const descText = screen.getByText(/Places task into the department backlog/i);
    fireEvent.click(descText);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('triggers onChange when clicking directly on the toggle switch button', () => {
    const handleChange = vi.fn();
    render(
      <ToggleRow
        id="test-toggle-row"
        label="Mark as Confidential"
        description="Restricts task visibility."
        checked={false}
        onChange={handleChange}
      />
    );

    const checkbox = screen.getByRole('checkbox', { name: /Mark as Confidential/i });
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it('does not trigger onChange when disabled', () => {
    const handleChange = vi.fn();
    render(
      <ToggleRow
        id="disabled-toggle"
        label="Track Status & Notify User"
        checked={false}
        disabled={true}
        onChange={handleChange}
      />
    );

    const checkbox = screen.getByRole('checkbox', { name: /Track Status & Notify User/i });
    expect(checkbox).toBeDisabled();

    fireEvent.click(checkbox);
    expect(handleChange).not.toHaveBeenCalled();
  });
});
