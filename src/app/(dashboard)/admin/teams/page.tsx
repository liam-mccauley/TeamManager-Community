'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Drawer from '@/components/ui/Drawer';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Users,
  Trash2,
  UserPlus,
  Crown,
  Shield,
  Edit2,
  AlertTriangle,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { TEAM_ICONS } from '@/lib/avatar-and-icon-library';
import TeamIcon from '@/components/ui/TeamIcon';
import IconPicker from '@/components/ui/IconPicker';

export default function AdminTeamsPage() {
  const [teams, setTeams] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<any>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isRosterDrawerOpen, setIsRosterDrawerOpen] = useState(false);

  // Directory Search & Sort State
  const [teamSearch, setTeamSearch] = useState('');
  const [teamSortField, setTeamSortField] = useState<'name' | 'leaders' | 'members' | null>(null);
  const [teamSortDir, setTeamSortDir] = useState<'asc' | 'desc'>('asc');

  // Edit Team Drawer State
  const [isEditTeamModalOpen, setIsEditTeamModalOpen] = useState(false);
  const [editTeamName, setEditTeamName] = useState('');
  const [editTeamManagerId, setEditTeamManagerId] = useState('');
  const [editTeamIcon, setEditTeamIcon] = useState('users');

  // Delete Team Modal State
  const [teamToDelete, setTeamToDelete] = useState<any | null>(null);
  const [isDeletingTeam, setIsDeletingTeam] = useState(false);

  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamIcon, setNewTeamIcon] = useState('users');
  const [managerId, setManagerId] = useState('');
  const [addUserId, setAddUserId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [currentUserRole, setCurrentUserRole] = useState('');

  const handleToggleTeamSort = (field: 'name' | 'leaders' | 'members') => {
    if (teamSortField === field) {
      setTeamSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTeamSortField(field);
      setTeamSortDir('asc');
    }
  };

  const getTeamLeadersLabel = (t: any) => {
    if (t.leaders && t.leaders.length > 0) {
      return t.leaders.map((l: any) => l.name).join(', ');
    }
    if (t.manager?.name) {
      return t.manager.name;
    }
    return '';
  };

  const getTeamMemberCount = (t: any) => {
    if (typeof t._count?.members === 'number') return t._count.members;
    if (Array.isArray(t.members)) return t.members.length;
    return 0;
  };

  const filteredTeams = useMemo(() => {
    let list = [...teams];
    if (teamSearch.trim()) {
      const q = teamSearch.toLowerCase();
      list = list.filter((t) => {
        const leaders = getTeamLeadersLabel(t).toLowerCase();
        return (t.name || '').toLowerCase().includes(q) || leaders.includes(q);
      });
    }
    if (teamSortField) {
      list.sort((a, b) => {
        if (teamSortField === 'members') {
          const countA = getTeamMemberCount(a);
          const countB = getTeamMemberCount(b);
          return teamSortDir === 'asc' ? countA - countB : countB - countA;
        }
        const valA =
          teamSortField === 'leaders'
            ? getTeamLeadersLabel(a).toLowerCase()
            : String(a.name || '').toLowerCase();
        const valB =
          teamSortField === 'leaders'
            ? getTeamLeadersLabel(b).toLowerCase()
            : String(b.name || '').toLowerCase();
        if (valA < valB) return teamSortDir === 'asc' ? -1 : 1;
        if (valA > valB) return teamSortDir === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return list;
  }, [teams, teamSearch, teamSortField, teamSortDir]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [tList, uList, meData] = await Promise.all([
        api.get('/api/teams'),
        api.get('/api/users'),
        api.get('/api/users/me'),
      ]);
      setTeams(tList || []);
      setUsers(uList || []);
      if (meData?.role) {
        setCurrentUserRole(meData.role);
      }

      if (selectedTeam) {
        const updatedSelected = (tList || []).find((t: any) => t.id === selectedTeam.id);
        if (updatedSelected) {
          setSelectedTeam(updatedSelected);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadMembers = async (teamId: string) => {
    try {
      const members = await api.get(`/api/teams/${teamId}/members`);
      setTeamMembers(members || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSelectTeam = (t: any) => {
    setSelectedTeam(t);
    setActionError('');
    setIsRosterDrawerOpen(true);
    loadMembers(t.id);
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    setIsSaving(true);
    setActionError('');
    try {
      const site = await api.get('/api/sites');
      const siteId = site[0]?.id;
      const created = await api.post('/api/teams', {
        name: newTeamName,
        icon: newTeamIcon || 'users',
        siteId,
        managerId,
      });
      setNewTeamName('');
      setNewTeamIcon('users');
      setManagerId('');
      setIsTeamModalOpen(false);
      await loadData();
      if (created) {
        setSelectedTeam(created);
        loadMembers(created.id);
      }
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to create team');
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenEditTeam = (team: any) => {
    setSelectedTeam(team);
    setEditTeamName(team.name);
    setEditTeamManagerId(team.managerId || '');
    setEditTeamIcon(team.icon || 'users');
    setIsEditTeamModalOpen(true);
    setActionError('');
  };

  const handleSaveEditTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam || !editTeamName.trim()) return;

    setIsSaving(true);
    setActionError('');
    try {
      const updated = await api.patch(`/api/teams/${selectedTeam.id}`, {
        name: editTeamName.trim(),
        icon: editTeamIcon || 'users',
        managerId: editTeamManagerId || null,
      });
      setSelectedTeam(updated);
      setIsEditTeamModalOpen(false);
      await Promise.all([loadData(), loadMembers(selectedTeam.id)]);
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to update team');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteTeam = async () => {
    if (!teamToDelete) return;
    setIsDeletingTeam(true);
    setActionError('');

    try {
      await api.delete(`/api/teams/${teamToDelete.id}`);
      if (selectedTeam?.id === teamToDelete.id) {
        setSelectedTeam(null);
        setTeamMembers([]);
        setIsRosterDrawerOpen(false);
      }
      setTeamToDelete(null);
      await loadData();
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to delete team');
    } finally {
      setIsDeletingTeam(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUserId || !selectedTeam) return;
    setIsSaving(true);
    setActionError('');
    try {
      await api.post(`/api/teams/${selectedTeam.id}/members`, { userId: addUserId });
      setAddUserId('');
      await Promise.all([loadMembers(selectedTeam.id), loadData()]);
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to add member');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!selectedTeam) return;
    setActionError('');
    try {
      await api.delete(`/api/teams/${selectedTeam.id}/members/${userId}`);
      if (selectedTeam.managerId === userId) {
        const updated = await api.patch(`/api/teams/${selectedTeam.id}`, { managerId: null });
        setSelectedTeam(updated);
        await loadData();
      }
      await loadMembers(selectedTeam.id);
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to remove member');
    }
  };

  const handleToggleLeader = async (userId: string, currentIsLeader: boolean) => {
    if (!selectedTeam) return;
    setIsSaving(true);
    setActionError('');
    try {
      await api.patch(`/api/teams/${selectedTeam.id}/members/${userId}`, { isLeader: !currentIsLeader });
      await Promise.all([loadData(), loadMembers(selectedTeam.id)]);
    } catch (err: any) {
      console.error(err);
      setActionError(err.message || 'Failed to update team leader');
    } finally {
      setIsSaving(false);
    }
  };

  // Filter out users who are already in the selected team
  const availableUsersToAdd = users.filter((u) => {
    const isAlreadyMember = teamMembers.some((m) => m.userId === u.id);
    return !isAlreadyMember;
  });

  const isAdmin =
    currentUserRole === 'SUPER_ADMIN' ||
    currentUserRole === 'COMPANY_ADMIN' ||
    currentUserRole === 'MANAGER' ||
    currentUserRole === 'ADMIN';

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
            <Shield className="h-6 w-6 text-purple-600 dark:text-purple-400" />
            Team Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create, rename, and manage operations teams and rosters
          </p>
        </div>

        {isAdmin && (
          <Button onClick={() => setIsTeamModalOpen(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            Create Team
          </Button>
        )}
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 p-4 text-xs font-semibold text-red-600 dark:text-red-400">
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Search teams by name or leader..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Showing {filteredTeams.length} of {teams.length} teams
            </span>
          </div>

          {/* Full-Page Teams Directory Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs overflow-hidden shadow-xs">
            {filteredTeams.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {teams.length === 0
                  ? 'No teams created yet. Click "Create Team" to begin.'
                  : 'No teams match your search query.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300 min-w-[700px]">
                  <caption className="sr-only">Teams directory</caption>
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <tr>
                      <th scope="col" className="px-6 py-4">
                        <button
                          type="button"
                          data-testid="sort-teams-name"
                          onClick={() => handleToggleTeamSort('name')}
                          className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <span>Team Name</span>
                          {teamSortField === 'name' ? (
                            teamSortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      </th>
                      <th scope="col" className="px-6 py-4">
                        <button
                          type="button"
                          data-testid="sort-teams-leaders"
                          onClick={() => handleToggleTeamSort('leaders')}
                          className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <span>Manager / Leaders</span>
                          {teamSortField === 'leaders' ? (
                            teamSortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      </th>
                      <th scope="col" className="px-6 py-4">
                        <button
                          type="button"
                          data-testid="sort-teams-members"
                          onClick={() => handleToggleTeamSort('members')}
                          className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <span>Members</span>
                          {teamSortField === 'members' ? (
                            teamSortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      </th>
                      <th scope="col" className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filteredTeams.map((t) => {
                      const leadersText = getTeamLeadersLabel(t);
                      const memberCount = getTeamMemberCount(t);

                      return (
                        <tr
                          key={t.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <button
                              type="button"
                              onClick={() => handleSelectTeam(t)}
                              className="flex items-center gap-3 text-left cursor-pointer group"
                            >
                              <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-purple-600 dark:text-purple-300 shrink-0">
                                <TeamIcon icon={t.icon} size="md" />
                              </div>
                              <span className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {t.name}
                              </span>
                            </button>
                          </td>
                          <td className="px-6 py-4">
                            {leadersText ? (
                              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                                <Crown className="h-3.5 w-3.5 shrink-0" />
                                {leadersText}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Unassigned</span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <Badge variant="default">
                              <Users className="h-3 w-3 mr-1 inline" />
                              {memberCount} {memberCount === 1 ? 'member' : 'members'}
                            </Badge>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSelectTeam(t)}
                                className="text-xs"
                              >
                                <Users className="h-3.5 w-3.5 mr-1" /> Manage Roster
                              </Button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditTeam(t)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    title="Rename / Edit Team"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTeamToDelete(t)}
                                    className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                    title="Delete Team"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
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
        </div>
      )}

      {/* Team Roster Slide-Over Drawer (with inline Add Member bar) */}
      <Drawer
        isOpen={isRosterDrawerOpen && Boolean(selectedTeam)}
        onClose={() => setIsRosterDrawerOpen(false)}
        title={selectedTeam ? `Team Roster: ${selectedTeam.name}` : 'Team Roster'}
        size="xl"
      >
        {selectedTeam && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedTeam.leaders && selectedTeam.leaders.length > 0
                    ? `Led by ${selectedTeam.leaders.map((l: any) => l.name).join(', ')}`
                    : selectedTeam.manager
                    ? `Led by ${selectedTeam.manager.name}`
                    : 'No team leaders assigned'}
                </p>
              </div>
              {isAdmin && (
                <Button size="sm" variant="secondary" onClick={() => handleOpenEditTeam(selectedTeam)}>
                  <Edit2 className="h-3.5 w-3.5 mr-1" /> Rename Team
                </Button>
              )}
            </div>

            {/* Inline Add Member Bar (replaces stacked Add Member Modal) */}
            <form
              onSubmit={handleAddMember}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3"
            >
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Add Member to {selectedTeam.name}
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <select
                  data-testid="inline-add-member-select"
                  value={addUserId}
                  onChange={(e) => setAddUserId(e.target.value)}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <option value="">Choose user to add...</option>
                  {availableUsersToAdd.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email}) - {u.role}
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  size="sm"
                  data-testid="inline-add-member-submit"
                  isLoading={isSaving}
                  disabled={!addUserId || availableUsersToAdd.length === 0}
                  className="shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5 mr-1" /> Add Member
                </Button>
              </div>
            </form>

            {/* Roster Member List */}
            <div className="space-y-3">
              {teamMembers.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-8 text-center">
                  No members in this team yet. Use the selector above to add someone.
                </p>
              ) : (
                teamMembers.map((m) => {
                  const isLeader = Boolean(m.isLeader || selectedTeam.managerId === m.userId);
                  return (
                    <div
                      key={m.userId}
                      className={`flex items-center justify-between rounded-xl border p-3.5 transition-all ${
                        isLeader
                          ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/10'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={m.user?.name || 'User'} size="sm" />
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {m.user?.name}
                            </p>
                            {isLeader && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                                <Crown className="h-2.5 w-2.5" /> Team Leader
                              </span>
                            )}
                          </div>
                          <p className="text-xxs text-slate-500">{m.user?.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isAdmin && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleToggleLeader(m.userId, isLeader)}
                            className={`text-xs ${
                              isLeader
                                ? 'text-slate-600 dark:text-slate-400'
                                : 'text-amber-500 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300'
                            }`}
                          >
                            <Crown className="h-3.5 w-3.5 mr-1" />
                            {isLeader ? 'Step Down as Leader' : 'Make Team Leader'}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMember(m.userId)}
                          className="text-red-400 hover:bg-red-950/30"
                          title="Remove from team"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Create Team Drawer */}
      <Drawer
        isOpen={isTeamModalOpen}
        onClose={() => setIsTeamModalOpen(false)}
        title="Create Operations Team"
        size="lg"
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <Input
            label="Team Name *"
            placeholder="e.g., Shipping & Dispatch"
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
          />

          <IconPicker
            label="Team Icon"
            value={newTeamIcon}
            onChange={setNewTeamIcon}
            options={TEAM_ICONS}
            modalTitle="Choose Team Icon"
            colorScheme="indigo"
          />

          <div className="space-y-2 pt-1">
            <Select
              label="Team Manager (Optional)"
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              options={[
                { label: 'None', value: '' },
                ...users.map((u) => ({ label: `${u.name} (${u.email})`, value: u.id })),
              ]}
            />
            <p className="text-xxs text-slate-500 mt-1">
              The assigned user will automatically become a Manager and be added to the team roster.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsTeamModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              Create Team
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Edit / Rename Team Drawer */}
      <Drawer
        isOpen={isEditTeamModalOpen}
        onClose={() => setIsEditTeamModalOpen(false)}
        title={`Edit Team: ${selectedTeam?.name}`}
        size="lg"
      >
        <form onSubmit={handleSaveEditTeam} className="space-y-4">
          <Input
            label="Team Name *"
            placeholder="e.g., Shipping & Dispatch"
            value={editTeamName}
            onChange={(e) => setEditTeamName(e.target.value)}
            required
          />

          <IconPicker
            label="Team Icon"
            value={editTeamIcon}
            onChange={setEditTeamIcon}
            options={TEAM_ICONS}
            modalTitle="Choose Team Icon"
            colorScheme="indigo"
          />

          <div className="space-y-2 pt-1">
            <Select
              label="Team Manager (Optional)"
              value={editTeamManagerId}
              onChange={(e) => setEditTeamManagerId(e.target.value)}
              options={[
                { label: 'None', value: '' },
                ...users.map((u) => ({ label: `${u.name} (${u.email})`, value: u.id })),
              ]}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsEditTeamModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete Team Confirmation Modal */}
      <Modal
        isOpen={!!teamToDelete}
        onClose={() => setTeamToDelete(null)}
        title="Delete Team"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-1">Warning: Delete Team</p>
              <p>
                Are you sure you want to delete <strong>{teamToDelete?.name}</strong>?
                This will remove the team roster and any tasks assigned directly to this team.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTeamToDelete(null)}
              disabled={isDeletingTeam}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeletingTeam}
              onClick={handleConfirmDeleteTeam}
            >
              Delete Team
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
