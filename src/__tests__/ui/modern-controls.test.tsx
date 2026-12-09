import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CommandSelect, { type CommandSelectOption } from '@/components/ui/CommandSelect';
import Select from '@/components/ui/Select';
import SwitchToggle from '@/components/ui/SwitchToggle';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import Toast from '@/components/ui/Toast';

describe('Phase 1: Modern Controls & Accessible Primitives', () => {
  describe('CommandSelect Component', () => {
    const sampleOptions: CommandSelectOption[] = [
      { value: 'alice', label: 'Alice Walker', subtitle: 'Product Designer' },
      { value: 'bob', label: 'Bob Martin', subtitle: 'Backend Engineer' },
      { value: 'charlie', label: 'Charlie Day', subtitle: 'Operations Lead' },
    ];

    it('renders trigger with placeholder when no value is selected', () => {
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={vi.fn()}
          placeholder="Select an assignee..."
        />
      );
      expect(screen.getByText('Select an assignee...')).toBeInTheDocument();
    });

    it('renders trigger with the label of the selected value', () => {
      render(
        <CommandSelect
          options={sampleOptions}
          value="bob"
          onChange={vi.fn()}
          placeholder="Select assignee"
        />
      );
      expect(screen.getByText('Bob Martin')).toBeInTheDocument();
    });

    it('opens popover menu on click and lists all options', async () => {
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={vi.fn()}
          placeholder="Assign..."
        />
      );
      const trigger = screen.getByRole('button', { name: /assign/i });
      fireEvent.click(trigger);

      expect(screen.getByRole('listbox')).toBeInTheDocument();
      expect(screen.getByText('Alice Walker')).toBeInTheDocument();
      expect(screen.getByText('Bob Martin')).toBeInTheDocument();
      expect(screen.getByText('Charlie Day')).toBeInTheDocument();
    });

    it('filters options in real-time as user types in search input', async () => {
      const user = userEvent.setup();
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={vi.fn()}
          placeholder="Assign..."
        />
      );
      const trigger = screen.getByRole('button', { name: /assign/i });
      await user.click(trigger);

      const searchInput = screen.getByPlaceholderText(/search/i);
      await user.type(searchInput, 'char');

      expect(screen.getByText('Charlie Day')).toBeInTheDocument();
      expect(screen.queryByText('Alice Walker')).not.toBeInTheDocument();
      expect(screen.queryByText('Bob Martin')).not.toBeInTheDocument();
    });

    it('selects an option and triggers onChange', async () => {
      const handleChange = vi.fn();
      const user = userEvent.setup();
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={handleChange}
          placeholder="Assign..."
        />
      );
      const trigger = screen.getByRole('button', { name: /assign/i });
      await user.click(trigger);

      const option = screen.getByText('Alice Walker');
      await user.click(option);

      expect(handleChange).toHaveBeenCalledWith('alice');
      // Popover should close
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('supports keyboard navigation (ArrowDown, ArrowUp, Enter, Escape)', async () => {
      const handleChange = vi.fn();
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={handleChange}
          placeholder="Assign..."
        />
      );
      const trigger = screen.getByRole('button', { name: /assign/i });
      fireEvent.click(trigger);

      const searchInput = screen.getByPlaceholderText(/search/i);

      // Arrow down to first item (Alice Walker)
      fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
      // Arrow down to second item (Bob Martin)
      fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
      // Press Enter to select Bob Martin
      fireEvent.keyDown(searchInput, { key: 'Enter' });

      expect(handleChange).toHaveBeenCalledWith('bob');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('closes popover when Escape is pressed', async () => {
      render(
        <CommandSelect
          options={sampleOptions}
          value=""
          onChange={vi.fn()}
          placeholder="Assign..."
        />
      );
      const trigger = screen.getByRole('button', { name: /assign/i });
      fireEvent.click(trigger);
      expect(screen.getByRole('listbox')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('renders label and error message when provided', () => {
      render(
        <CommandSelect
          label="Lead Assignee"
          error="Assignee is required"
          options={sampleOptions}
          value=""
          onChange={vi.fn()}
        />
      );
      expect(screen.getByText('Lead Assignee')).toBeInTheDocument();
      expect(screen.getByText('Assignee is required')).toBeInTheDocument();
    });
  });

  describe('SwitchToggle Component', () => {
    it('renders with role="switch" and aria-checked', () => {
      render(
        <SwitchToggle
          id="test-toggle"
          label="Enable Notifications"
          checked={false}
          onChange={vi.fn()}
        />
      );
      const toggle = screen.getByRole('switch');
      expect(toggle).toBeInTheDocument();
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByText('Enable Notifications')).toBeInTheDocument();
    });

    it('fires onChange when clicked', () => {
      const handleChange = vi.fn();
      render(
        <SwitchToggle
          id="test-toggle"
          label="Auto-assign"
          checked={false}
          onChange={handleChange}
        />
      );
      const toggle = screen.getByRole('switch');
      fireEvent.click(toggle);
      expect(handleChange).toHaveBeenCalledWith(true);
    });

    it('handles Space and Enter keydown to toggle', () => {
      const handleChange = vi.fn();
      render(
        <SwitchToggle
          id="test-toggle"
          label="Auto-assign"
          checked={true}
          onChange={handleChange}
        />
      );
      const toggle = screen.getByRole('switch');
      fireEvent.keyDown(toggle, { key: ' ' });
      expect(handleChange).toHaveBeenCalledWith(false);

      fireEvent.keyDown(toggle, { key: 'Enter' });
      expect(handleChange).toHaveBeenCalledWith(false);
    });

    it('does not trigger onChange when disabled', () => {
      const handleChange = vi.fn();
      render(
        <SwitchToggle
          id="test-toggle"
          label="Disabled Setting"
          checked={false}
          disabled={true}
          onChange={handleChange}
        />
      );
      const toggle = screen.getByRole('switch');
      expect(toggle).toBeDisabled();
      fireEvent.click(toggle);
      expect(handleChange).not.toHaveBeenCalled();
    });

    it('renders optional description and children when checked', () => {
      render(
        <SwitchToggle
          id="test-toggle"
          label="Recurring Schedule"
          description="Repeat this task on weekdays"
          checked={true}
          onChange={vi.fn()}
        >
          <div data-testid="nested-child">Daily Recurrence Options</div>
        </SwitchToggle>
      );
      expect(screen.getByText('Repeat this task on weekdays')).toBeInTheDocument();
      expect(screen.getByTestId('nested-child')).toBeInTheDocument();
    });
  });

  describe('Button Variant & Style Enhancements', () => {
    it('renders glass variant correctly', () => {
      render(<Button variant="glass">Glass Button</Button>);
      const btn = screen.getByRole('button', { name: 'Glass Button' });
      expect(btn).toBeInTheDocument();
      expect(btn.className).toContain('backdrop-blur');
    });

    it('includes tactile press classes on buttons', () => {
      render(<Button variant="primary">Tactile Button</Button>);
      const btn = screen.getByRole('button', { name: 'Tactile Button' });
      expect(btn.className).toContain('active:scale-');
    });
  });

  describe('Theme Contrast & Semantic Parity', () => {
    it('renders Badge default variant with light/dark adaptive tokens', () => {
      render(<Badge variant="default">Status Pill</Badge>);
      const badge = screen.getByText('Status Pill');
      // Should not be hardcoded to dark bg-slate-800 without light mode support
      expect(badge.className).toContain('dark:bg-slate-800');
    });

    it('renders Alert error variant with proper light background', () => {
      render(<Alert variant="error" title="Critical Issue">Cannot connect</Alert>);
      expect(screen.getByText('Critical Issue')).toBeInTheDocument();
      const container = screen.getByText('Cannot connect').closest('.p-3');
      expect(container?.className).toContain('bg-red-50');
      expect(container?.className).toContain('dark:bg-red-950/40');
    });

    it('renders Toast with dual-theme background and border tokens', () => {
      render(<Toast message="Task updated successfully" variant="success" onClose={vi.fn()} />);
      expect(screen.getByText('Task updated successfully')).toBeInTheDocument();
      const toastEl = screen.getByText('Task updated successfully').closest('.flex');
      expect(toastEl?.className).toContain('bg-white');
      expect(toastEl?.className).toContain('dark:');
    });
  });

  describe('Upgraded Select Component (Mobile Bottom Sheet & Desktop Popover)', () => {
    const sampleOptions = [
      { label: 'Low Priority', value: 'LOW' },
      { label: 'Medium Priority', value: 'MEDIUM' },
      { label: 'High Priority', value: 'HIGH' },
    ];

    it('renders trigger with selected option and maintains accessible combobox', () => {
      render(
        <Select
          label="Priority"
          options={sampleOptions}
          value="LOW"
          onChange={vi.fn()}
        />
      );
      expect(screen.getByText('Priority')).toBeInTheDocument();
      // Visual custom trigger and option render label
      expect(screen.getAllByText('Low Priority').length).toBeGreaterThanOrEqual(1);
      // Accessible underlying combobox for form and screen-reader compatibility
      const combobox = screen.getByRole('combobox');
      expect(combobox).toBeInTheDocument();
      expect(combobox).toHaveValue('LOW');
    });

    it('opens popover/sheet when trigger is clicked and allows selecting options', () => {
      const handleChange = vi.fn();
      render(
        <Select
          label="Priority"
          options={sampleOptions}
          value="LOW"
          onChange={handleChange}
        />
      );

      // Trigger button
      const trigger = screen.getByRole('button', { name: /Low Priority/i });
      fireEvent.click(trigger);

      // Check that option button is in the menu and click it
      const optionButtons = screen.getAllByRole('button', { name: /High Priority/i });
      expect(optionButtons.length).toBeGreaterThanOrEqual(1);
      fireEvent.click(optionButtons[0]);

      expect(handleChange).toHaveBeenCalled();
    });

    it('supports direct change events on underlying combobox for full test compatibility', () => {
      const handleChange = vi.fn();
      render(
        <Select
          label="Priority"
          options={sampleOptions}
          value="LOW"
          onChange={handleChange}
        />
      );

      const combobox = screen.getByRole('combobox');
      fireEvent.change(combobox, { target: { value: 'HIGH' } });
      expect(handleChange).toHaveBeenCalled();
    });

    it('renders popovers into document.body portal escaping parent stacking context', () => {
      const { container } = render(
        <div style={{ backdropFilter: 'blur(4px)' }} data-testid="backdrop-container">
          <Select
            label="Priority"
            options={sampleOptions}
            value="LOW"
            onChange={vi.fn()}
          />
        </div>
      );

      const trigger = screen.getByRole('button', { name: /Low Priority/i });
      fireEvent.click(trigger);

      const optionButton = screen.getAllByRole('button', { name: /High Priority/i })[0];
      // Option button must be attached directly to document.body, outside the backdrop container
      expect(container.contains(optionButton)).toBe(false);
      expect(document.body.contains(optionButton)).toBe(true);
    });
  });
});


