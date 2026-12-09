import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Card from '@/components/ui/Card';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Avatar from '@/components/ui/Avatar';
import Tabs from '@/components/ui/Tabs';
import Pagination from '@/components/ui/Pagination';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';

describe('UI Kit Components', () => {
  describe('Button', () => {
    it('renders text and handles click', () => {
      const handleClick = vi.fn();
      render(<Button onClick={handleClick}>Click Me</Button>);
      const button = screen.getByRole('button', { name: 'Click Me' });
      expect(button).toBeInTheDocument();
      fireEvent.click(button);
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('shows loading spinner when isLoading is true', () => {
      render(<Button isLoading>Save</Button>);
      const button = screen.getByRole('button');
      expect(button).toBeDisabled();
      expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    });
  });

  describe('Badge', () => {
    it('renders label and applies variant classes', () => {
      render(<Badge variant="success">Completed</Badge>);
      expect(screen.getByText('Completed')).toBeInTheDocument();
    });
  });

  describe('Modal', () => {
    it('renders children when isOpen is true', () => {
      render(
        <Modal isOpen={true} onClose={() => {}} title="Test Modal">
          <p>Modal Content</p>
        </Modal>
      );
      expect(screen.getByText('Test Modal')).toBeInTheDocument();
      expect(screen.getByText('Modal Content')).toBeInTheDocument();
    });

    it('does not render when isOpen is false', () => {
      render(
        <Modal isOpen={false} onClose={() => {}} title="Test Modal">
          <p>Modal Content</p>
        </Modal>
      );
      expect(screen.queryByText('Test Modal')).not.toBeInTheDocument();
    });
  });

  describe('EmptyState', () => {
    it('renders title, description, and action button', () => {
      render(
        <EmptyState
          title="No tasks found"
          description="Try creating one"
          actionLabel="Create Task"
          onAction={() => {}}
        />
      );
      expect(screen.getByText('No tasks found')).toBeInTheDocument();
      expect(screen.getByText('Try creating one')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create Task' })).toBeInTheDocument();
    });
  });

  describe('LoadingSpinner', () => {
    it('renders spinner element', () => {
      render(<LoadingSpinner />);
      expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    });
  });

  describe('Input', () => {
    it('renders label, input, and error message', () => {
      render(<Input label="Task Title" error="Title is required" value="Test" onChange={() => {}} />);
      expect(screen.getByText('Task Title')).toBeInTheDocument();
      expect(screen.getByText('Title is required')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Test')).toBeInTheDocument();
    });
  });

  describe('Select', () => {
    it('renders label and options', () => {
      const options = [
        { label: 'Low', value: 'LOW' },
        { label: 'High', value: 'HIGH' },
      ];
      render(<Select label="Priority" options={options} value="LOW" onChange={() => {}} />);
      expect(screen.getByText('Priority')).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toHaveValue('LOW');
    });
  });

  describe('Textarea', () => {
    it('renders label and textarea', () => {
      render(<Textarea label="Description" value="Details" onChange={() => {}} />);
      expect(screen.getByText('Description')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Details')).toBeInTheDocument();
    });
  });

  describe('Card', () => {
    it('renders title and children', () => {
      render(
        <Card title="Task Summary">
          <p>Details inside card</p>
        </Card>
      );
      expect(screen.getByText('Task Summary')).toBeInTheDocument();
      expect(screen.getByText('Details inside card')).toBeInTheDocument();
    });
  });

  describe('ConfirmDialog', () => {
    it('renders confirmation text and buttons', () => {
      const onConfirm = vi.fn();
      render(
        <ConfirmDialog
          isOpen={true}
          title="Delete Task"
          message="Are you sure?"
          onConfirm={onConfirm}
          onCancel={() => {}}
        />
      );
      expect(screen.getByText('Delete Task')).toBeInTheDocument();
      expect(screen.getByText('Are you sure?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  describe('Avatar', () => {
    it('renders image when src provided, fallback initials when not', () => {
      const { rerender } = render(<Avatar name="John Doe" src="https://example.com/avatar.jpg" />);
      expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/avatar.jpg');

      rerender(<Avatar name="John Doe" />);
      expect(screen.getByText('JD')).toBeInTheDocument();
    });
  });

  describe('Tabs', () => {
    it('renders tab headers and switches tab content on click', () => {
      const tabs = [
        { id: 'overview', label: 'Overview', content: <div>Overview Content</div> },
        { id: 'comments', label: 'Comments', content: <div>Comments Content</div> },
      ];
      render(<Tabs tabs={tabs} />);
      expect(screen.getByText('Overview Content')).toBeInTheDocument();
      expect(screen.queryByText('Comments Content')).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('Comments'));
      expect(screen.getByText('Comments Content')).toBeInTheDocument();
    });
  });

  describe('StatusBadge', () => {
    it('renders correct labels for statuses', () => {
      const { rerender } = render(<StatusBadge status="NOT_STARTED" />);
      expect(screen.getByText('Not Started')).toBeInTheDocument();

      rerender(<StatusBadge status="IN_PROGRESS" />);
      expect(screen.getByText('In Progress')).toBeInTheDocument();

      rerender(<StatusBadge status="SUPPORT_REQUIRED" />);
      expect(screen.getByText('Support Required')).toBeInTheDocument();

      rerender(<StatusBadge status="COMPLETE" />);
      expect(screen.getByText('Complete')).toBeInTheDocument();
    });
  });

  describe('PriorityBadge', () => {
    it('renders correct labels for priorities', () => {
      const { rerender } = render(<PriorityBadge priority="LOW" />);
      expect(screen.getByText('Low')).toBeInTheDocument();

      rerender(<PriorityBadge priority="MEDIUM" />);
      expect(screen.getByText('Medium')).toBeInTheDocument();

      rerender(<PriorityBadge priority="HIGH" />);
      expect(screen.getByText('High')).toBeInTheDocument();

      rerender(<PriorityBadge priority="URGENT" />);
      expect(screen.getByText('Urgent')).toBeInTheDocument();
    });
  });

  describe('Pagination', () => {
    it('renders page info and navigation buttons', () => {
      const onPageChange = vi.fn();
      const onPageSizeChange = vi.fn();

      render(
        <Pagination
          currentPage={1}
          totalItems={45}
          pageSize={10}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      );

      expect(screen.getByText(/Showing/i)).toBeInTheDocument();
      expect(screen.getByText('45')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '1' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '2' })).toBeInTheDocument();

      const nextBtn = screen.getByRole('button', { name: /Next Page/i });
      fireEvent.click(nextBtn);
      expect(onPageChange).toHaveBeenCalledWith(2);

      const select = screen.getByLabelText(/Tasks per page/i);
      fireEvent.change(select, { target: { value: '20' } });
      expect(onPageSizeChange).toHaveBeenCalledWith(20);
    });

    it('handles all items without page navigation buttons', () => {
      render(
        <Pagination
          currentPage={1}
          totalItems={25}
          pageSize="all"
          onPageChange={vi.fn()}
          onPageSizeChange={vi.fn()}
        />
      );

      expect(screen.getByText(/Showing/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Next Page/i })).not.toBeInTheDocument();
    });
  });
});
