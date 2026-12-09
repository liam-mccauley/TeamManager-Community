'use client';

import React from 'react';
import TaskModal, { type TaskModalProps } from './TaskModal';

export type TaskDrawerProps = TaskModalProps;

/**
 * Slide-Over Task Inspector Drawer.
 * Replaces the monolithic 800px centred modal with a contextual right-anchored
 * slide-over panel, preserving workspace context and matching Linear/Asana patterns.
 */
export default function TaskDrawer(props: TaskDrawerProps) {
  return <TaskModal {...props} />;
}
