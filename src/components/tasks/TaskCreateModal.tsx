import React from 'react';
import TaskModal from './TaskModal';

interface TaskCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (task?: any) => void;
  currentUser?: any;
}

export default function TaskCreateModal({ isOpen, onClose, onSuccess, currentUser }: TaskCreateModalProps) {
  return (
    <TaskModal
      isOpen={isOpen}
      onClose={onClose}
      onSuccess={onSuccess}
      mode="create"
      currentUser={currentUser}
    />
  );
}
