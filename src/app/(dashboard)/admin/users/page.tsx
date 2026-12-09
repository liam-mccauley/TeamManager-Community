'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Drawer from '@/components/ui/Drawer';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ShiftEditorModal from '@/components/users/ShiftEditorModal';
import GroupMemberPickerModal from '@/components/users/GroupMemberPickerModal';
import PermissionSourceBadge from '@/components/users/PermissionSourceBadge';
import useIsMobile from '@/lib/useIsMobile';
import { formatDuration } from '@/lib/duration';
import Link from 'next/link';
import {
  ArrowLeft,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Users,
  AlertTriangle,
  Pencil,
  Clock,
  Award,
  Check,
  Lock,
  UserCheck,
  UserMinus,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Filter,
} from 'lucide-react';

export default function AdminUsersPage() {
  const isMobile = useIsMobile();
  const [users, setUsers] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [companySkills, setCompanySkills] = useState<any[]>([]);
  const [skillsEnabled, setSkillsEnabled] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserRole, setCurrentUserRole] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Group Member Picker Modal State
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'ADMINS' | 'CONFIDENTIAL' | 'REALLOCATE'>('ADMINS');
  const [isMutatingGroup, setIsMutatingGroup] = useState<string | null>(null);

  // User Deletion Modal State
  const [userToDelete, setUserToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Active Tab State: 'ALL' | 'ADMINS' | 'CONFIDENTIAL' | 'REALLOCATE'
  const [activeTab, setActiveTab] = useState<'ALL' | 'ADMINS' | 'CONFIDENTIAL' | 'REALLOCATE'>('ALL');

  // Search & Multi-attribute Sorting State
  type SortField = 'name' | 'email' | 'role' | 'shift' | 'status';
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'MANAGER' | 'USER' | 'AUTHORISED' | 'REVOKED'>('ALL');

  // User Edit Modal State
  const [userToEdit, setUserToEdit] = useState<any | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('USER');
  const [editIsAuthorised, setEditIsAuthorised] = useState(true);
  const [editSkillIds, setEditSkillIds] = useState<string[]>([]);
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [editError, setEditError] = useState('');

  // Dedicated Shift Editor Modal State
  const [userForShiftModal, setUserForShiftModal] = useState<any | null>(null);

  // Form state for creating new user
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('USER');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [hoursPerWeek, setHoursPerWeek] = useState('40');
  const [isAuthorised, setIsAuthorised] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const [uData, sData, meData, skillsData, companyData] = await Promise.all([
        api.get('/api/users'),
        api.get('/api/sites'),
        api.get('/api/users/me'),
        api.get('/api/skills').catch(() => []),
        api.get('/api/company').catch(() => null),
      ]);
      setUsers(uData || []);
      setSites(sData || []);
      setCompanySkills(skillsData || []);
      const isEnabled = companyData?.skillsEnabled !== undefined
        ? Boolean(companyData.skillsEnabled)
        : meData?.skillsEnabled !== false;
      setSkillsEnabled(isEnabled);
      if (meData?.id) {
        setCurrentUserId(meData.id);
      }
      if (meData?.role) {
        setCurrentUserRole(meData.role);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Sorted strictly alphabetical by name
  const sortedUsers = useMemo(() => {
    return [...users].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [users]);

  // Cohort computations
  const adminUsers = useMemo(() => {
    return sortedUsers.filter(
      (u) => u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN' || u.role === 'ADMIN'
    );
  }, [sortedUsers]);

  const confidentialUsers = useMemo(() => {
    return sortedUsers.filter(
      (u) =>
        u.canMarkConfidential ||
        u.role === 'MANAGER' ||
        u.role === 'COMPANY_ADMIN' ||
        u.role === 'SUPER_ADMIN' ||
        u.role === 'ADMIN'
    );
  }, [sortedUsers]);

  const reallocateUsers = useMemo(() => {
    return sortedUsers.filter(
      (u) =>
        u.canReallocateTasks ||
        u.role === 'MANAGER' ||
        u.role === 'COMPANY_ADMIN' ||
        u.role === 'SUPER_ADMIN' ||
        u.role === 'ADMIN'
    );
  }, [sortedUsers]);

  const displayedUsers = useMemo(() => {
    if (activeTab === 'ADMINS') return adminUsers;
    if (activeTab === 'CONFIDENTIAL') return confidentialUsers;
    if (activeTab === 'REALLOCATE') return reallocateUsers;
    return sortedUsers;
  }, [activeTab, sortedUsers, adminUsers, confidentialUsers, reallocateUsers]);

  const handleSort = (field: 'name' | 'email' | 'role' | 'shift' | 'status') => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredAndSortedUsers = useMemo(() => {
    let list = [...displayedUsers];

    // Role / Status Quick Filter Chip
    if (roleFilter === 'ADMIN') {
      list = list.filter((u) => u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN' || u.role === 'ADMIN');
    } else if (roleFilter === 'MANAGER') {
      list = list.filter((u) => u.role === 'MANAGER');
    } else if (roleFilter === 'USER') {
      list = list.filter((u) => u.role === 'USER' || u.role === 'STAFF');
    } else if (roleFilter === 'AUTHORISED') {
      list = list.filter((u) => u.isAuthorised);
    } else if (roleFilter === 'REVOKED') {
      list = list.filter((u) => !u.isAuthorised);
    }

    // Live Instant Search across name, email, role, and skills
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((u) => {
        const name = (u.name || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const role = (u.role || '').toLowerCase().replace('_', ' ');
        const skills = (u.skills || []).map((s: any) => s.name?.toLowerCase() || '').join(' ');
        return name.includes(q) || email.includes(q) || role.includes(q) || skills.includes(q);
      });
    }

    // Multi-attribute Hierarchy & Field Sorting
    const roleRank: Record<string, number> = {
      SUPER_ADMIN: 1,
      COMPANY_ADMIN: 2,
      ADMIN: 2,
      MANAGER: 3,
      USER: 4,
      STAFF: 4,
    };

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = (a.name || '').localeCompare(b.name || '');
      } else if (sortField === 'email') {
        cmp = (a.email || '').localeCompare(b.email || '');
      } else if (sortField === 'role') {
        const rankA = roleRank[a.role] ?? 99;
        const rankB = roleRank[b.role] ?? 99;
        cmp = rankA - rankB;
        if (cmp === 0) cmp = (a.name || '').localeCompare(b.name || '');
      } else if (sortField === 'shift') {
        cmp = (Number(a.hoursPerWeek) || 0) - (Number(b.hoursPerWeek) || 0);
        if (cmp === 0) cmp = (a.shiftStart || '').localeCompare(b.shiftStart || '');
      } else if (sortField === 'status') {
        const statA = a.isAuthorised ? 1 : 0;
        const statB = b.isAuthorised ? 1 : 0;
        cmp = statB - statA; // Authorised first in ascending
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [displayedUsers, searchQuery, sortField, sortDirection, roleFilter]);

  // Exclusion list for the Add Member picker modal
  const pickerExcludeUserIds = useMemo(() => {
    if (pickerMode === 'ADMINS') {
      return adminUsers.map((u) => u.id);
    }
    if (pickerMode === 'CONFIDENTIAL') {
      return confidentialUsers.map((u) => u.id);
    }
    if (pickerMode === 'REALLOCATE') {
      return reallocateUsers.map((u) => u.id);
    }
    return [];
  }, [pickerMode, adminUsers, confidentialUsers, reallocateUsers]);

  const handleToggleAuthorised = async (user: any) => {
    try {
      await api.patch(`/api/users/${user.id}`, { isAuthorised: !user.isAuthorised });
      loadUsers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !name.trim()) {
      setError('Email and name are required.');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const siteId = sites[0]?.id;
      await api.post('/api/users', {
        email: email.toLowerCase().trim(),
        name,
        role,
        siteId,
        shiftStart,
        shiftEnd,
        workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
        hoursPerWeek: parseFloat(hoursPerWeek) || 40,
        isAuthorised,
      });

      setIsModalOpen(false);
      setEmail('');
      setName('');
      setRole('USER');
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Failed to create user');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeleting(true);
    setDeleteError('');

    try {
      await api.delete(`/api/users/${userToDelete.id}`);
      setUserToDelete(null);
      await loadUsers();
    } catch (err: any) {
      console.error(err);
      setDeleteError(err.message || 'Failed to delete user');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToEdit) return;

    setIsUpdatingUser(true);
    setEditError('');

    try {
      await api.patch(`/api/users/${userToEdit.id}`, {
        name: editName.trim(),
        ...(userToEdit.id !== currentUserId
          ? { role: editRole, isAuthorised: editIsAuthorised }
          : {}),
        skillIds: editSkillIds,
      });

      setUserToEdit(null);
      await loadUsers();
    } catch (err: any) {
      console.error(err);
      setEditError(err.message || 'Failed to update user');
    } finally {
      setIsUpdatingUser(false);
    }
  };

  // Picker selection action
  const handlePickerSelect = async (selectedUser: any) => {
    if (pickerMode === 'ADMINS') {
      await api.patch(`/api/users/${selectedUser.id}`, { role: 'COMPANY_ADMIN' });
    } else if (pickerMode === 'CONFIDENTIAL') {
      await api.patch(`/api/users/${selectedUser.id}`, { canMarkConfidential: true });
    } else if (pickerMode === 'REALLOCATE') {
      await api.patch(`/api/users/${selectedUser.id}`, { canReallocateTasks: true });
    }
    await loadUsers();
  };

  // Row removal / demotion actions for privilege tabs
  const handleDemoteAdmin = async (targetUser: any) => {
    if (targetUser.id === currentUserId) return;
    if (adminUsers.length <= 1) {
      alert('Cannot demote the last remaining Company Administrator.');
      return;
    }
    setIsMutatingGroup(targetUser.id);
    try {
      await api.patch(`/api/users/${targetUser.id}`, { role: 'USER' });
      await loadUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to demote admin');
    } finally {
      setIsMutatingGroup(null);
    }
  };

  const handleRevokeConfidential = async (targetUser: any) => {
    setIsMutatingGroup(targetUser.id);
    try {
      await api.patch(`/api/users/${targetUser.id}`, { canMarkConfidential: false });
      await loadUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to remove from whitelist');
    } finally {
      setIsMutatingGroup(null);
    }
  };

  const handleRevokeReallocate = async (targetUser: any) => {
    setIsMutatingGroup(targetUser.id);
    try {
      await api.patch(`/api/users/${targetUser.id}`, { canReallocateTasks: false });
      await loadUsers();
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to remove from whitelist');
    } finally {
      setIsMutatingGroup(null);
    }
  };

  return (
    <div className="space-y-6">
      <Link
        href="/admin"
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Admin Overview
      </Link>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            User Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage company directory, authorise access, and delegate privilege groups
          </p>
        </div>

        {/* Dynamic Contextual Action Button based on active tab */}
        {activeTab === 'ALL' && (
          <Button onClick={() => setIsModalOpen(true)}>
            <UserPlus className="h-4 w-4 mr-1.5" />
            Add Whitelisted User
          </Button>
        )}
        {activeTab === 'ADMINS' && (
          <Button
            onClick={() => {
              setPickerMode('ADMINS');
              setIsPickerOpen(true);
            }}
          >
            <ShieldAlert className="h-4 w-4 mr-1.5" />
            Add Admin
          </Button>
        )}
        {activeTab === 'CONFIDENTIAL' && (
          <Button
            onClick={() => {
              setPickerMode('CONFIDENTIAL');
              setIsPickerOpen(true);
            }}
            className="bg-amber-600 hover:bg-amber-500 text-white"
          >
            <Lock className="h-4 w-4 mr-1.5" />
            Add to Whitelist
          </Button>
        )}
        {activeTab === 'REALLOCATE' && (
          <Button
            onClick={() => {
              setPickerMode('REALLOCATE');
              setIsPickerOpen(true);
            }}
            className="bg-purple-600 hover:bg-purple-500 text-white"
          >
            <UserCheck className="h-4 w-4 mr-1.5" />
            Add to Whitelist
          </Button>
        )}
      </div>

      {/* Privilege & Directory Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('ALL')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'ALL'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>All Users</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              activeTab === 'ALL'
                ? 'bg-indigo-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {sortedUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ADMINS')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'ADMINS'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Company Admins</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              activeTab === 'ADMINS'
                ? 'bg-red-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {adminUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('CONFIDENTIAL')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'CONFIDENTIAL'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Lock className="h-3.5 w-3.5" />
          <span>Confidential Tasks</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              activeTab === 'CONFIDENTIAL'
                ? 'bg-amber-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {confidentialUsers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('REALLOCATE')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all ${
            activeTab === 'REALLOCATE'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          <span>Task Reallocation</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              activeTab === 'REALLOCATE'
                ? 'bg-purple-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {reallocateUsers.length}
          </span>
        </button>
      </div>

      {/* Contextual Banner for Privileged Tabs */}
      {activeTab === 'ADMINS' && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 text-xs">
          <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <div>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Company Administrators
            </span>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Admins hold organisation-wide administrative access including company configuration, user management, and full task oversight. Click &quot;Add Admin&quot; to promote existing staff.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'CONFIDENTIAL' && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 text-xs">
          <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Confidential Task Whitelist
            </span>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Members on this whitelist can mark tasks as confidential and view sensitive client tasks across all teams. Team Managers and Company Admins inherit this capability automatically.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'REALLOCATE' && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 text-xs">
          <UserCheck className="h-5 w-5 text-purple-600 dark:text-purple-400 shrink-0" />
          <div>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Task Reallocation Whitelist
            </span>
            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
              Members on this whitelist are authorised to reassign tasks across team members. Team Managers and Company Admins inherit this capability automatically.
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs overflow-hidden shadow-xs dark:shadow-lg">
          {/* Search, Filter & Count Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search users by name, email, or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Quick Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
              <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 mr-1">
                <Filter className="h-3 w-3" /> Filter:
              </span>
              {[
                { label: 'All', value: 'ALL' },
                { label: 'Admins', value: 'ADMIN' },
                { label: 'Managers', value: 'MANAGER' },
                { label: 'Users', value: 'USER' },
                { label: 'Authorised', value: 'AUTHORISED' },
                { label: 'Revoked', value: 'REVOKED' },
              ].map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setRoleFilter(chip.value as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    roleFilter === chip.value
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-2xs'
                      : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60 border border-slate-200 dark:border-slate-700/60'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {displayedUsers.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No users found in this section.
            </div>
          ) : filteredAndSortedUsers.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No users match your search &quot;{searchQuery}&quot;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('ALL');
                }}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Reset search and filters
              </button>
            </div>
          ) : isMobile ? (
            /* Mobile Card List View (< 640px) */
            <div data-testid="mobile-admin-user-cards" className="divide-y divide-slate-100 dark:divide-slate-800/60 p-3 space-y-3">
              {filteredAndSortedUsers.map((u) => {
                const isInherited =
                  u.role === 'MANAGER' || u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN';

                return (
                  <div
                    key={u.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Avatar name={u.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {u.name}
                          </h4>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                            {u.email}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          u.role === 'ADMIN' || u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN'
                            ? 'danger'
                            : u.role === 'MANAGER'
                            ? 'warning'
                            : 'primary'
                        }
                      >
                        {u.role.replace('_', ' ')}
                      </Badge>
                    </div>

                    {/* Privilege source badge on privileged tabs */}
                    {(activeTab === 'CONFIDENTIAL' || activeTab === 'REALLOCATE') && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
                        <span className="text-xxs font-medium text-slate-500 dark:text-slate-400">
                          Access Source:
                        </span>
                        <PermissionSourceBadge user={u} />
                      </div>
                    )}

                    {skillsEnabled && u.skills && u.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                        {u.skills.map((s: any) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                          >
                            <Award className="h-2.5 w-2.5" />
                            {s.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                      <div>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {u.shiftStart} - {u.shiftEnd}
                        </span>
                        <span className="ml-1 text-xxs">({formatDuration(u.hoursPerWeek)}/wk)</span>
                      </div>
                      <div>
                        {u.isAuthorised ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" /> Authorised
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                            <ShieldAlert className="h-3.5 w-3.5" /> Revoked
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex-wrap">
                      {activeTab === 'ALL' && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setUserToEdit(u);
                              setEditName(u.name);
                              setEditRole(u.role);
                              setEditIsAuthorised(u.isAuthorised);
                              setEditSkillIds((u.skills || []).map((s: any) => s.id));
                              setEditError('');
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1" />
                            Edit
                          </Button>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setUserForShiftModal(u)}
                            title="Edit shift hours & lunch breaks"
                          >
                            <Clock className="h-3.5 w-3.5 mr-1" />
                            Shift
                          </Button>

                          <Button
                            variant={u.isAuthorised ? 'secondary' : 'primary'}
                            size="sm"
                            onClick={() => handleToggleAuthorised(u)}
                          >
                            {u.isAuthorised ? 'Revoke' : 'Authorise'}
                          </Button>

                          {(u.id !== currentUserId || currentUserRole === 'SUPER_ADMIN') && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setUserToDelete(u);
                                setDeleteError('');
                              }}
                              className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 p-2"
                              title={u.id === currentUserId ? 'Remove yourself from this company' : 'Remove user completely'}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </>
                      )}

                      {activeTab === 'ADMINS' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={
                            u.id === currentUserId ||
                            adminUsers.length <= 1 ||
                            isMutatingGroup === u.id
                          }
                          isLoading={isMutatingGroup === u.id}
                          onClick={() => handleDemoteAdmin(u)}
                          title={
                            u.id === currentUserId
                              ? 'You cannot demote yourself'
                              : adminUsers.length <= 1
                              ? 'Cannot remove last admin'
                              : 'Demote admin to regular staff'
                          }
                          className="text-red-600 hover:text-red-700 dark:text-red-400"
                        >
                          <UserMinus className="h-3.5 w-3.5 mr-1" />
                          Demote to Staff
                        </Button>
                      )}

                      {activeTab === 'CONFIDENTIAL' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isInherited || isMutatingGroup === u.id}
                          isLoading={isMutatingGroup === u.id}
                          onClick={() => handleRevokeConfidential(u)}
                          title={
                            isInherited
                              ? `Inherited via ${u.role.replace('_', ' ')} role`
                              : 'Remove from confidential whitelist'
                          }
                          className={!isInherited ? 'text-amber-600 hover:text-amber-700' : ''}
                        >
                          <UserMinus className="h-3.5 w-3.5 mr-1" />
                          {isInherited ? 'Inherited Access' : 'Remove from Whitelist'}
                        </Button>
                      )}

                      {activeTab === 'REALLOCATE' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isInherited || isMutatingGroup === u.id}
                          isLoading={isMutatingGroup === u.id}
                          onClick={() => handleRevokeReallocate(u)}
                          title={
                            isInherited
                              ? `Inherited via ${u.role.replace('_', ' ')} role`
                              : 'Remove from reallocation whitelist'
                          }
                          className={!isInherited ? 'text-purple-600 hover:text-purple-700' : ''}
                        >
                          <UserMinus className="h-3.5 w-3.5 mr-1" />
                          {isInherited ? 'Inherited Access' : 'Remove from Whitelist'}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Desktop Table View (>= 640px) */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300 min-w-[700px]">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th
                      onClick={() => handleSort('name')}
                      className="px-6 py-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>User</span>
                        {sortField === 'name' ? (
                          sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('email')}
                      className="px-6 py-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Email</span>
                        {sortField === 'email' ? (
                          sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('role')}
                      className="px-6 py-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Role</span>
                        {sortField === 'role' ? (
                          sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    {(activeTab === 'CONFIDENTIAL' || activeTab === 'REALLOCATE') && (
                      <th className="px-6 py-4">Access Source</th>
                    )}
                    <th
                      onClick={() => handleSort('shift')}
                      className="px-6 py-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Shift</span>
                        {sortField === 'shift' ? (
                          sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('status')}
                      className="px-6 py-4 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Status</span>
                        {sortField === 'status' ? (
                          sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredAndSortedUsers.map((u) => {
                    const isInherited =
                      u.role === 'MANAGER' || u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN';

                    return (
                      <tr
                        key={u.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-6 py-4 font-semibold text-slate-900 dark:text-slate-100 flex items-start gap-3">
                          <Avatar name={u.name} size="sm" className="mt-0.5" />
                          <div className="min-w-0">
                            <span>{u.name}</span>
                            {skillsEnabled && u.skills && u.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1 font-normal">
                                {u.skills.map((s: any) => (
                                  <span
                                    key={s.id}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60"
                                  >
                                    <Award className="h-2.5 w-2.5" />
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                          {u.email}
                        </td>
                        <td className="px-6 py-4">
                          <Badge
                            variant={
                              u.role === 'ADMIN' || u.role === 'COMPANY_ADMIN' || u.role === 'SUPER_ADMIN'
                                ? 'danger'
                                : u.role === 'MANAGER'
                                ? 'warning'
                                : 'primary'
                            }
                          >
                            {u.role.replace('_', ' ')}
                          </Badge>
                        </td>

                        {(activeTab === 'CONFIDENTIAL' || activeTab === 'REALLOCATE') && (
                          <td className="px-6 py-4">
                            <PermissionSourceBadge user={u} />
                          </td>
                        )}

                        <td className="px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
                          {u.shiftStart} - {u.shiftEnd} ({formatDuration(u.hoursPerWeek)}/wk)
                        </td>
                        <td className="px-6 py-4">
                          {u.isAuthorised ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="h-4 w-4" /> Authorised
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 dark:text-red-400">
                              <ShieldAlert className="h-4 w-4" /> Revoked
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {activeTab === 'ALL' && (
                              <>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setUserToEdit(u);
                                    setEditName(u.name);
                                    setEditRole(u.role);
                                    setEditIsAuthorised(u.isAuthorised);
                                    setEditSkillIds((u.skills || []).map((s: any) => s.id));
                                    setEditError('');
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5 mr-1" />
                                  Edit
                                </Button>

                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setUserForShiftModal(u)}
                                  title="Edit shift hours & lunch breaks"
                                >
                                  <Clock className="h-3.5 w-3.5 mr-1" />
                                  Shift
                                </Button>

                                <Button
                                  variant={u.isAuthorised ? 'secondary' : 'primary'}
                                  size="sm"
                                  onClick={() => handleToggleAuthorised(u)}
                                >
                                  {u.isAuthorised ? 'Revoke' : 'Authorise'}
                                </Button>

                                {(u.id !== currentUserId || currentUserRole === 'SUPER_ADMIN') && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setUserToDelete(u);
                                      setDeleteError('');
                                    }}
                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 p-2"
                                    title={u.id === currentUserId ? 'Remove yourself from this company' : 'Remove user completely'}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </>
                            )}

                            {activeTab === 'ADMINS' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={
                                  u.id === currentUserId ||
                                  adminUsers.length <= 1 ||
                                  isMutatingGroup === u.id
                                }
                                isLoading={isMutatingGroup === u.id}
                                onClick={() => handleDemoteAdmin(u)}
                                title={
                                  u.id === currentUserId
                                    ? 'You cannot demote yourself'
                                    : adminUsers.length <= 1
                                    ? 'Cannot remove last admin'
                                    : 'Demote admin to regular staff'
                                }
                                className="text-red-600 hover:text-red-700 dark:text-red-400"
                              >
                                <UserMinus className="h-3.5 w-3.5 mr-1" />
                                Demote to Staff
                              </Button>
                            )}

                            {activeTab === 'CONFIDENTIAL' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={isInherited || isMutatingGroup === u.id}
                                isLoading={isMutatingGroup === u.id}
                                onClick={() => handleRevokeConfidential(u)}
                                title={
                                  isInherited
                                    ? `Inherited via ${u.role.replace('_', ' ')} role`
                                    : 'Remove from confidential whitelist'
                                }
                                className={!isInherited ? 'text-amber-600 hover:text-amber-700' : ''}
                              >
                                <UserMinus className="h-3.5 w-3.5 mr-1" />
                                {isInherited ? 'Inherited' : 'Remove'}
                              </Button>
                            )}

                            {activeTab === 'REALLOCATE' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={isInherited || isMutatingGroup === u.id}
                                isLoading={isMutatingGroup === u.id}
                                onClick={() => handleRevokeReallocate(u)}
                                title={
                                  isInherited
                                    ? `Inherited via ${u.role.replace('_', ' ')} role`
                                    : 'Remove from reallocation whitelist'
                                }
                                className={!isInherited ? 'text-purple-600 hover:text-purple-700' : ''}
                              >
                                <UserMinus className="h-3.5 w-3.5 mr-1" />
                                {isInherited ? 'Inherited' : 'Remove'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* User Creation Slide-Over Drawer */}
      <Drawer
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Whitelist New User"
        subtitle="Provision a company employee with role permissions and shift hours"
        width="lg"
      >
        <form onSubmit={handleCreateUser} className="space-y-5 pb-4">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Section 1: Credentials */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Account Identity
            </h4>
            <Input
              label="Google Account Email *"
              type="email"
              placeholder="user@organisation.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Full Name *"
              placeholder="e.g., John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {/* Section 2: Role Selection */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Company Role & Authority
            </h4>
            <Select
              label="Role *"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={[
                { label: 'User (Standard Member)', value: 'USER' },
                { label: 'Manager (Company Operations)', value: 'MANAGER' },
                { label: 'Company Admin (Full Access)', value: 'COMPANY_ADMIN' },
                ...(currentUserRole === 'SUPER_ADMIN'
                  ? [{ label: 'Super Admin', value: 'SUPER_ADMIN' }]
                  : []),
              ]}
            />
            <p className="text-xxs text-slate-500 dark:text-slate-400">
              Promoting members to Team Leader can be done directly from team rosters without granting company-wide management access.
            </p>
          </div>

          {/* Section 3: Shift Schedule */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Working Schedule & Shift Hours
            </h4>
            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Shift Start"
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
              />
              <Input
                label="Shift End"
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
              />
              <Input
                label="Hours / Week"
                type="number"
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              Whitelist User
            </Button>
          </div>
        </form>
      </Drawer>

      {/* User Deletion Confirmation Modal */}
      <Modal
        isOpen={!!userToDelete}
        onClose={() => setUserToDelete(null)}
        title={userToDelete?.id === currentUserId ? 'Remove Yourself From Company' : 'Remove User Completely'}
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
              {deleteError}
            </div>
          )}

          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-1">
                {userToDelete?.id === currentUserId ? 'Remove from Active Company' : 'Warning: Permanent Action'}
              </p>
              <p>
                {userToDelete?.id === currentUserId ? (
                  <>
                    Are you sure you want to remove yourself from this company? Your Super Admin account will remain intact, but your login and membership will be completely removed from this company.
                  </>
                ) : (
                  <>
                    Are you sure you want to permanently remove <strong>{userToDelete?.name}</strong> (
                    {userToDelete?.email})? This will remove their company membership, unassign their
                    tasks, and clear their role assignments.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setUserToDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeleting}
              onClick={handleConfirmDeleteUser}
            >
              {userToDelete?.id === currentUserId ? 'Remove from Company' : 'Permanently Remove User'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* User Edit Slide-Over Drawer */}
      <Drawer
        isOpen={!!userToEdit}
        onClose={() => setUserToEdit(null)}
        title={`Edit User: ${userToEdit?.name || ''}`}
        subtitle="Update user profile, company role, and skill competencies"
        width="lg"
      >
        <form onSubmit={handleUpdateUser} className="space-y-6 pb-6">
          {editError && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
              {editError}
            </div>
          )}

          {/* Section 1: Account Identity */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Account Credentials
            </h4>
            <Input label="Email" type="email" value={userToEdit?.email || ''} disabled />
            <Input
              label="Full Name *"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>

          {/* Section 2: Role */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Company Role & Authority
            </h4>
            <Select
              label="Role *"
              value={editRole}
              disabled={userToEdit?.id === currentUserId}
              onChange={(e) => setEditRole(e.target.value)}
              options={[
                { label: 'User (Standard Member)', value: 'USER' },
                { label: 'Manager (Company Operations)', value: 'MANAGER' },
                { label: 'Company Admin (Full Access)', value: 'COMPANY_ADMIN' },
                ...(currentUserRole === 'SUPER_ADMIN'
                  ? [{ label: 'Super Admin', value: 'SUPER_ADMIN' }]
                  : []),
              ]}
            />
            {userToEdit?.id === currentUserId && (
              <p className="text-xxs text-amber-600 dark:text-amber-400">You cannot modify your own role.</p>
            )}
          </div>

          {/* Section 3: Skills */}
          {skillsEnabled && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-indigo-500" />
                  Assigned Skills & Qualifications
                </span>
                <span className="text-xxs text-slate-400 font-normal">
                  {editSkillIds.length} assigned
                </span>
              </label>
              {companySkills.length === 0 ? (
                <p className="text-xxs text-slate-400">
                  No company skills configured yet.{' '}
                  <Link
                    href="/admin/skills"
                    className="text-indigo-600 dark:text-indigo-400 underline font-medium"
                  >
                    Add skills in Skills Directory
                  </Link>
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  {companySkills.map((skill) => {
                    const isSelected = editSkillIds.includes(skill.id);
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => {
                          setEditSkillIds((prev) =>
                            isSelected
                              ? prev.filter((id) => id !== skill.id)
                              : [...prev, skill.id]
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                        {skill.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {userToEdit && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-indigo-500" />
                    Shift Schedule & Lunch Break
                  </p>
                  <p className="text-xxs text-slate-500 dark:text-slate-400 mt-0.5">
                    {userToEdit.shiftStart || '09:00'} - {userToEdit.shiftEnd || '17:00'} •{' '}
                    {formatDuration(userToEdit.hoursPerWeek || 40)}/wk • {userToEdit.lunchMinutes ?? 60}m lunch
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    setUserForShiftModal(userToEdit);
                    setUserToEdit(null);
                  }}
                >
                  Configure Shift
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setUserToEdit(null)}
              disabled={isUpdatingUser}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdatingUser}>
              Save Changes
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Reusable Shift Schedule Modal */}
      <ShiftEditorModal
        isOpen={!!userForShiftModal}
        onClose={() => setUserForShiftModal(null)}
        user={userForShiftModal}
        onSuccess={async () => {
          await loadUsers();
        }}
      />

      {/* Searchable Group Member Picker Modal */}
      <GroupMemberPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title={
          pickerMode === 'ADMINS'
            ? 'Add Company Administrator'
            : pickerMode === 'CONFIDENTIAL'
            ? 'Add to Confidential Tasks Whitelist'
            : 'Add to Task Reallocation Whitelist'
        }
        description={
          pickerMode === 'ADMINS'
            ? 'Select an existing user to promote to Company Administrator. Admins have access to organisation-wide settings and user management.'
            : pickerMode === 'CONFIDENTIAL'
            ? 'Select an active staff member to grant access to mark and view confidential tasks across teams.'
            : 'Select an active staff member to grant permission to reassign and transfer tasks across colleagues.'
        }
        users={users}
        excludeUserIds={pickerExcludeUserIds}
        onSelectUser={handlePickerSelect}
        actionLabel={
          pickerMode === 'ADMINS'
            ? 'Add Admin'
            : 'Add to Whitelist'
        }
      />
    </div>
  );
}
