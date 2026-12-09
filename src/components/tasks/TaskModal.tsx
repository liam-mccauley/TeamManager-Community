import React, { useState, useEffect, useMemo } from 'react';
import Drawer from '../ui/Drawer';
import Input from '../ui/Input';
import Textarea from '../ui/Textarea';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import ToggleRow from '../ui/ToggleRow';
import MemberChip from './MemberChip';
import TeamMemberPicker from './TeamMemberPicker';
import SkillsMultiSelect from '../ui/SkillsMultiSelect';
import { api } from '@/lib/api';
import { sortMembersAlphabetically } from '@/lib/sort-helpers';
import { Users, Lock, Bell, Plus, UserCheck, Award, Check } from 'lucide-react';
import Link from 'next/link';

export interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedTask?: any) => void;
  mode?: 'create' | 'edit';
  initialTask?: any;
  currentUser?: any;
}

interface TeamWithMembers {
  id: string;
  name: string;
  members?: Array<{ user: { id: string; name: string; email: string; role: string; profileImage?: string | null; leaveStart?: string | null; leaveEnd?: string | null; leaveReason?: string | null } }>;
  manager?: { id: string; name: string; email: string; role: string; profileImage?: string | null; leaveStart?: string | null; leaveEnd?: string | null; leaveReason?: string | null } | null;
}

interface AssignedMemberItem {
  userId: string;
  userName: string;
  teamId: string;
  teamName: string;
  profileImage?: string | null;
  leaveStart?: string | null;
  leaveEnd?: string | null;
  leaveReason?: string | null;
}

function getNextHourString(): string {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

const WEEKDAY_OPTIONS = [
  { label: 'Weekly (Same day as Due Date)', value: '' },
  { label: 'Every Monday', value: '1' },
  { label: 'Every Tuesday', value: '2' },
  { label: 'Every Wednesday', value: '3' },
  { label: 'Every Thursday', value: '4' },
  { label: 'Every Friday', value: '5' },
  { label: 'Every Saturday', value: '6' },
  { label: 'Every Sunday', value: '0' },
];

export default function TaskModal({
  isOpen,
  onClose,
  onSuccess,
  mode: propMode,
  initialTask = null,
  currentUser: propCurrentUser,
}: TaskModalProps) {
  const mode = propMode || (initialTask ? 'edit' : 'create');
  const [currentUser, setCurrentUser] = useState<any>(propCurrentUser || null);

  useEffect(() => {
    if (propCurrentUser) {
      setCurrentUser(propCurrentUser);
    }
  }, [propCurrentUser]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [dueDate, setDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueTime, setDueTime] = useState(getNextHourString());
  const [estimatedMinutes, setEstimatedMinutes] = useState('30');
  const [teamId, setTeamId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [processId, setProcessId] = useState('');
  const [recurrencePattern, setRecurrencePattern] = useState('NONE');
  const [weeklyDay, setWeeklyDay] = useState('');
  const [isConfidential, setIsConfidential] = useState(false);
  const [isUnallocated, setIsUnallocated] = useState(false);
  const [isNotifyEnabled, setIsNotifyEnabled] = useState(false);
  const [notifyTeamId, setNotifyTeamId] = useState('');
  const [notifyUserId, setNotifyUserId] = useState('');

  // Unified Assigned Members State
  const [assignedMembers, setAssignedMembers] = useState<AssignedMemberItem[]>([]);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [pendingPickerMember, setPendingPickerMember] = useState<AssignedMemberItem | null>(null);
  const [selectedPickerTeamId, setSelectedPickerTeamId] = useState('');

  const [teams, setTeams] = useState<TeamWithMembers[]>([]);
  const [allCompanyTeams, setAllCompanyTeams] = useState<TeamWithMembers[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [processes, setProcesses] = useState<{ id: string; name: string }[]>([]);
  const [companyUsers, setCompanyUsers] = useState<any[]>([]);
  const [availableSkills, setAvailableSkills] = useState<Array<{ id: string; name: string; description?: string | null }>>([]);
  const [requiredSkillIds, setRequiredSkillIds] = useState<string[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Immediate sync when opening in edit mode
  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialTask) {
        setTitle(initialTask.title || '');
        setDescription(initialTask.description || '');
        setPriority(initialTask.priority || 'MEDIUM');
        if (initialTask.dueDate) {
          const d = new Date(initialTask.dueDate);
          setDueDate(d.toISOString().split('T')[0]);
          const hrs = String(d.getHours()).padStart(2, '0');
          const mins = String(d.getMinutes()).padStart(2, '0');
          setDueTime(`${hrs}:${mins}`);
        }
        if (initialTask.estimatedHours != null) {
          setEstimatedMinutes(String(Math.round(initialTask.estimatedHours * 60)));
        }
        const taskTeamId = initialTask.teamId || initialTask.team?.id || '';
        setTeamId(taskTeamId);
        setSelectedPickerTeamId(taskTeamId);
        setCategoryId(initialTask.categoryId || initialTask.category?.id || '');
        setProcessId(initialTask.processId || initialTask.process?.id || '');
        setRecurrencePattern(initialTask.recurrencePattern || (initialTask.isRecurring ? 'DAILY_MF' : 'NONE'));
        setIsConfidential(Boolean(initialTask.isConfidential));
        const hasCollaborators = Boolean(initialTask.collaborators && initialTask.collaborators.length > 0);
        setIsUnallocated(!initialTask.assignedToId && !initialTask.assignedTo && !hasCollaborators);

        const initialSkillIds = initialTask.requiredSkills
          ? initialTask.requiredSkills.map((s: any) => s.skillId || s.skill?.id || s.id)
          : (initialTask.requiredSkillIds || []);
        setRequiredSkillIds(initialSkillIds.filter(Boolean));

        const existingMembers: AssignedMemberItem[] = [];
        if (initialTask.assignedTo) {
          existingMembers.push({
            userId: initialTask.assignedTo.id,
            userName: initialTask.assignedTo.name,
            teamId: taskTeamId,
            teamName: initialTask.team?.name || 'Team',
            profileImage: initialTask.assignedTo.profileImage,
            leaveStart: initialTask.assignedTo.leaveStart,
            leaveEnd: initialTask.assignedTo.leaveEnd,
            leaveReason: initialTask.assignedTo.leaveReason,
          });
        }
        if (initialTask.collaborators && Array.isArray(initialTask.collaborators)) {
          initialTask.collaborators.forEach((collab: any) => {
            const u = collab.user || collab;
            if (u && !existingMembers.some((m) => m.userId === u.id)) {
              existingMembers.push({
                userId: u.id,
                userName: u.name,
                teamId: u.teamId || taskTeamId,
                teamName: 'Team',
                profileImage: u.profileImage,
                leaveStart: u.leaveStart,
                leaveEnd: u.leaveEnd,
                leaveReason: u.leaveReason,
              });
            }
          });
        }
        setAssignedMembers(existingMembers);

        if (initialTask.notifyUserId) {
          setIsNotifyEnabled(true);
          setNotifyUserId(initialTask.notifyUserId);
          setNotifyTeamId(taskTeamId);
        } else {
          setIsNotifyEnabled(false);
          setNotifyUserId('');
          setNotifyTeamId(taskTeamId);
        }
      } else if (mode === 'create') {
        setTitle('');
        setDescription('');
        setPriority('MEDIUM');
        setDueDate(new Date().toISOString().split('T')[0]);
        setDueTime(getNextHourString());
        setEstimatedMinutes('30');
        setCategoryId('');
        setProcessId('');
        setRecurrencePattern('NONE');
        setWeeklyDay('');
        setIsConfidential(false);
        setIsUnallocated(false);
        setIsNotifyEnabled(false);
        setNotifyUserId('');
        setAssignedMembers([]);
        setIsAddingMember(false);
        setPendingPickerMember(null);
        setRequiredSkillIds([]);
      }
    }
  }, [isOpen, mode, initialTask]);

  // Load options on open
  useEffect(() => {
    if (isOpen) {
      const loadOptions = async () => {
        try {
          const [tHierarchical, tFallback, c, p, me, u, sk] = await Promise.all([
            api.get('/api/teams?hierarchical=true').catch(() => []),
            api.get('/api/teams').catch(() => []),
            api.get('/api/categories'),
            api.get('/api/processes'),
            propCurrentUser ? Promise.resolve(propCurrentUser) : api.get('/api/users/me').catch(() => null),
            api.get('/api/users').catch(() => []),
            api.get('/api/skills').catch(() => []),
          ]);
          const loadedTeams: TeamWithMembers[] =
            Array.isArray(tHierarchical) && tHierarchical.length > 0 ? tHierarchical : (tFallback || []);
          const allTeams: TeamWithMembers[] =
            Array.isArray(tFallback) && tFallback.length > 0 ? tFallback : loadedTeams;
          setTeams(loadedTeams);
          setAllCompanyTeams(allTeams);
          setCategories(c || []);
          setProcesses(p || []);
          if (Array.isArray(u)) {
            setCompanyUsers(u);
          }
          if (Array.isArray(sk)) {
            setAvailableSkills(sk);
          }
          if (me && me.id) {
            setCurrentUser(me);
          }

          if (mode === 'create' && loadedTeams.length > 0 && !teamId) {
            const initialTeam = loadedTeams[0];
            setTeamId(initialTeam.id);
            setSelectedPickerTeamId(initialTeam.id);
            setNotifyTeamId(initialTeam.id);
          }
        } catch (err) {
          console.error('Failed to load form options:', err);
        }
      };
      loadOptions();
    }
  }, [isOpen, mode, teamId, propCurrentUser]);

  // Handle Primary Team change
  const handleTeamChange = (newTeamId: string) => {
    setTeamId(newTeamId);
    setError('');
    setSelectedPickerTeamId(newTeamId);
    if (!notifyTeamId || notifyTeamId === teamId) {
      setNotifyTeamId(newTeamId);
    }
  };



  // Real-time leave conflict detector across all assigned members
  const memberLeaveConflicts = useMemo(() => {
    if (!dueDate || assignedMembers.length === 0) return [];
    const taskDate = new Date(dueDate);

    const conflicts: Array<{ name: string; start: string; end: string; reason?: string | null }> = [];
    assignedMembers.forEach((m) => {
      if (m.leaveStart && m.leaveEnd) {
        const lStart = new Date(m.leaveStart);
        const lEnd = new Date(m.leaveEnd);
        lStart.setHours(0, 0, 0, 0);
        lEnd.setHours(23, 59, 59, 999);
        if (taskDate >= lStart && taskDate <= lEnd) {
          conflicts.push({
            name: m.userName,
            start: lStart.toLocaleDateString(),
            end: lEnd.toLocaleDateString(),
            reason: m.leaveReason,
          });
        }
      }
    });
    return conflicts;
  }, [dueDate, assignedMembers]);

  const skillsModuleEnabled = currentUser?.skillsEnabled !== false;

  // Real-time skill mismatch detector across all assigned members
  const memberSkillMismatches = useMemo(() => {
    if (!skillsModuleEnabled || requiredSkillIds.length === 0 || assignedMembers.length === 0) return [];
    const reqSkills = availableSkills.filter((s) => requiredSkillIds.includes(s.id));
    const mismatches: Array<{ userId: string; name: string; missingSkills: string[] }> = [];

    assignedMembers.forEach((member) => {
      let userObj = companyUsers.find((u) => u.id === member.userId);
      if (!userObj) {
        for (const t of teams) {
          const tm = t.members?.find((m: any) => m.user?.id === member.userId)?.user;
          if (tm) {
            userObj = tm;
            break;
          }
          if (t.manager?.id === member.userId) {
            userObj = t.manager;
            break;
          }
        }
      }
      if (userObj) {
        const userSkillIds = new Set((userObj.skills || []).map((s: any) => s.id));
        const missing = reqSkills.filter((s) => !userSkillIds.has(s.id)).map((s) => s.name);
        if (missing.length > 0) {
          mismatches.push({
            userId: member.userId,
            name: member.userName,
            missingSkills: missing,
          });
        }
      }
    });

    return mismatches;
  }, [requiredSkillIds, assignedMembers, availableSkills, companyUsers, teams]);

  const isCurrentAssignee = Boolean(
    currentUser &&
    ((initialTask?.assignedToId && initialTask?.assignedToId === currentUser.id) ||
     (initialTask?.assignedTo?.id && initialTask?.assignedTo.id === currentUser.id))
  );

  const hasConfidentialPrivilege = Boolean(
    currentUser &&
    (currentUser.canMarkConfidential ||
     currentUser.role === 'MANAGER' ||
     currentUser.role === 'COMPANY_ADMIN' ||
     currentUser.role === 'SUPER_ADMIN')
  );

  const canModifyConfidential = hasConfidentialPrivilege || (mode === 'edit' && Boolean(initialTask?.isConfidential) && isCurrentAssignee);

  const confidentialDescription = !canModifyConfidential
    ? 'Requires Confidential Whitelist permission or Manager access to configure.'
    : (!hasConfidentialPrivilege && mode === 'edit' && initialTask?.isConfidential && isCurrentAssignee)
    ? 'As the assigned owner, you can unmark this confidential task to make it visible to your team.'
    : 'Hides task name and notes from colleagues who are not assigned to this task.';

  // Compute eligible notify members scoped by notifyTeamId, sorted strictly A-Z
  const notifyTeamMembers = useMemo(() => {
    const activeTeamId = notifyTeamId || teamId || (teams[0]?.id ?? '');
    const t = teams.find((team) => team.id === activeTeamId);
    if (!t) return [];

    const members: Array<{ id: string; name: string; email?: string }> = [];
    if (t.members) {
      t.members.forEach((m) => {
        if (m.user && !members.some((u) => u.id === m.user.id)) {
          members.push({ id: m.user.id, name: m.user.name, email: m.user.email });
        }
      });
    }
    if (t.manager && !members.some((u) => u.id === t.manager!.id)) {
      members.push({ id: t.manager.id, name: t.manager.name, email: t.manager.email });
    }

    return sortMembersAlphabetically(members);
  }, [notifyTeamId, teamId, teams]);

  const handleOpenAddMember = () => {
    setSelectedPickerTeamId(teamId || (teams[0]?.id ?? ''));
    setPendingPickerMember(null);
    setIsAddingMember(true);
  };

  const handleRemoveMember = (userId: string) => {
    setAssignedMembers((prev) => prev.filter((m) => m.userId !== userId));
  };

  const isAssignedToMe = useMemo(() => {
    if (!currentUser?.id) return false;
    return assignedMembers.some((m) => m.userId === currentUser.id);
  }, [currentUser, assignedMembers]);

  const handleAssignToMe = () => {
    if (!currentUser?.id) return;
    if (assignedMembers.some((m) => m.userId === currentUser.id)) return;

    let userTeam = teams.find(
      (t) =>
        t.id === teamId &&
        (t.members?.some((m) => m.user?.id === currentUser.id) || t.manager?.id === currentUser.id)
    );
    if (!userTeam) {
      userTeam = teams.find(
        (t) =>
          t.members?.some((m) => m.user?.id === currentUser.id) ||
          t.manager?.id === currentUser.id
      );
    }

    const targetTeamId = userTeam?.id || teamId || (teams[0]?.id ?? '');
    const targetTeamName = userTeam?.name || teams.find((t) => t.id === targetTeamId)?.name || 'Team';

    if (assignedMembers.length === 0 && userTeam && teamId !== userTeam.id) {
      setTeamId(userTeam.id);
      setSelectedPickerTeamId(userTeam.id);
    }

    const newMember: AssignedMemberItem = {
      userId: currentUser.id,
      userName: currentUser.name || 'Current User',
      teamId: targetTeamId,
      teamName: targetTeamName,
      profileImage: currentUser.profileImage,
      leaveStart: currentUser.leaveStart,
      leaveEnd: currentUser.leaveEnd,
      leaveReason: currentUser.leaveReason,
    };

    setAssignedMembers((prev) => [...prev, newMember]);
    setIsAddingMember(false);
    setPendingPickerMember(null);
    setIsUnallocated(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    if (!teamId) {
      setError('Team is required');
      return;
    }

    // Auto-commit any in-flight selected member from the picker
    let effectiveAssignedMembers = [...assignedMembers];
    if (isAddingMember && pendingPickerMember) {
      if (!effectiveAssignedMembers.some((m) => m.userId === pendingPickerMember.userId)) {
        effectiveAssignedMembers.push(pendingPickerMember);
        setAssignedMembers(effectiveAssignedMembers);
      }
      setIsAddingMember(false);
      setPendingPickerMember(null);
      setIsUnallocated(false);
    }

    if (!isUnallocated && effectiveAssignedMembers.length === 0) {
      setError('Please assign at least one team member, or check "Submit to Team (Leave unallocated)".');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      let combinedDueDate: Date;
      if (dueTime) {
        combinedDueDate = new Date(`${dueDate}T${dueTime}:00`);
        if (isNaN(combinedDueDate.getTime())) {
          combinedDueDate = new Date(`${dueDate}T17:00:00`);
        }
      } else {
        combinedDueDate = new Date(dueDate);
      }

      const leadAssigneeId = isUnallocated || effectiveAssignedMembers.length === 0 ? null : effectiveAssignedMembers[0].userId;
      const allCollaboratorIds = isUnallocated
        ? []
        : (effectiveAssignedMembers.length > 1 ? effectiveAssignedMembers.map((m) => m.userId) : []);

      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        dueDate: combinedDueDate.toISOString(),
        estimatedHours: (parseFloat(estimatedMinutes) || 30) / 60,
        assignedToId: leadAssigneeId,
        collaboratorIds: allCollaboratorIds,
        teamId,
        categoryId: categoryId || undefined,
        processId: processId || undefined,
        isRecurring: recurrencePattern !== 'NONE',
        recurrencePattern,
        isConfidential,
        notifyUserId: isNotifyEnabled && notifyUserId ? notifyUserId : null,
        requiredSkillIds: skillsModuleEnabled ? requiredSkillIds : [],
      };

      if (mode === 'edit' && initialTask?.id) {
        const res = await api.patch(`/api/tasks/${initialTask.id}`, payload);
        onSuccess(res);
      } else {
        const res = await api.post('/api/tasks', {
          ...payload,
          status: 'NOT_STARTED',
        });
        onSuccess(res);
      }

      onClose();
    } catch (err: any) {
      setError(err.message || (mode === 'edit' ? 'Failed to update task' : 'Failed to create task'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'Edit Task Details' : 'Create New Task'}
      subtitle={
        mode === 'edit' && initialTask?.id
          ? `TASK-${String(initialTask.id).slice(0, 8)} • Operational Task`
          : 'Define details, allocate teammates, and configure notifications'
      }
      width="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="error">
            {error}
          </Alert>
        )}

        {/* 2-Column Responsive Body */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Left Column: Task Definition & Classification */}
          <div className="space-y-4">
            <div className="pb-1">
              <span className="text-xxs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                1. Task Definition
              </span>
            </div>

            <Input
              label="Task Title *"
              placeholder="e.g. Warehouse Inventory Check"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <Textarea
              label="Description"
              placeholder="Detailed instructions, checklist, or deliverables..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                options={[
                  { label: 'None', value: '' },
                  ...categories.map((c) => ({ label: c.name, value: c.id })),
                ]}
              />

              <Select
                label="Process"
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
                options={[
                  { label: 'None', value: '' },
                  ...processes.map((p) => ({ label: p.name, value: p.id })),
                ]}
              />
            </div>

            <div className={`grid gap-3 ${recurrencePattern === 'WEEKLY' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
              <Select
                label="Recurrence / Repeat Frequency"
                value={recurrencePattern}
                onChange={(e) => {
                  setRecurrencePattern(e.target.value);
                  if (e.target.value !== 'WEEKLY') {
                    setWeeklyDay('');
                  }
                }}
                options={[
                  { label: 'One-off (None)', value: 'NONE' },
                  { label: 'Daily (Mon-Fri)', value: 'DAILY_MF' },
                  { label: 'Daily (Sat-Sun)', value: 'DAILY_SS' },
                  { label: 'Weekly', value: 'WEEKLY' },
                  { label: 'Monthly', value: 'MONTHLY' },
                ]}
              />

              {recurrencePattern === 'WEEKLY' && (
                <Select
                  label="Recur On Day"
                  value={weeklyDay}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWeeklyDay(val);
                    if (val !== '') {
                      const targetDay = parseInt(val, 10);
                      const current = new Date(`${dueDate}T12:00:00`);
                      if (!isNaN(current.getTime())) {
                        const currentDay = current.getDay();
                        const daysDiff = (targetDay - currentDay + 7) % 7;
                        current.setDate(current.getDate() + daysDiff);
                        setDueDate(current.toISOString().split('T')[0]);
                      }
                    }
                  }}
                  options={WEEKDAY_OPTIONS}
                />
              )}
            </div>

            {/* Required Skills & Qualifications */}
            {skillsModuleEnabled && (
              <div className="space-y-1.5 pt-1">
                {availableSkills.length === 0 ? (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-indigo-500" />
                      Required Skills & Qualifications
                    </label>
                    <p className="text-xxs text-slate-400">
                      No company skills configured yet.{' '}
                      <Link href="/admin/skills" className="text-indigo-600 dark:text-indigo-400 underline font-medium">
                        Configure skills
                      </Link>
                    </p>
                  </div>
                ) : (
                  <SkillsMultiSelect
                    label="Required Skills & Qualifications"
                    skills={availableSkills}
                    selectedSkillIds={requiredSkillIds}
                    onChange={setRequiredSkillIds}
                    placeholder="Search and select required qualifications..."
                  />
                )}
              </div>
            )}
          </div>

          {/* Right Column: Ownership, Assignment & Schedule */}
          <div className="space-y-4">
            <div className="pb-1">
              <span className="text-xxs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                2. Ownership & Schedule
              </span>
            </div>

            <div>
              <Select
                label="Team *"
                value={teamId}
                onChange={(e) => handleTeamChange(e.target.value)}
                options={[
                  { label: 'Select Team...', value: '' },
                  ...teams.map((t) => ({ label: t.name, value: t.id })),
                ]}
              />
            </div>

            {/* Assigned Team Members Section */}
            {!isUnallocated && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-900/30">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Assigned Member(s) *</span>
                      {assignedMembers.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-xxs font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                          {assignedMembers.length} {assignedMembers.length === 1 ? 'member' : 'collaborators'}
                        </span>
                      )}
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentUser && !isAssignedToMe && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleAssignToMe}
                        className="text-xs"
                      >
                        <UserCheck className="w-3.5 h-3.5 mr-1 text-indigo-600 dark:text-indigo-400" />
                        Assign to me
                      </Button>
                    )}
                    {!isAddingMember && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleOpenAddMember}
                        className="text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        {assignedMembers.length === 0 ? 'Assign Member' : 'Add Collaborator'}
                      </Button>
                    )}
                  </div>
                </div>

                {/* List of currently assigned members */}
                {assignedMembers.length === 0 ? (
                  <div className="p-3 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      No team members assigned yet. Click &quot;Assign Member&quot; to pick from any team.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {assignedMembers.map((m, idx) => {
                      const mismatch = memberSkillMismatches.find((mm) => mm.userId === m.userId);
                      return (
                        <MemberChip
                          key={m.userId}
                          name={m.userName}
                          teamName={m.teamName}
                          profileImage={m.profileImage}
                          isLead={idx === 0}
                          warning={mismatch ? `⚠️ Missing: ${mismatch.missingSkills.join(', ')}` : undefined}
                          onRemove={() => handleRemoveMember(m.userId)}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Inline 2-Step Selector Box */}
                {isAddingMember && (
                  <TeamMemberPicker
                    teams={allCompanyTeams.length > 0 ? allCompanyTeams : teams}
                    dueDate={dueDate}
                    defaultTeamId={selectedPickerTeamId || teamId}
                    excludeUserIds={assignedMembers.map((m) => m.userId)}
                    requiredSkillIds={skillsModuleEnabled ? requiredSkillIds : []}
                    candidateMembers={
                      (() => {
                        const activeTeamId = selectedPickerTeamId || teamId;
                        const pickerTeams = allCompanyTeams.length > 0 ? allCompanyTeams : teams;
                        const t = pickerTeams.find((team) => team.id === activeTeamId);
                        if (t && (!t.members || t.members.length === 0) && !t.manager && companyUsers.length > 0) {
                          return companyUsers;
                        }
                        return undefined;
                      })()
                    }
                    onTeamChange={(newTeamId) => setSelectedPickerTeamId(newTeamId)}
                    onConfirm={(member) => {
                      setAssignedMembers((prev) => {
                        if (prev.some((m) => m.userId === member.userId)) return prev;
                        return [...prev, member];
                      });
                      setIsAddingMember(false);
                      setPendingPickerMember(null);
                      setIsUnallocated(false);
                    }}
                    onCancel={() => {
                      setIsAddingMember(false);
                      setPendingPickerMember(null);
                    }}
                    onPendingMemberChange={setPendingPickerMember}
                    variant="inline"
                    currentUser={currentUser}
                    onAssignToMe={!isAssignedToMe ? handleAssignToMe : undefined}
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Due Date *"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />

              <Input
                label="Due Time *"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Priority *
                </label>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                  {[
                    { value: 'LOW', label: 'Low', color: 'emerald' },
                    { value: 'MEDIUM', label: 'Med', color: 'blue' },
                    { value: 'HIGH', label: 'High', color: 'amber' },
                    { value: 'URGENT', label: 'Urgent', color: 'red' },
                  ].map((p) => {
                    const isSelected = priority === p.value;
                    const activeColorClasses: Record<string, string> = {
                      emerald: 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700/60 shadow-2xs font-bold',
                      blue: 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 border-blue-300 dark:border-blue-700/60 shadow-2xs font-bold',
                      amber: 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700/60 shadow-2xs font-bold',
                      red: 'bg-white dark:bg-slate-800 text-red-700 dark:text-red-400 border-red-300 dark:border-red-700/60 shadow-2xs font-bold',
                    };
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setPriority(p.value)}
                        className={`py-1.5 px-1.5 rounded-lg text-xs transition-all border text-center ${
                          isSelected
                            ? activeColorClasses[p.color]
                            : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <select
                  aria-label="Priority *"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="sr-only pointer-events-none"
                  tabIndex={-1}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>

              <Input
                label="Est. Duration (Minutes) *"
                type="number"
                step="1"
                min="1"
                placeholder="e.g. 15, 30, 60"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        {/* Section 3: Preferences, Automation & Toggles */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="pb-1">
            <span className="text-xxs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              3. Preferences & Automation
            </span>
          </div>

          <div className="space-y-2.5">
            {/* Unallocated Queue Toggle */}
            <ToggleRow
              id="unallocated-team-task"
              label="Submit to Team (Leave unallocated for Team Manager to assign)"
              description="Places task into the department backlog without assigning a specific team member."
              checked={isUnallocated}
              onChange={(checked) => {
                setIsUnallocated(checked);
                if (checked) {
                  setIsAddingMember(false);
                  setPendingPickerMember(null);
                  setAssignedMembers([]);
                }
              }}
            />

            {/* Confidential Task Toggle */}
            <ToggleRow
              id="isConfidential"
              icon={<Lock className="h-3.5 w-3.5 text-amber-500" />}
              label="Mark as Confidential"
              description={confidentialDescription}
              checked={isConfidential}
              disabled={!canModifyConfidential}
              onChange={(checked) => setIsConfidential(checked)}
            />

            {/* Track Status & Notify User (Team/Person Hierarchy) */}
            <ToggleRow
              id="isNotifyEnabled"
              icon={<Bell className="h-3.5 w-3.5 text-indigo-500" />}
              label="Track Status & Notify User"
              description="Send in-app notifications whenever this task changes status."
              checked={isNotifyEnabled}
              onChange={(checked) => {
                setIsNotifyEnabled(checked);
                if (checked && !notifyUserId && notifyTeamMembers.length > 0) {
                  setNotifyUserId(notifyTeamMembers[0].id);
                }
              }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  id="notifyTeamId"
                  label="Notify Team"
                  value={notifyTeamId || teamId}
                  onChange={(e) => {
                    const newTeamId = e.target.value;
                    setNotifyTeamId(newTeamId);
                    // Reset user or pick first from new team
                    const t = teams.find((team) => team.id === newTeamId);
                    const members: Array<{ id: string; name: string }> = [];
                    if (t?.members) {
                      t.members.forEach((m) => {
                        if (m.user && !members.some((u) => u.id === m.user.id)) members.push(m.user);
                      });
                    }
                    if (t?.manager && !members.some((u) => u.id === t.manager!.id)) {
                      members.push(t.manager);
                    }
                    const sorted = sortMembersAlphabetically(members);
                    setNotifyUserId(sorted[0]?.id || '');
                  }}
                  options={teams.map((t) => ({ label: t.name, value: t.id }))}
                />

                <Select
                  id="notifyUserId"
                  label="Notify on Status Change"
                  value={notifyUserId}
                  onChange={(e) => setNotifyUserId(e.target.value)}
                  options={
                    notifyTeamMembers.length === 0
                      ? [{ label: 'No members in this team', value: '' }]
                      : [
                          { label: 'Select person to notify...', value: '' },
                          ...notifyTeamMembers.map((u) => ({
                            label: u.name,
                            value: u.id,
                          })),
                        ]
                  }
                />
              </div>
            </ToggleRow>
          </div>
        </div>

        {/* Real-Time Leave Conflict Warning(s) */}
        {!isUnallocated && memberLeaveConflicts.length > 0 && (
          <Alert variant="warning" title="Assignee Annual Leave Conflict Notice">
            <div className="space-y-1">
              {memberLeaveConflicts.map((c) => (
                <p key={c.name}>
                  <strong>{c.name}</strong> is scheduled on annual leave from {c.start} to {c.end}
                  {c.reason ? ` (Reason: ${c.reason})` : ''}.
                </p>
              ))}
            </div>
          </Alert>
        )}

        {/* Real-Time Skill Requirement Warning(s) */}
        {!isUnallocated && skillsModuleEnabled && memberSkillMismatches.length > 0 && (
          <Alert variant="warning" title="Skill Requirement Notice">
            <div className="space-y-1">
              {memberSkillMismatches.map((m) => (
                <p key={m.userId}>
                  <strong>{m.name}</strong> does not hold all required skills for this task. (Missing: {m.missingSkills.join(', ')})
                </p>
              ))}
            </div>
          </Alert>
        )}

        {/* Actions Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={isLoading}
            disabled={!teamId || (!isUnallocated && assignedMembers.length === 0 && !(isAddingMember && pendingPickerMember))}
          >
            {mode === 'edit' ? 'Save Changes' : 'Create Task'}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
