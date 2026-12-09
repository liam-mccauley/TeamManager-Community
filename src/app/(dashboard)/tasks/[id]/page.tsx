'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import TaskDependencyIndicator from '@/components/tasks/TaskDependencyIndicator';
import TaskCollaboratorIndicator from '@/components/tasks/TaskCollaboratorIndicator';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Select from '@/components/ui/Select';
import Tabs from '@/components/ui/Tabs';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Card from '@/components/ui/Card';
import Toast from '@/components/ui/Toast';
import {
  ArrowLeft,
  Calendar,
  Clock,
  User,
  Users,
  UserCheck,
  Send,
  Paperclip,
  FileText,
  History,
  CheckCircle,
  Trash2,
  AlertTriangle,
  Edit2,
  Save,
  X,
  ExternalLink,
  Lock,
  Bell,
  RotateCw,
  Plus,
  ArrowRight,
  Award,
} from 'lucide-react';
import Link from 'next/link';
import { generateGoogleCalendarUrl } from '@/lib/calendar';
import { formatDuration, hoursToMinutes, minutesToHours } from '@/lib/duration';
import { isUserOnLeaveOnDate } from '@/lib/date-filters';
import TaskDrawer from '@/components/tasks/TaskDrawer';
import Alert from '@/components/ui/Alert';
import TeamMemberPicker from '@/components/tasks/TeamMemberPicker';
import { sortMembersAlphabetically } from '@/lib/sort-helpers';

const WEEKDAY_OPTIONS = [
  { label: 'Every Monday', value: '1' },
  { label: 'Every Tuesday', value: '2' },
  { label: 'Every Wednesday', value: '3' },
  { label: 'Every Thursday', value: '4' },
  { label: 'Every Friday', value: '5' },
  { label: 'Every Saturday', value: '6' },
  { label: 'Every Sunday', value: '0' },
];

function formatRecurrenceLabel(pattern?: string, dueDate?: string | Date): string {
  if (!pattern || pattern === 'NONE') return '';
  switch (pattern) {
    case 'DAILY_MF':
      return 'Daily (Mon-Fri)';
    case 'DAILY_SS':
      return 'Daily (7 Days)';
    case 'WEEKLY': {
      if (dueDate) {
        const days = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
        const dayName = days[new Date(dueDate).getDay()];
        return `Weekly (${dayName})`;
      }
      return 'Weekly';
    }
    case 'MONTHLY':
      return 'Monthly';
    default:
      return pattern;
  }
}

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskId = params?.id as string;
  const requestedTab = searchParams?.get('tab') || 'overview';

  const [task, setTask] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [processes, setProcesses] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [reassignUserId, setReassignUserId] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Edit Task Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Edit Form Fields
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTeamId, setEditTeamId] = useState('');
  const [editAssignedToId, setEditAssignedToId] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editProcessId, setEditProcessId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueTime, setEditDueTime] = useState('17:00');
  const [editEstimatedMinutes, setEditEstimatedMinutes] = useState('30');
  const [editPriority, setEditPriority] = useState('MEDIUM');
  const [editStatus, setEditStatus] = useState('NOT_STARTED');
  const [editIsConfidential, setEditIsConfidential] = useState(false);
  const [editIsNotifyEnabled, setEditIsNotifyEnabled] = useState(false);
  const [editNotifyUserId, setEditNotifyUserId] = useState('');
  const [editRecurrencePattern, setEditRecurrencePattern] = useState('NONE');
  const [editWeeklyDay, setEditWeeklyDay] = useState('');

  // In-app Delete Comment Modal State
  const [commentToDelete, setCommentToDelete] = useState<string | null>(null);
  const [isDeletingComment, setIsDeletingComment] = useState(false);

  // In-app Delete Task Modal State
  const [isDeleteTaskModalOpen, setIsDeleteTaskModalOpen] = useState(false);
  const [isDeletingTask, setIsDeletingTask] = useState(false);
  const [deleteRecurringMode, setDeleteRecurringMode] = useState<'series' | 'occurrence'>('series');

  // Task Dependencies State
  const [blockedBy, setBlockedBy] = useState<any[]>([]);
  const [blocking, setBlocking] = useState<any[]>([]);
  const [isAddDepModalOpen, setIsAddDepModalOpen] = useState(false);
  const [depStep, setDepStep] = useState<1 | 2>(1);
  const [selectedDepTeamId, setSelectedDepTeamId] = useState('');
  const [candidateTasks, setCandidateTasks] = useState<any[]>([]);
  const [selectedCandidateTaskId, setSelectedCandidateTaskId] = useState('');
  const [isLoadingCandidates, setIsLoadingCandidates] = useState(false);
  const [isSavingDependency, setIsSavingDependency] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);
  const [depToDelete, setDepToDelete] = useState<string | null>(null);
  const [isDeletingDep, setIsDeletingDep] = useState(false);

  // Task Collaborators State
  const [collaborators, setCollaborators] = useState<any[]>([]);
  const [isAddCollabModalOpen, setIsAddCollabModalOpen] = useState(false);
  const [collabStep, setCollabStep] = useState<1 | 2>(1);
  const [selectedCollabTeamId, setSelectedCollabTeamId] = useState('');
  const [candidateMembers, setCandidateMembers] = useState<any[]>([]);
  const [selectedCandidateUserId, setSelectedCandidateUserId] = useState('');
  const [isLoadingCollabCandidates, setIsLoadingCollabCandidates] = useState(false);
  const [isSavingCollaborator, setIsSavingCollaborator] = useState(false);
  const [collabError, setCollabError] = useState<string | null>(null);
  const [collabToDelete, setCollabToDelete] = useState<string | null>(null);
  const [isDeletingCollab, setIsDeletingCollab] = useState(false);
  const [isUpdatingMyStatus, setIsUpdatingMyStatus] = useState(false);

  const handleBack = () => {
    router.back();
  };

  const handleConfirmDeleteTask = async () => {
    setIsDeletingTask(true);
    try {
      const isRec = Boolean(
        task?.isRecurring || task?.recurringTemplateId || (task?.recurrencePattern && task.recurrencePattern !== 'NONE')
      );
      const endpoint = isRec ? `/api/tasks/${taskId}?mode=${deleteRecurringMode}` : `/api/tasks/${taskId}`;
      await api.delete(endpoint);
      handleBack();
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to delete task');
      setIsDeletingTask(false);
    }
  };

  const loadTask = async () => {
    setIsLoading(true);
    try {
      const [tData, cData, aData, uData, tmData, catData, procData, me] = await Promise.all([
        api.get(`/api/tasks/${taskId}`),
        api.get(`/api/tasks/${taskId}/comments`),
        api.get(`/api/tasks/${taskId}/attachments`),
        api.get('/api/users'),
        api.get('/api/teams'),
        api.get('/api/categories'),
        api.get('/api/processes'),
        api.get('/api/users/me'),
      ]);
      setTask(tData);
      setComments(Array.isArray(cData) ? cData : []);
      setAttachments(Array.isArray(aData) ? aData : []);
      setUsers(Array.isArray(uData) ? uData : []);
      setTeams(Array.isArray(tmData) ? tmData : []);
      setCategories(Array.isArray(catData) ? catData : []);
      setProcesses(Array.isArray(procData) ? procData : []);
      setCurrentUser(me);

      // Audit logs (managers/admins only)
      try {
        const auditData = await api.get(`/api/tasks/${taskId}/audit`);
        setAuditLogs(Array.isArray(auditData) ? auditData : []);
      } catch (err) {
        // Suppress 403 if staff member
      }

      // Dependencies
      try {
        const depData = await api.get(`/api/tasks/${taskId}/dependencies`);
        setBlockedBy(Array.isArray(depData?.blockedBy) ? depData.blockedBy : []);
        setBlocking(Array.isArray(depData?.blocking) ? depData.blocking : []);
      } catch (depErr) {
        console.error('Failed to load dependencies:', depErr);
      }

      // Collaborators
      try {
        const collabData: any = await api.get(`/api/tasks/${taskId}/collaborators`);
        setCollaborators(Array.isArray(collabData?.collaborators) ? collabData.collaborators : (Array.isArray(tData?.collaborators) ? tData.collaborators : []));
      } catch (collabErr) {
        setCollaborators(Array.isArray(tData?.collaborators) ? tData.collaborators : []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadDependencies = async () => {
    try {
      const depData = await api.get(`/api/tasks/${taskId}/dependencies`);
      setBlockedBy(Array.isArray(depData?.blockedBy) ? depData.blockedBy : []);
      setBlocking(Array.isArray(depData?.blocking) ? depData.blocking : []);
    } catch (depErr) {
      console.error('Failed to reload dependencies:', depErr);
    }
  };

  const loadCandidateTasks = async (teamId: string) => {
    setIsLoadingCandidates(true);
    setDepError(null);
    try {
      const allTasks: any = await api.get(`/api/tasks?teamId=${teamId}`);
      if (Array.isArray(allTasks)) {
        const existingDepIds = new Set(blockedBy.map((b) => b.dependsOnId));
        const filtered = allTasks.filter((t: any) => {
          if (t.status === 'COMPLETE') return false;
          if (t.id === taskId) return false;
          if (existingDepIds.has(t.id)) return false;
          if (t.isConfidential && t.assignedToId !== currentUser?.id) return false;
          return true;
        });
        const sorted = [...filtered].sort((a: any, b: any) =>
          (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' })
        );
        setCandidateTasks(sorted);
      }
    } catch (err: any) {
      console.error('Failed to fetch candidate tasks:', err);
    } finally {
      setIsLoadingCandidates(false);
    }
  };

  const handleOpenAddDepModal = () => {
    setDepStep(1);
    setDepError(null);
    setSelectedCandidateTaskId('');
    setCandidateTasks([]);
    const initialTeamId = task?.teamId || (teams[0]?.id ?? '');
    setSelectedDepTeamId(initialTeamId);
    if (initialTeamId) {
      loadCandidateTasks(initialTeamId);
    }
    setIsAddDepModalOpen(true);
  };

  const handleDepTeamChange = (teamId: string) => {
    setSelectedDepTeamId(teamId);
    setSelectedCandidateTaskId('');
    if (teamId) {
      loadCandidateTasks(teamId);
    } else {
      setCandidateTasks([]);
    }
  };

  const handleAddDependency = async () => {
    if (!selectedCandidateTaskId) return;
    setIsSavingDependency(true);
    setDepError(null);
    try {
      const res = await fetch(`/api/tasks/${taskId}/dependencies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: selectedCandidateTaskId }),
      });
      if (!res.ok) {
        const errText = await res.text();
        setDepError(errText || 'Failed to add prerequisite task');
        return;
      }
      setToastMessage('Prerequisite task linked successfully');
      setIsAddDepModalOpen(false);
      await loadDependencies();
    } catch (err: any) {
      setDepError(err.message || 'Error adding prerequisite');
    } finally {
      setIsSavingDependency(false);
    }
  };

  const handleDeleteDependency = async (dependencyId: string) => {
    setIsDeletingDep(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/dependencies?dependencyId=${dependencyId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setToastMessage('Dependency removed');
        setDepToDelete(null);
        await loadDependencies();
      }
    } catch (err) {
      console.error('Failed to delete dependency:', err);
    } finally {
      setIsDeletingDep(false);
    }
  };

  const loadCollaborators = async () => {
    try {
      const collabData: any = await api.get(`/api/tasks/${taskId}/collaborators`);
      setCollaborators(Array.isArray(collabData?.collaborators) ? collabData.collaborators : []);
    } catch (collabErr) {
      console.error('Failed to reload collaborators:', collabErr);
    }
  };

  const loadCandidateMembers = async (teamId: string) => {
    setIsLoadingCollabCandidates(true);
    setCollabError(null);
    try {
      const localTeam = teams.find((t) => t.id === teamId);
      if (localTeam?.members && Array.isArray(localTeam.members) && localTeam.members.length > 0) {
        const existingUserIds = new Set(collaborators.map((c) => c.userId || c.user?.id));
        const members = localTeam.members
          .map((m: any) => m.user)
          .filter((u: any) => u && !existingUserIds.has(u.id));
        if (localTeam.manager && !existingUserIds.has(localTeam.manager.id) && !members.some((u: any) => u.id === localTeam.manager.id)) {
          members.push(localTeam.manager);
        }
        setCandidateMembers(sortMembersAlphabetically(members));
      }

      const teamData: any = await api.get(`/api/teams/${teamId}`).catch(() => null);
      if (teamData?.members && Array.isArray(teamData.members) && teamData.members.length > 0) {
        const existingUserIds = new Set(collaborators.map((c) => c.userId || c.user?.id));
        const members = teamData.members
          .map((m: any) => m.user)
          .filter((u: any) => u && !existingUserIds.has(u.id));
        if (teamData.manager && !existingUserIds.has(teamData.manager.id) && !members.some((u: any) => u.id === teamData.manager.id)) {
          members.push(teamData.manager);
        }
        setCandidateMembers(sortMembersAlphabetically(members));
      } else if (!localTeam?.members?.length && users && users.length > 0) {
        const existingUserIds = new Set(collaborators.map((c) => c.userId || c.user?.id));
        const fallbackMembers = users.filter((u: any) => u && !existingUserIds.has(u.id));
        setCandidateMembers(sortMembersAlphabetically(fallbackMembers));
      }
    } catch (err) {
      console.error('Failed to fetch candidate members:', err);
    } finally {
      setIsLoadingCollabCandidates(false);
    }
  };

  const handleOpenAddCollabModal = () => {
    setCollabStep(1);
    setCollabError(null);
    setSelectedCandidateUserId('');
    const initialTeamId = task?.teamId || (teams[0]?.id ?? '');
    setSelectedCollabTeamId(initialTeamId);
    if (initialTeamId) {
      const localTeam = teams.find((t) => t.id === initialTeamId);
      if (localTeam?.members && Array.isArray(localTeam.members) && localTeam.members.length > 0) {
        const existingUserIds = new Set(collaborators.map((c) => c.userId || c.user?.id));
        const members = localTeam.members
          .map((m: any) => m.user)
          .filter((u: any) => u && !existingUserIds.has(u.id));
        if (localTeam.manager && !existingUserIds.has(localTeam.manager.id) && !members.some((u: any) => u.id === localTeam.manager.id)) {
          members.push(localTeam.manager);
        }
        setCandidateMembers(sortMembersAlphabetically(members));
      } else {
        setCandidateMembers([]);
      }
      loadCandidateMembers(initialTeamId);
    } else {
      setCandidateMembers([]);
    }
    setIsAddCollabModalOpen(true);
  };

  const handleCollabTeamChange = (teamId: string) => {
    setSelectedCollabTeamId(teamId);
    setSelectedCandidateUserId('');
    if (teamId) {
      loadCandidateMembers(teamId);
    } else {
      setCandidateMembers([]);
    }
  };

  const handleAddCollaborator = async (targetUserId?: string) => {
    const userIdToAssign = targetUserId || selectedCandidateUserId;
    if (!userIdToAssign) return;
    setIsSavingCollaborator(true);
    setCollabError(null);
    try {
      const res = await fetch(`/api/tasks/${taskId}/collaborators`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userIdToAssign }),
      });
      if (!res.ok) {
        const errText = await res.text();
        setCollabError(errText || 'Failed to add collaborator');
        return;
      }
      setToastMessage('Collaborator assigned successfully');
      setIsAddCollabModalOpen(false);
      await Promise.all([loadCollaborators(), loadTask()]);
    } catch (err: any) {
      setCollabError(err.message || 'Error adding collaborator');
    } finally {
      setIsSavingCollaborator(false);
    }
  };

  const handleDeleteCollaborator = async (userId: string) => {
    setIsDeletingCollab(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/collaborators?userId=${userId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setToastMessage('Collaborator removed');
        setCollabToDelete(null);
        await Promise.all([loadCollaborators(), loadTask()]);
      }
    } catch (err) {
      console.error(err);
      alert('Failed to remove collaborator');
    } finally {
      setIsDeletingCollab(false);
    }
  };

  const handleUpdateMyStatus = async (newStatus: string) => {
    setIsUpdatingMyStatus(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/collaborators/me`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setToastMessage(`Your status updated to ${newStatus.replace('_', ' ')}`);
        await Promise.all([loadCollaborators(), loadTask()]);
      } else {
        const errText = await res.text();
        alert(errText || 'Failed to update status');
      }
    } catch (err: any) {
      console.error(err);
      alert('Error updating status');
    } finally {
      setIsUpdatingMyStatus(false);
    }
  };

  useEffect(() => {
    if (taskId) {
      loadTask();
    }
  }, [taskId]);

  const handleOpenEditModal = () => {
    if (!task) return;
    setEditTitle(task.title || '');
    setEditDescription(task.description || '');
    setEditTeamId(task.teamId || '');
    setEditAssignedToId(task.assignedToId || '');
    setEditCategoryId(task.categoryId || '');
    setEditProcessId(task.processId || '');

    if (task.dueDate) {
      const d = new Date(task.dueDate);
      setEditDueDate(d.toISOString().split('T')[0]);
      const hours = String(d.getHours()).padStart(2, '0');
      const mins = String(d.getMinutes()).padStart(2, '0');
      setEditDueTime(`${hours}:${mins}`);
    } else {
      setEditDueDate('');
      setEditDueTime('17:00');
    }

    setEditEstimatedMinutes(String(hoursToMinutes(task.estimatedHours)));
    setEditPriority(task.priority || 'MEDIUM');
    setEditStatus(task.status || 'NOT_STARTED');
    setEditIsConfidential(Boolean(task.isConfidential));
    setEditIsNotifyEnabled(Boolean(task.notifyUserId));
    setEditNotifyUserId(task.notifyUserId || '');
    setEditRecurrencePattern(task.recurrencePattern || 'NONE');
    if (task.dueDate && task.recurrencePattern === 'WEEKLY') {
      setEditWeeklyDay(String(new Date(task.dueDate).getDay()));
    } else {
      setEditWeeklyDay('');
    }
    setEditError(null);
    setIsEditModalOpen(true);
  };

  // Compute members belonging to the task's current team (for quick reassignment)
  const taskTeamMembers = useMemo(() => {
    if (!task?.teamId || !teams.length) return [];
    const currentTeam = teams.find((t) => t.id === task.teamId);
    if (!currentTeam) return [];

    const membersMap = new Map<string, { id: string; name: string; email: string; leaveStart?: string | null; leaveEnd?: string | null; leaveReason?: string | null }>();
    if (currentTeam.members) {
      currentTeam.members.forEach((m: any) => {
        if (m.user) membersMap.set(m.user.id, m.user);
      });
    }
    if (currentTeam.manager) {
      membersMap.set(currentTeam.manager.id, currentTeam.manager);
    }
    return Array.from(membersMap.values());
  }, [task?.teamId, teams]);

  // Compute members belonging to the edit modal's currently selected team
  const editTeamMembers = useMemo(() => {
    if (!editTeamId || !teams.length) return [];
    const currentTeam = teams.find((t) => t.id === editTeamId);
    if (!currentTeam) return [];

    const membersMap = new Map<string, { id: string; name: string; email: string; leaveStart?: string | null; leaveEnd?: string | null; leaveReason?: string | null }>();
    if (currentTeam.members) {
      currentTeam.members.forEach((m: any) => {
        if (m.user) membersMap.set(m.user.id, m.user);
      });
    }
    if (currentTeam.manager) {
      membersMap.set(currentTeam.manager.id, currentTeam.manager);
    }
    return Array.from(membersMap.values());
  }, [editTeamId, teams]);

  // Check if edit assignee is on leave
  const editAssigneeLeaveConflict = useMemo(() => {
    if (!editAssignedToId || !editDueDate) return null;
    const member = editTeamMembers.find((m: any) => m.id === editAssignedToId);
    if (!member || !member.leaveStart || !member.leaveEnd) return null;

    const taskDate = new Date(editDueDate);
    const lStart = new Date(member.leaveStart);
    const lEnd = new Date(member.leaveEnd);
    lStart.setHours(0, 0, 0, 0);
    lEnd.setHours(23, 59, 59, 999);

    if (taskDate >= lStart && taskDate <= lEnd) {
      return {
        name: member.name,
        start: lStart.toLocaleDateString(),
        end: lEnd.toLocaleDateString(),
        reason: member.leaveReason,
      };
    }
    return null;
  }, [editAssignedToId, editDueDate, editTeamMembers]);

  // Check if quick reassign assignee is on leave
  const quickReassignLeaveConflict = useMemo(() => {
    if (!reassignUserId || !task?.dueDate) return null;
    const member = taskTeamMembers.find((m: any) => m.id === reassignUserId);
    if (!member || !member.leaveStart || !member.leaveEnd) return null;

    const taskDate = new Date(task.dueDate);
    const lStart = new Date(member.leaveStart);
    const lEnd = new Date(member.leaveEnd);
    lStart.setHours(0, 0, 0, 0);
    lEnd.setHours(23, 59, 59, 999);

    if (taskDate >= lStart && taskDate <= lEnd) {
      return {
        name: member.name,
        start: lStart.toLocaleDateString(),
        end: lEnd.toLocaleDateString(),
        reason: member.leaveReason,
      };
    }
    return null;
  }, [reassignUserId, task?.dueDate, taskTeamMembers]);

  // When team changes in Edit Modal, scope assignee to the new team
  const handleEditTeamChange = (newTeamId: string) => {
    setEditTeamId(newTeamId);
    const currentTeam = teams.find((t) => t.id === newTeamId);
    const validMemberIds: string[] = [];
    if (currentTeam?.members) {
      currentTeam.members.forEach((m: any) => {
        if (m.user) validMemberIds.push(m.user.id);
      });
    }
    if (currentTeam?.manager) {
      validMemberIds.push(currentTeam.manager.id);
    }

    if (!validMemberIds.includes(editAssignedToId)) {
      setEditAssignedToId(validMemberIds.length > 0 ? validMemberIds[0] : '');
    }
  };

  const handleSaveEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      setEditError('Task title is required');
      return;
    }
    if (!editDueDate) {
      setEditError('Due date is required');
      return;
    }
    if (!editTeamId) {
      setEditError('Team assignment is required');
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);

    try {
      const combinedDueDate = new Date(`${editDueDate}T${editDueTime || '17:00'}:00`);

      await api.patch(`/api/tasks/${taskId}`, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        teamId: editTeamId,
        assignedToId: editAssignedToId || null,
        categoryId: editCategoryId || null,
        processId: editProcessId || null,
        dueDate: combinedDueDate.toISOString(),
        estimatedHours: minutesToHours(editEstimatedMinutes),
        priority: editPriority,
        status: editStatus,
        isConfidential: editIsConfidential,
        notifyUserId: editIsNotifyEnabled && editNotifyUserId ? editNotifyUserId : null,
        recurrencePattern: editRecurrencePattern,
      });

      setIsEditModalOpen(false);
      setToastMessage('Task updated successfully!');
      await loadTask();
    } catch (err: any) {
      console.error(err);
      setEditError(err.message || 'Failed to update task');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const isCollaborative = Boolean(collaborators && collaborators.length > 1);
  const myCollaboratorRecord = isCollaborative
    ? collaborators.find(
        (c) => (c.userId && c.userId === currentUser?.id) || (c.user && c.user.id === currentUser?.id)
      )
    : null;

  const handleStatusChange = async (newStatus: string) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { status: newStatus });
      setToastMessage(`Status updated to ${newStatus.replace('_', ' ')}`);
      loadTask();
    } catch (err) {
      console.error(err);
    }
  };

  const handlePriorityChange = async (newPriority: string) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { priority: newPriority });
      setToastMessage(`Priority updated to ${newPriority}`);
      loadTask();
    } catch (err) {
      console.error(err);
    }
  };

  const [isReturningToPool, setIsReturningToPool] = useState(false);

  const handleReturnToPool = async () => {
    setIsReturningToPool(true);
    try {
      await api.patch(`/api/tasks/${taskId}`, { assignedToId: null });
      setToastMessage('Task handed back to the team pool');
      await loadTask();
    } catch (err: any) {
      console.error(err);
      setToastMessage(err.message || 'Failed to return task to pool');
    } finally {
      setIsReturningToPool(false);
    }
  };

  const handleReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignUserId) return;
    setIsReassigning(true);
    try {
      await api.post(`/api/tasks/${taskId}/reassign`, { newAssigneeId: reassignUserId });
      setReassignUserId('');
      setToastMessage('Task reassigned successfully!');
      loadTask();
    } catch (err) {
      console.error(err);
    } finally {
      setIsReassigning(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setIsSubmittingComment(true);
    try {
      await api.post(`/api/tasks/${taskId}/comments`, { content: newComment });
      setNewComment('');
      const updatedComments = await api.get(`/api/tasks/${taskId}/comments`);
      setComments(updatedComments || []);
      setToastMessage('Comment posted!');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleConfirmDeleteComment = async () => {
    if (!commentToDelete) return;
    setIsDeletingComment(true);
    try {
      await api.delete(`/api/tasks/${taskId}/comments/${commentToDelete}`);
      setComments((prev) => prev.filter((c) => c.id !== commentToDelete));
      setCommentToDelete(null);
      setToastMessage('Comment deleted');
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to delete comment');
    } finally {
      setIsDeletingComment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="text-center py-20">
        <p className="text-slate-400">Task not found.</p>
        <Link href="/tasks" className="mt-4 inline-block text-indigo-400 hover:underline">
          Return to Task List
        </Link>
      </div>
    );
  }

  const isManagerOrAdmin =
    currentUser &&
    ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role);

  const isCurrentAssignee = Boolean(
    currentUser &&
    ((task?.assignedToId && task.assignedToId === currentUser.id) ||
     (task?.assignedTo?.id && task.assignedTo.id === currentUser.id))
  );

  const isTeamManager = Boolean(
    currentUser &&
    ((task?.team?.managerId && task.team.managerId === currentUser.id) ||
     (currentUser.role === 'MANAGER' && teams.some((t) => t.id === task?.teamId && t.managerId === currentUser.id)))
  );

  const canReassignToOthers = Boolean(
    currentUser &&
    (['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN'].includes(currentUser.role) ||
     currentUser.canReallocateTasks ||
     isTeamManager ||
     currentUser.role === 'MANAGER')
  );

  const overviewTab = (
    <div className="space-y-6">
      {task.description ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 shadow-xs">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Description</h3>
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{task.description}</p>
        </div>
      ) : (
        <p className="text-xs text-slate-400 dark:text-slate-500 italic">No description provided for this task.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Category</h4>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{task.category?.name || 'Uncategorised'}</p>
        </Card>
        <Card>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">Process</h4>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{task.process?.name || 'Unassigned'}</p>
        </Card>
      </div>

      {task.requiredSkills && task.requiredSkills.length > 0 && (
        <Card>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-indigo-500" />
            <span>Required Skills & Qualifications</span>
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {task.requiredSkills.map((rs: any, idx: number) => {
              const skillName = rs.skill?.name || rs.name || 'Skill';
              return (
                <span
                  key={rs.id || rs.skillId || idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                >
                  <Award className="h-3 w-3" />
                  {skillName}
                </span>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );

  const commentsTab = (
    <div className="space-y-6">
      <form onSubmit={handleAddComment} className="space-y-3">
        <Textarea
          placeholder="Add a comment or update..."
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmittingComment} size="sm">
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Post Comment
          </Button>
        </div>
      </form>

      <div className="space-y-4">
        {comments.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">No comments yet.</p>
        ) : (
          comments.map((c) => {
            const canDelete =
              isManagerOrAdmin || (currentUser && c.user?.id === currentUser.id);

            return (
              <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 space-y-2 group shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar name={c.user?.name || 'User'} size="sm" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{c.user?.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xxs text-slate-400 dark:text-slate-500">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                    {canDelete && (
                      <button
                        onClick={() => setCommentToDelete(c.id)}
                        className="opacity-60 hover:opacity-100 p-1 text-slate-400 hover:text-red-500 rounded-md transition-all cursor-pointer"
                        title="Delete Comment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 pl-8 whitespace-pre-wrap">{c.content}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const attachmentsTab = (
    <div className="space-y-6">
      {attachments.length === 0 ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">No file attachments linked to this task.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {attachments.map((a) => (
            <a
              key={a.id}
              href={a.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-3.5 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 transition-all shadow-xs"
            >
              <Paperclip className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{a.fileName}</p>
                <p className="text-xxs text-slate-400 dark:text-slate-500 uppercase">{a.fileType || 'File'}</p>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );

  const formatAuditDetails = (action: string, details: string) => {
    if (!details) return '';
    const trimmed = details.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.title) {
          return `Task created: "${parsed.title}"`;
        }
        return Object.entries(parsed)
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ');
      } catch {
        // Fall back to original string
      }
    }
    return details;
  };

  const auditTab = (
    <div className="space-y-4">
      {auditLogs.length === 0 ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">No audit trail logs recorded.</p>
      ) : (
        <div className="relative border-l border-slate-200 dark:border-slate-800 ml-4 space-y-6">
          {auditLogs.map((log) => (
            <div key={log.id} className="relative pl-6">
              <div className="absolute -left-1.5 top-1 h-3 w-3 rounded-full border border-white dark:border-slate-900 bg-indigo-600 dark:bg-indigo-500" />
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">{log.action.replace(/_/g, ' ')}</span>
                <span className="text-xxs text-slate-400 dark:text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">{formatAuditDetails(log.action, log.details)}</p>
              {log.user && <p className="text-xxs text-slate-400 dark:text-slate-500 mt-0.5">By {log.user.name}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const hasIncompleteBlockers = blockedBy.some(
    (b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE'
  );

  const dependenciesTab = (
    <div className="space-y-6">
      {/* Soft Warning Banner if Blocked */}
      {hasIncompleteBlockers && task?.status !== 'COMPLETE' && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300 space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Task Currently Blocked</span>
          </div>
          <p>
            This task has {blockedBy.filter((b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE').length} incomplete prerequisite(s) that should be finished first. You can still update status if an override is necessary.
          </p>
        </div>
      )}

      {/* Prerequisites Section (Blocked By) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Blocked By (Prerequisites)</span>
              <span className="px-2 py-0.5 rounded-full text-xxs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {blockedBy.length}
              </span>
            </h3>
            <p className="text-xxs text-slate-500 dark:text-slate-400">
              Tasks that must be completed before work on this task can start.
            </p>
          </div>
          <Button size="sm" onClick={handleOpenAddDepModal}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Prerequisite
          </Button>
        </div>

        {blockedBy.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
            <p className="text-xs text-slate-400 dark:text-slate-500">
              No prerequisites linked. This task is ready to begin immediately.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
            {blockedBy.map((dep) => {
              const prereq = dep.dependsOn;
              const isPrereqComplete = prereq?.status === 'COMPLETE';
              return (
                <div key={dep.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                  <div className="min-w-0 flex items-center gap-3">
                    <div className="shrink-0">
                      {isPrereqComplete ? (
                        <CheckCircle className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Lock className="h-4 w-4 text-amber-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/tasks/${prereq?.id}`}
                          className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate flex items-center gap-1.5"
                        >
                          {prereq?.isConfidential && <Lock className="h-3 w-3 text-amber-500 shrink-0" />}
                          <span>{prereq?.title || 'Unknown Task'}</span>
                        </Link>
                        {prereq?.status && <StatusBadge status={prereq.status} />}
                      </div>
                      <div className="flex items-center gap-3 text-xxs text-slate-400 dark:text-slate-500 mt-1">
                        {prereq?.team?.name && <span>Team: {prereq.team.name}</span>}
                        {prereq?.assignedTo?.name && <span>Assignee: {prereq.assignedTo.name}</span>}
                        {prereq?.dueDate && (
                          <span>Due: {new Date(prereq.dueDate).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setDepToDelete(dep.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                    title="Remove Prerequisite"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Downstream Tasks Section (Blocking) */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <span>Blocking (Downstream Tasks)</span>
            <span className="px-2 py-0.5 rounded-full text-xxs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {blocking.length}
            </span>
          </h3>
          <p className="text-xxs text-slate-500 dark:text-slate-400">
            Tasks that are waiting for this task to complete before they can proceed.
          </p>
        </div>

        {blocking.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
            <p className="text-xs text-slate-400 dark:text-slate-500">
              No downstream tasks are waiting on this task.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
            {blocking.map((dep) => {
              const downstream = dep.task;
              return (
                <div key={dep.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                  <div className="min-w-0 flex items-center gap-3">
                    <ArrowRight className="h-4 w-4 text-indigo-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/tasks/${downstream?.id}`}
                          className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 truncate flex items-center gap-1.5"
                        >
                          {downstream?.isConfidential && <Lock className="h-3 w-3 text-amber-500 shrink-0" />}
                          <span>{downstream?.title || 'Unknown Task'}</span>
                        </Link>
                        {downstream?.status && <StatusBadge status={downstream.status} />}
                      </div>
                      <div className="flex items-center gap-3 text-xxs text-slate-400 dark:text-slate-500 mt-1">
                        {downstream?.team?.name && <span>Team: {downstream.team.name}</span>}
                        {downstream?.assignedTo?.name && <span>Assignee: {downstream.assignedTo.name}</span>}
                        {downstream?.dueDate && (
                          <span>Due: {new Date(downstream.dueDate).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const collaboratorsTab = (
    <div className="space-y-6">
      {/* Individual Status Display for current collaborator (Read-Only) */}
      {myCollaboratorRecord && (
        <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>Your Individual Status:</span>
                <StatusBadge status={myCollaboratorRecord.status} />
              </h4>
              <p className="text-xxs text-slate-500 dark:text-slate-400 mt-0.5">
                Your personal status is updated using the regular task status controls. Overall task will complete once all assigned members finish.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Collaborators List Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Assigned Collaborators</span>
              <span className="px-2 py-0.5 rounded-full text-xxs font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                {collaborators.length}
              </span>
            </h3>
            <p className="text-xxs text-slate-500 dark:text-slate-400">
              Colleagues collaborating on this shared task across operations teams.
            </p>
          </div>
          <Button size="sm" onClick={handleOpenAddCollabModal}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add Collaborator
          </Button>
        </div>

        {collaborators.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
            <Users className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No additional collaborators assigned.
            </p>
            <p className="text-xxs text-slate-400 dark:text-slate-500">
              Click &quot;Add Collaborator&quot; to assign colleagues from any team to work together on this task.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
            {collaborators.map((c) => {
              const u = c.user;
              const isCollabComplete = c.status === 'COMPLETE';
              const teamName = u?.teams?.[0]?.team?.name || task?.team?.name;
              const canRemove = isManagerOrAdmin || task?.createdById === currentUser?.id || currentUser?.id === (c.userId || u?.id);

              return (
                <div key={c.id || c.userId} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                  <div className="min-w-0 flex items-center gap-3">
                    <Avatar name={u?.name || 'Member'} src={u?.profileImage} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {u?.name || 'Team Member'}
                        </span>
                        {teamName && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            {teamName}
                          </span>
                        )}
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="flex items-center gap-3 text-xxs text-slate-400 dark:text-slate-500 mt-1">
                        <span>{u?.email}</span>
                        {c.completedAt && (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" />
                            Completed {new Date(c.completedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {canRemove && (
                    <button
                      onClick={() => setCollabToDelete(c.userId || u?.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                      title="Remove collaborator from task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const tabItems = [
    { id: 'overview', label: 'Overview', content: overviewTab },
    ...(isCollaborative
      ? [{ id: 'collaborators', label: 'Collaborators', badge: collaborators.length > 0 ? collaborators.length : undefined, content: collaboratorsTab }]
      : []),
    { id: 'dependencies', label: 'Dependencies', badge: blockedBy.length > 0 ? blockedBy.length : undefined, content: dependenciesTab },
    { id: 'comments', label: 'Comments', badge: comments.length, content: commentsTab },
    { id: 'attachments', label: 'Attachments', badge: attachments.length, content: attachmentsTab },
  ];

  if (auditLogs.length > 0) {
    tabItems.push({ id: 'audit', label: 'Audit Trail', badge: auditLogs.length, content: auditTab });
  }

  return (
    <div className="space-y-6">
      {toastMessage && (
        <Toast message={toastMessage} variant="success" onClose={() => setToastMessage(null)} />
      )}

      {/* Top Header Bar with Back Button, Edit Task Button and Delete Task Button */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Previous Screen
        </button>

        <div className="flex items-center gap-2">
          {task && (
            <a
              href={generateGoogleCalendarUrl(task)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-xs transition-all cursor-pointer"
              title="Add task to your Google Calendar"
            >
              <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Add to Google Calendar</span>
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </a>
          )}

          <Button onClick={handleOpenEditModal} size="sm">
            <Edit2 className="h-3.5 w-3.5 mr-1.5" />
            Edit Task
          </Button>

          {(isManagerOrAdmin || (currentUser && task.createdById === currentUser.id)) && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setIsDeleteTaskModalOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Delete Task
            </Button>
          )}
        </div>
      </div>

      {task?.status === 'COMPLETE' && task?.activeRecurringInstance && (
        <div
          data-testid="active-recurring-instance-banner"
          className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/80 dark:bg-indigo-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
              Viewing Completed Historical Occurrence
            </p>
            <p className="text-xs text-indigo-800 dark:text-indigo-300">
              This recurring task has an open active instance scheduled for{' '}
              <strong>{new Date(task.activeRecurringInstance.dueDate).toLocaleString()}</strong>.
            </p>
          </div>
          <Link
            href={`/tasks/${task.activeRecurringInstance.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors shrink-0"
          >
            <span>View Current Active Instance</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Main Grid Header */}
      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Task Title & Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                {hasIncompleteBlockers && task.status !== 'COMPLETE' && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 text-xs"
                    title="This task is blocked by incomplete prerequisite tasks"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Blocked
                  </span>
                )}
                <TaskDependencyIndicator
                  taskId={task.id}
                  taskStatus={task.status}
                  blockedBy={blockedBy}
                  blocking={blocking}
                  size="sm"
                />
                <TaskCollaboratorIndicator
                  taskId={task.id}
                  collaborators={collaborators}
                  size="sm"
                />
              </div>
              <Button onClick={handleOpenEditModal} variant="ghost" size="sm" className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300">
                <Edit2 className="h-3.5 w-3.5 mr-1" />
                Edit Details
              </Button>
            </div>

            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                {task.isConfidential && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 shrink-0">
                    <Lock className="h-3.5 w-3.5" />
                    Confidential
                  </span>
                )}
                {task.isRecurring && task.recurrencePattern && task.recurrencePattern !== 'NONE' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30 shrink-0">
                    <RotateCw className="h-3.5 w-3.5" />
                    {formatRecurrenceLabel(task.recurrencePattern, task.dueDate)}
                  </span>
                )}
                <span>{task.title}</span>
              </h1>
            </div>

            {task.isConfidential && currentUser?.id !== task.assignedToId && (
              <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>This task has been flagged as confidential. Task title and details are restricted to the assigned team member.</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Due: {new Date(task.dueDate).toLocaleDateString()} at {new Date(task.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Est: {formatDuration(task.estimatedHours)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Team: {task.team?.name || 'Unassigned'}</span>
              </div>
              {task.notifyUser && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium border border-indigo-100 dark:border-indigo-900/40">
                  <Bell className="h-3.5 w-3.5 text-indigo-500" />
                  <span>Status Tracking: Notifying {task.notifyUser.name}</span>
                </div>
              )}
            </div>
          </div>

          {/* Tab Content Section */}
          <Tabs key={requestedTab} tabs={tabItems} defaultTabId={requestedTab} />
        </div>

        {/* Sidebar Controls */}
        <div className="space-y-6">
          {/* Status & Priority Selectors */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">Quick Actions</h3>

            <Select
              label="Update Status"
              value={myCollaboratorRecord ? myCollaboratorRecord.status : task.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              options={[
                { label: 'Not Started', value: 'NOT_STARTED' },
                { label: 'In Progress', value: 'IN_PROGRESS' },
                ...(myCollaboratorRecord ? [{ label: 'Waiting', value: 'WAITING' }] : []),
                { label: 'Support Required', value: 'SUPPORT_REQUIRED' },
                { label: 'Complete', value: 'COMPLETE' },
              ]}
            />

            <Select
              label="Update Priority"
              value={task.priority}
              onChange={(e) => handlePriorityChange(e.target.value)}
              options={[
                { label: 'Low', value: 'LOW' },
                { label: 'Medium', value: 'MEDIUM' },
                { label: 'High', value: 'HIGH' },
                { label: 'Urgent', value: 'URGENT' },
              ]}
            />
          </div>

          {/* Assignee Card & Reassign */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">Current Assignee</h3>
              <span className="text-xxs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium">
                {task.team?.name || 'No Team'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={task.assignedTo?.name || 'Unassigned'} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{task.assignedTo?.name || 'Unassigned'}</p>
                  <p className="text-xs text-slate-500 truncate">{task.assignedTo?.email}</p>
                </div>
              </div>
              {!isCollaborative && (isManagerOrAdmin || task?.createdById === currentUser?.id || currentUser?.id === task?.assignedToId) && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenAddCollabModal}
                  className="text-xs shrink-0"
                  title="Add collaborator to work on this task together"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Collaborator
                </Button>
              )}
            </div>

            {canReassignToOthers ? (
              <form onSubmit={handleReassign} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div>
                  <Select
                    label="Reassign To (Team Member)"
                    value={reassignUserId}
                    onChange={(e) => setReassignUserId(e.target.value)}
                    disabled={taskTeamMembers.filter((u) => u.id !== task.assignedToId).length === 0}
                    options={[
                      { label: 'Select team member...', value: '' },
                      ...taskTeamMembers
                        .filter((u) => u.id !== task.assignedToId)
                        .map((u) => ({
                          label: `${u.name}${isUserOnLeaveOnDate(u, task?.dueDate) ? ' [🏖️ On Leave]' : ''}`,
                          value: u.id,
                        })),
                    ]}
                  />
                  {taskTeamMembers.filter((u) => u.id !== task.assignedToId).length === 0 && (
                    <p className="text-xxs text-slate-400 dark:text-slate-500 mt-1">
                      No other members in this team. To assign to another team, click <strong>Edit Details</strong> above.
                    </p>
                  )}
                </div>

                {/* Quick Reassign Leave Conflict Warning */}
                {quickReassignLeaveConflict && (
                  <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300 space-y-1 animate-in fade-in">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Assignee Leave Warning</span>
                    </div>
                    <p>
                      <strong>{quickReassignLeaveConflict.name}</strong> is scheduled on leave ({quickReassignLeaveConflict.start} – {quickReassignLeaveConflict.end}).
                    </p>
                  </div>
                )}

                <Button
                  type="submit"
                  size="sm"
                  isLoading={isReassigning}
                  disabled={!reassignUserId}
                  className="w-full"
                >
                  Reassign Task
                </Button>
              </form>
            ) : isCurrentAssignee ? (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-600 dark:text-slate-400">
                  You are assigned to this task. If you are unable to complete it, you can return it to the team pool for your manager to reallocate.
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={isReturningToPool}
                  onClick={handleReturnToPool}
                  className="w-full"
                >
                  Return to Team Pool
                </Button>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xxs text-slate-400 dark:text-slate-500 italic">
                  Only team managers and authorised reallocators can reassign this task.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Edit Full Task Modal */}
      {/* ========================================================================= */}
      <TaskDrawer
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSuccess={() => {
          setIsEditModalOpen(false);
          loadTask();
        }}
        mode="edit"
        initialTask={task}
        currentUser={currentUser}
      />

      {/* Delete Comment In-App Modal */}
      <Modal
        isOpen={!!commentToDelete}
        onClose={() => setCommentToDelete(null)}
        title="Delete Comment?"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-4 text-xs text-red-300 space-y-2">
            <p className="font-bold flex items-center gap-1.5 text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Confirmation Required
            </p>
            <p>
              Are you sure you want to permanently remove this comment? This action cannot be undone.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCommentToDelete(null)}
              disabled={isDeletingComment}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDeleteComment}
              isLoading={isDeletingComment}
            >
              Delete Comment
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Task In-App Modal */}
      <Modal
        isOpen={isDeleteTaskModalOpen}
        onClose={() => setIsDeleteTaskModalOpen(false)}
        title="Delete Task Permanently?"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-4 text-xs text-red-300 space-y-2">
            <p className="font-bold flex items-center gap-1.5 text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Warning: Permanent Deletion
            </p>
            <p>
              Are you sure you want to permanently delete task <strong>"{task.title}"</strong>?
              This will remove all associated comments, attachments, and audit trail entries. This action cannot be undone.
            </p>
          </div>

          {Boolean(
            task?.isRecurring || task?.recurringTemplateId || (task?.recurrencePattern && task.recurrencePattern !== 'NONE')
          ) && (
            <fieldset className="space-y-2.5 pt-1 border-0 p-0 m-0">
              <legend className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                This is a recurring task. How would you like to delete it?
              </legend>
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  deleteRecurringMode === 'series'
                    ? 'border-red-500/60 bg-red-50/50 dark:bg-red-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <input
                  type="radio"
                  name="deleteRecurringMode"
                  value="series"
                  checked={deleteRecurringMode === 'series'}
                  onChange={() => setDeleteRecurringMode('series')}
                  className="mt-0.5 accent-red-600 text-red-600 focus:ring-red-500"
                />
                <div className="text-xs space-y-0.5">
                  <span className="font-bold text-slate-900 dark:text-white block">
                    Delete entire recurring series
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 block">
                    Permanently deletes this task and removes all future projected recurring instances.
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                  deleteRecurringMode === 'occurrence'
                    ? 'border-indigo-500/60 bg-indigo-50/50 dark:bg-indigo-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <input
                  type="radio"
                  name="deleteRecurringMode"
                  value="occurrence"
                  checked={deleteRecurringMode === 'occurrence'}
                  onChange={() => setDeleteRecurringMode('occurrence')}
                  className="mt-0.5 accent-indigo-600 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="text-xs space-y-0.5">
                  <span className="font-bold text-slate-900 dark:text-white block">
                    Delete only this occurrence (advance to next due date)
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 block">
                    Skips this iteration and schedules the next active instance on its next recurring due date.
                  </span>
                </div>
              </label>
            </fieldset>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDeleteTaskModalOpen(false)}
              disabled={isDeletingTask}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDeleteTask}
              isLoading={isDeletingTask}
            >
              Delete Task
            </Button>
          </div>
        </div>
      </Modal>

      {/* 2-Step Add Prerequisite Modal */}
      <Modal
        isOpen={isAddDepModalOpen}
        onClose={() => setIsAddDepModalOpen(false)}
        title="Add Task Prerequisite"
        maxWidth="lg"
      >
        <div className="space-y-4">
          {depError && (
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-950/30 text-xs text-red-200 font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{depError}</span>
            </div>
          )}

          {/* Stepper Header */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 text-xs">
            <button
              type="button"
              onClick={() => setDepStep(1)}
              className={`font-semibold cursor-pointer ${depStep === 1 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`}
            >
              1. Select Team
            </button>
            <span className="text-slate-300 dark:text-slate-700">→</span>
            <button
              type="button"
              disabled={!selectedDepTeamId}
              onClick={() => setDepStep(2)}
              className={`font-semibold cursor-pointer ${depStep === 2 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`}
            >
              2. Choose Incomplete Task
            </button>
          </div>

          {depStep === 1 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose the team that owns the prerequisite task. You can select within this task&apos;s team or link across different teams.
              </p>
              <Select
                label="Team"
                value={selectedDepTeamId}
                onChange={(e) => handleDepTeamChange(e.target.value)}
                options={[
                  { label: 'Select team...', value: '' },
                  ...teams.map((t) => ({
                    label: t.name,
                    value: t.id,
                  })),
                ]}
              />
              <div className="flex justify-end pt-2">
                <Button
                  size="sm"
                  disabled={!selectedDepTeamId}
                  onClick={() => setDepStep(2)}
                >
                  Continue to Tasks
                </Button>
              </div>
            </div>
          )}

          {depStep === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select an incomplete task from <strong>{teams.find((t) => t.id === selectedDepTeamId)?.name || 'selected team'}</strong>:
                </p>
                <button
                  type="button"
                  onClick={() => setDepStep(1)}
                  className="text-xxs text-indigo-600 dark:text-indigo-400 underline cursor-pointer"
                >
                  Change Team
                </button>
              </div>

              {isLoadingCandidates ? (
                <div className="py-8 flex justify-center">
                  <LoadingSpinner size="md" />
                </div>
              ) : candidateTasks.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-400">
                  No eligible incomplete tasks found in this team.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
                  {candidateTasks.map((cand) => (
                    <label
                      key={cand.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-all ${
                        selectedCandidateTaskId === cand.id
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="candidateTask"
                        value={cand.id}
                        checked={selectedCandidateTaskId === cand.id}
                        onChange={() => setSelectedCandidateTaskId(cand.id)}
                        className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cand.title}
                        </p>
                        <div className="flex items-center gap-2 text-xxs text-slate-400 mt-0.5">
                          <span>Status: {cand.status}</span>
                          <span>•</span>
                          <span>Due: {new Date(cand.dueDate).toLocaleDateString()}</span>
                          {cand.assignedTo?.name && (
                            <>
                              <span>•</span>
                              <span>Assignee: {cand.assignedTo.name}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDepStep(1)}
                >
                  Back
                </Button>
                <Button
                  size="sm"
                  isLoading={isSavingDependency}
                  disabled={!selectedCandidateTaskId}
                  onClick={handleAddDependency}
                >
                  Link Prerequisite
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Prerequisite Confirmation Modal */}
      <Modal
        isOpen={Boolean(depToDelete)}
        onClose={() => setDepToDelete(null)}
        title="Remove Prerequisite Link"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Are you sure you want to remove this prerequisite relationship? This will allow work on this task to proceed independently.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDepToDelete(null)}
              disabled={isDeletingDep}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => depToDelete && handleDeleteDependency(depToDelete)}
              isLoading={isDeletingDep}
            >
              Remove Link
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Collaborator Modal (2 Steps: Team -> Member) */}
      <Modal
        isOpen={isAddCollabModalOpen}
        onClose={() => setIsAddCollabModalOpen(false)}
        title="Add Task Collaborator"
        maxWidth="lg"
      >
        <div className="space-y-4">
          {collabError && (
            <Alert variant="error">
              {collabError}
            </Alert>
          )}

          <TeamMemberPicker
            variant="stepper"
            teams={teams}
            defaultTeamId={selectedCollabTeamId || task?.teamId || (teams[0]?.id ?? '')}
            excludeUserIds={collaborators.map((c) => c.userId || c.user?.id)}
            dueDate={task?.dueDate}
            candidateMembers={candidateMembers.length > 0 ? candidateMembers : undefined}
            isLoading={isLoadingCollabCandidates}
            isSubmitting={isSavingCollaborator}
            confirmLabel="Assign Collaborator"
            onTeamChange={handleCollabTeamChange}
            onCancel={() => setIsAddCollabModalOpen(false)}
            onConfirm={(member) => handleAddCollaborator(member.userId)}
          />
        </div>
      </Modal>

      {/* Delete Collaborator Confirmation Modal */}
      <Modal
        isOpen={Boolean(collabToDelete)}
        onClose={() => setCollabToDelete(null)}
        title="Remove Collaborator"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Are you sure you want to remove this collaborator from the task? Their individual status tracking will be removed and their workload hours for this task will be unassigned.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCollabToDelete(null)}
              disabled={isDeletingCollab}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => collabToDelete && handleDeleteCollaborator(collabToDelete)}
              isLoading={isDeletingCollab}
            >
              Remove Collaborator
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
