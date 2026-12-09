import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import TaskFilters, { type FilterState } from '@/components/tasks/TaskFilters';
import FilterPill from '@/components/ui/FilterPill';
import FloatingBatchBar from '@/components/tasks/FloatingBatchBar';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  statuses: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'],
  status: '',
  priority: '',
  categoryId: '',
  teamId: '',
  assignedTo: '',
  timeframe: 'TODAY',
  dueDateFrom: '',
  dueDateTo: '',
};

const teams = [
  { id: 'team-b', name: 'Beta Team' },
  { id: 'team-a', name: 'Alpha Team' },
];
const categories = [{ id: 'cat-1', name: 'Logistics' }];
const users = [
  { id: 'u-zed', name: 'Zed Zulu' },
  { id: 'u-amy', name: 'Amy Apple' },
];

/** Stateful harness so TaskFilters behaves as it does inside a page. */
function Harness({ onChangeSpy }: { onChangeSpy?: (f: FilterState) => void }) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  return (
    <TaskFilters
      filters={filters}
      onChange={(f) => {
        setFilters(f);
        onChangeSpy?.(f);
      }}
      categories={categories}
      teams={teams}
      users={users}
      currentUserId="u-me"
      showAssignee
      showTeam
    />
  );
}

describe('Phase 2: Faceted Filters & Floating Batch Dock', () => {
  describe('FilterPill', () => {
    const options = [
      { label: 'All Priorities', value: '' },
      { label: 'High', value: 'HIGH' },
      { label: 'Urgent', value: 'URGENT' },
    ];

    it('shows only the facet label when no value is selected', () => {
      render(<FilterPill label="Priority" value="" options={options} onChange={vi.fn()} />);
      const pill = screen.getByRole('button', { name: /^Priority filter$/i });
      expect(pill).toHaveTextContent(/^Priority$/);
      expect(pill).toHaveAttribute('data-active', 'false');
    });

    it('shows "Label: Value" and active state when a value is selected', () => {
      render(<FilterPill label="Priority" value="HIGH" options={options} onChange={vi.fn()} />);
      const pill = screen.getByRole('button', { name: /^Priority filter$/i });
      expect(pill).toHaveTextContent('Priority: High');
      expect(pill).toHaveAttribute('data-active', 'true');
    });

    it('opens a listbox of options and selects one', () => {
      const onChange = vi.fn();
      render(<FilterPill label="Priority" value="" options={options} onChange={onChange} />);
      fireEvent.click(screen.getByRole('button', { name: /^Priority filter$/i }));

      const listbox = screen.getByRole('listbox');
      const optionEls = within(listbox).getAllByRole('option');
      expect(optionEls.map((o) => o.textContent)).toEqual(['All Priorities', 'High', 'Urgent']);

      fireEvent.click(within(listbox).getByRole('option', { name: 'Urgent' }));
      expect(onChange).toHaveBeenCalledWith('URGENT');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('renders an inline clear (✕) control when active that resets to ""', () => {
      const onChange = vi.fn();
      render(<FilterPill label="Priority" value="HIGH" options={options} onChange={onChange} />);
      fireEvent.click(screen.getByRole('button', { name: /Clear Priority filter/i }));
      expect(onChange).toHaveBeenCalledWith('');
    });

    it('closes on Escape', () => {
      render(<FilterPill label="Priority" value="" options={options} onChange={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /^Priority filter$/i }));
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('shows a search box for long option lists and filters options', () => {
      const many = [
        { label: 'All', value: '' },
        ...Array.from({ length: 8 }, (_, i) => ({ label: `Person ${i}`, value: `p${i}` })),
      ];
      render(<FilterPill label="Assignee" value="" options={many} onChange={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /^Assignee filter$/i }));
      const search = screen.getByPlaceholderText(/Filter assignee/i);
      fireEvent.change(search, { target: { value: 'Person 3' } });
      const optionEls = within(screen.getByRole('listbox')).getAllByRole('option');
      expect(optionEls.map((o) => o.textContent)).toEqual(['Person 3']);
    });

    it('renders popover in top layer/body outside Card backdrop-filter stacking context and allows selection', () => {
      const onChange = vi.fn();
      render(
        <div>
          <div data-testid="filter-card" className="backdrop-blur-xs">
            <FilterPill label="Employee" value="" options={options} onChange={onChange} />
          </div>
          <div data-testid="subsequent-stat-card" className="backdrop-blur-xs">
            <span>Total Tasks Assigned</span>
          </div>
        </div>
      );

      const pillBtn = screen.getByRole('button', { name: /^Employee filter$/i });
      fireEvent.click(pillBtn);

      const listbox = screen.getByRole('listbox');
      expect(listbox).toBeInTheDocument();
      const popoverContainer = listbox.closest('[popover]');
      expect(popoverContainer).toHaveAttribute('popover', 'auto');

      fireEvent.click(within(listbox).getByRole('option', { name: 'Urgent' }));
      expect(onChange).toHaveBeenCalledWith('URGENT');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  describe('Faceted TaskFilters', () => {
    it('renders a compact search with a "/" shortcut hint', () => {
      render(<Harness />);
      expect(screen.getByPlaceholderText(/Search tasks/i)).toBeInTheDocument();
      expect(screen.getByText('/')).toBeInTheDocument();
    });

    it('focuses the search input when "/" is pressed outside an input', () => {
      render(<Harness />);
      fireEvent.keyDown(document.body, { key: '/' });
      expect(screen.getByPlaceholderText(/Search tasks/i)).toHaveFocus();
    });

    it('renders filter pills for Assignee, Priority, Team and Category instead of native selects', () => {
      render(<Harness />);
      expect(screen.getByRole('button', { name: /^Assignee filter$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Priority filter$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Team filter$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Category filter$/i })).toBeInTheDocument();
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    });

    it('lists assignees as All, Assigned to Me, then A-Z colleagues', () => {
      render(<Harness />);
      fireEvent.click(screen.getByRole('button', { name: /^Assignee filter$/i }));
      const labels = within(screen.getByRole('listbox'))
        .getAllByRole('option')
        .map((o) => o.textContent);
      expect(labels).toEqual(['All Assignees', '★ Assigned to Me', 'Amy Apple', 'Zed Zulu']);
    });

    it('lists teams alphabetically', () => {
      render(<Harness />);
      fireEvent.click(screen.getByRole('button', { name: /^Team filter$/i }));
      const labels = within(screen.getByRole('listbox'))
        .getAllByRole('option')
        .map((o) => o.textContent);
      expect(labels).toEqual(['All Teams', 'Alpha Team', 'Beta Team']);
    });

    it('updates the filter state when a pill option is chosen', () => {
      const spy = vi.fn();
      render(<Harness onChangeSpy={spy} />);
      fireEvent.click(screen.getByRole('button', { name: /^Priority filter$/i }));
      fireEvent.click(screen.getByRole('option', { name: 'Urgent' }));
      expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ priority: 'URGENT' }));
      expect(screen.getByRole('button', { name: /^Priority filter$/i })).toHaveTextContent('Priority: Urgent');
    });

    it('keeps status chips as accessible checkboxes', () => {
      render(<Harness />);
      expect(screen.getByRole('checkbox', { name: /Complete/i })).not.toBeChecked();
      expect(screen.getByRole('checkbox', { name: /In Progress/i })).toBeChecked();
    });

    it('provides quick presets that toggle with aria-pressed', () => {
      const spy = vi.fn();
      render(<Harness onChangeSpy={spy} />);

      const myTasks = screen.getByRole('button', { name: /★ Mine/i });
      expect(myTasks).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(myTasks);
      expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ assignedTo: 'me' }));
      expect(myTasks).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(myTasks);
      expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ assignedTo: '' }));

      fireEvent.click(screen.getByRole('button', { name: /Needs Support/i }));
      expect(spy).toHaveBeenLastCalledWith(
        expect.objectContaining({ statuses: ['SUPPORT_REQUIRED'] })
      );

      fireEvent.click(screen.getByRole('button', { name: /^Urgent$/i }));
      expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ priority: 'URGENT' }));
    });

    it('shows "Clear Filters" only when filters differ from defaults', () => {
      render(<Harness />);
      expect(screen.queryByRole('button', { name: /Clear Filters/i })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /★ Mine/i }));
      const clear = screen.getByRole('button', { name: /Clear Filters/i });
      fireEvent.click(clear);
      expect(screen.queryByRole('button', { name: /Clear Filters/i })).not.toBeInTheDocument();
    });
  });

  describe('FloatingBatchBar', () => {
    const baseProps = {
      count: 3,
      status: '',
      onStatusChange: vi.fn(),
      onApply: vi.fn(),
      onClear: vi.fn(),
      isApplying: false,
    };

    it('renders nothing when count is 0', () => {
      const { container } = render(<FloatingBatchBar {...baseProps} count={0} />);
      expect(container).toBeEmptyDOMElement();
    });

    it('renders a floating dock (role="toolbar") with the selected count', () => {
      render(<FloatingBatchBar {...baseProps} />);
      const dock = screen.getByRole('toolbar', { name: /Bulk actions/i });
      expect(dock.className).toContain('fixed');
      expect(screen.getByText(/3 tasks selected/i)).toBeInTheDocument();
    });

    it('uses singular wording for one task', () => {
      render(<FloatingBatchBar {...baseProps} count={1} />);
      expect(screen.getByText(/1 task selected/i)).toBeInTheDocument();
    });

    it('offers status choices as a radio group and reports the choice', () => {
      const onStatusChange = vi.fn();
      render(<FloatingBatchBar {...baseProps} onStatusChange={onStatusChange} />);
      const group = screen.getByRole('radiogroup', { name: /Batch status action/i });
      fireEvent.click(within(group).getByRole('radio', { name: 'Complete' }));
      expect(onStatusChange).toHaveBeenCalledWith('COMPLETE');
    });

    it('disables Apply until a status is chosen, then calls onApply', () => {
      const onApply = vi.fn();
      const { rerender } = render(<FloatingBatchBar {...baseProps} onApply={onApply} />);
      expect(screen.getByRole('button', { name: /Apply Status/i })).toBeDisabled();

      rerender(<FloatingBatchBar {...baseProps} status="COMPLETE" onApply={onApply} />);
      expect(screen.getByRole('radio', { name: 'Complete' })).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(screen.getByRole('button', { name: /Apply Status/i }));
      expect(onApply).toHaveBeenCalled();
    });

    it('clears selection via the close control', () => {
      const onClear = vi.fn();
      render(<FloatingBatchBar {...baseProps} onClear={onClear} />);
      fireEvent.click(screen.getByRole('button', { name: /Clear selection/i }));
      expect(onClear).toHaveBeenCalled();
    });
  });
});
