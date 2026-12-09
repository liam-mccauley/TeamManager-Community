import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Avatar from '../ui/Avatar';
import LoadingSpinner from '../ui/LoadingSpinner';
import { api } from '@/lib/api';
import { isUserOnLeaveOnDate } from '@/lib/date-filters';
import { sortMembersAlphabetically } from '@/lib/sort-helpers';
import { formatDuration } from '@/lib/duration';
import { ChevronRight, Users, UserCheck, Sparkles, Award, Check } from 'lucide-react';

export interface PickerUser {
  id: string;
  name: string;
  email?: string;
  role?: string;
  profileImage?: string | null;
  leaveStart?: string | null;
  leaveEnd?: string | null;
  leaveReason?: string | null;
}

export interface PickerTeam {
  id: string;
  name: string;
  members?: Array<{ user: PickerUser }>;
  manager?: PickerUser | null;
}

export interface SelectedMemberData {
  userId: string;
  userName: string;
  teamId: string;
  teamName: string;
  profileImage?: string | null;
  leaveStart?: string | null;
  leaveEnd?: string | null;
  leaveReason?: string | null;
}

export interface TeamMemberPickerProps {
  teams: PickerTeam[];
  dueDate?: string;
  excludeUserIds?: string[];
  defaultTeamId?: string;
  requiredSkillIds?: string[];
  onConfirm: (member: SelectedMemberData) => void;
  onCancel: () => void;
  variant?: 'inline' | 'stepper';
  isLoading?: boolean;
  confirmLabel?: string;
  isSubmitting?: boolean;
  onTeamChange?: (teamId: string) => void;
  candidateMembers?: PickerUser[];
  currentUser?: PickerUser | null;
  onAssignToMe?: () => void;
  onPendingMemberChange?: (member: SelectedMemberData | null) => void;
}

export default function TeamMemberPicker({
  teams,
  dueDate,
  excludeUserIds = [],
  defaultTeamId = '',
  requiredSkillIds,
  onConfirm,
  onCancel,
  variant = 'inline',
  isLoading = false,
  confirmLabel,
  isSubmitting = false,
  onTeamChange,
  candidateMembers: customCandidateMembers,
  currentUser,
  onAssignToMe,
  onPendingMemberChange,
}: TeamMemberPickerProps) {
  const [selectedTeamId, setSelectedTeamId] = useState(defaultTeamId || (teams[0]?.id ?? ''));
  const [selectedUserId, setSelectedUserId] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [suggestions, setSuggestions] = useState<{
    recommended: any[];
    other: any[];
    otherTeamsWithQualifiedMembers: any[];
  } | null>(null);
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState(false);

  useEffect(() => {
    if (selectedTeamId && requiredSkillIds && requiredSkillIds.length > 0) {
      setIsFetchingSuggestions(true);
      api
        .get(
          `/api/tasks/suggestions?teamId=${selectedTeamId}&dueDate=${dueDate || ''}&skillIds=${requiredSkillIds.join(',')}`
        )
        .then((res) => {
          if (res && Array.isArray(res.recommended)) {
            setSuggestions(res);
          } else {
            setSuggestions(null);
          }
        })
        .catch((err) => {
          console.error('Failed to load suggestions:', err);
          setSuggestions(null);
        })
        .finally(() => {
          setIsFetchingSuggestions(false);
        });
    } else {
      setSuggestions(null);
    }
  }, [selectedTeamId, requiredSkillIds, dueDate]);

  useEffect(() => {
    if (defaultTeamId) {
      setSelectedTeamId(defaultTeamId);
    } else if (!selectedTeamId && teams.length > 0) {
      setSelectedTeamId(teams[0].id);
    }
  }, [defaultTeamId, teams]);

  const excludedSet = useMemo(() => new Set(excludeUserIds), [excludeUserIds]);

  const availableMembers = useMemo(() => {
    if (customCandidateMembers !== undefined && customCandidateMembers.length > 0) {
      return sortMembersAlphabetically(
        customCandidateMembers.filter((u) => !excludedSet.has(u.id))
      );
    }
    if (!selectedTeamId) return [];
    const t = teams.find((team) => team.id === selectedTeamId);
    if (!t) {
      if (customCandidateMembers !== undefined) {
        return sortMembersAlphabetically(
          customCandidateMembers.filter((u) => !excludedSet.has(u.id))
        );
      }
      return [];
    }

    const members: PickerUser[] = [];
    if (t.members) {
      t.members.forEach((m) => {
        if (m.user && !excludedSet.has(m.user.id) && !members.some((u) => u.id === m.user.id)) {
          members.push(m.user);
        }
      });
    }
    const mgr = t.manager;
    if (mgr && !excludedSet.has(mgr.id) && !members.some((u) => u.id === mgr.id)) {
      members.push(mgr);
    }

    if (members.length === 0 && customCandidateMembers !== undefined) {
      return sortMembersAlphabetically(
        customCandidateMembers.filter((u) => !excludedSet.has(u.id))
      );
    }

    return sortMembersAlphabetically(members);
  }, [customCandidateMembers, selectedTeamId, teams, excludedSet]);

  const resolveMemberItem = useCallback(
    (userId: string, teamId: string): SelectedMemberData | null => {
      if (!userId || !teamId) return null;
      const teamObj = teams.find((t) => t.id === teamId);
      const memberObj =
        suggestions?.recommended?.find((m) => m.id === userId) ||
        suggestions?.other?.find((m) => m.id === userId) ||
        availableMembers.find((m) => m.id === userId);
      if (!memberObj) return null;
      return {
        userId: memberObj.id,
        userName: memberObj.name,
        teamId: teamId,
        teamName: teamObj?.name || 'Team',
        profileImage: memberObj.profileImage,
        leaveStart: memberObj.leaveStart,
        leaveEnd: memberObj.leaveEnd,
        leaveReason: memberObj.leaveReason,
      };
    },
    [availableMembers, suggestions, teams]
  );

  const handleSelectTeam = (newTeamId: string) => {
    setSelectedTeamId(newTeamId);
    setSelectedUserId('');
    onPendingMemberChange?.(null);
    onTeamChange?.(newTeamId);
  };

  const handleConfirm = () => {
    if (!selectedUserId || !selectedTeamId) return;
    const memberData = resolveMemberItem(selectedUserId, selectedTeamId);
    if (memberData) {
      onConfirm(memberData);
      onPendingMemberChange?.(null);
    }
  };

  if (variant === 'stepper') {
    return (
      <div className="space-y-4">
        {/* Stepper Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 text-xs">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`font-semibold cursor-pointer ${step === 1 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`}
          >
            1. Select Team
          </button>
          <span className="text-slate-300 dark:text-slate-700">→</span>
          <button
            type="button"
            disabled={!selectedTeamId}
            onClick={() => setStep(2)}
            className={`font-semibold cursor-pointer ${step === 2 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`}
          >
            2. Choose Team Member
          </button>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose a team to select a collaborator from. You can add colleagues from this task&apos;s team or any other team across the organisation.
            </p>
            <Select
              label="Team"
              value={selectedTeamId}
              onChange={(e) => handleSelectTeam(e.target.value)}
              options={[
                { label: 'Select team...', value: '' },
                ...teams.map((t) => ({ label: t.name, value: t.id })),
              ]}
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!selectedTeamId}
                onClick={() => setStep(2)}
              >
                Continue to Members
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a member from <strong>{teams.find((t) => t.id === selectedTeamId)?.name || 'selected team'}</strong>:
              </p>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xxs text-indigo-600 dark:text-indigo-400 underline cursor-pointer"
              >
                Change Team
              </button>
            </div>

            {/* Cross-Team Hint */}
            {suggestions?.otherTeamsWithQualifiedMembers && suggestions.otherTeamsWithQualifiedMembers.length > 0 && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 p-2.5 text-xs text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 font-semibold text-xxs">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Qualified staff found in other teams:
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {suggestions.otherTeamsWithQualifiedMembers.map((ot) => (
                    <button
                      key={ot.teamId}
                      type="button"
                      onClick={() => handleSelectTeam(ot.teamId)}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700 font-bold hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors cursor-pointer text-xxs"
                    >
                      {ot.teamName} ({ot.qualifiedCount})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading || isFetchingSuggestions ? (
              <div className="py-8 flex justify-center">
                <LoadingSpinner size="md" />
              </div>
            ) : availableMembers.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-400">
                No available members to assign from this team.
              </div>
            ) : suggestions ? (
              <div className="max-h-72 overflow-y-auto space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
                {/* Recommended Candidates */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 px-1">
                    <span className="text-xxs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Check className="h-3 w-3" /> Recommended Candidates ({suggestions.recommended.filter((m) => !excludedSet.has(m.id)).length})
                    </span>
                    <span className="text-[10px] text-slate-400">100% skill match • Available</span>
                  </div>
                  {suggestions.recommended.filter((m) => !excludedSet.has(m.id)).length === 0 ? (
                    <p className="text-xxs text-slate-400 italic px-2 py-1">No members in this team hold all required skills.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {suggestions.recommended
                        .filter((member) => !excludedSet.has(member.id))
                        .map((member) => (
                          <label
                            key={member.id}
                            className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all ${
                              selectedUserId === member.id
                                ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40'
                                : 'border-emerald-100 dark:border-emerald-900/40 hover:bg-emerald-50/30'
                            }`}
                          >
                            <input
                              type="radio"
                              name="candidateMember"
                              value={member.id}
                              checked={selectedUserId === member.id}
                              onChange={() => setSelectedUserId(member.id)}
                              className="text-emerald-600 focus:ring-emerald-500"
                            />
                            <Avatar name={member.name || 'Member'} src={member.profileImage} size="sm" />
                            <div className="min-w-0 text-xs flex-1">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center justify-between gap-1.5">
                                <span>{member.name}</span>
                                <span className="text-xxs text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-50 dark:bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                  {formatDuration(member.remainingHours)} capacity free
                                </span>
                              </p>
                              {member.email && <p className="text-xxs text-slate-400 truncate">{member.email}</p>}
                            </div>
                          </label>
                        ))}
                    </div>
                  )}
                </div>

                {/* Other Team Members */}
                {suggestions.other.filter((m) => !excludedSet.has(m.id)).length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="mb-1.5 px-1">
                      <span className="text-xxs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Other Team Members ({suggestions.other.filter((m) => !excludedSet.has(m.id)).length})
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {suggestions.other
                        .filter((member) => !excludedSet.has(member.id))
                        .map((member) => (
                          <label
                            key={member.id}
                            className={`flex items-center gap-3 p-2 rounded-lg border cursor-pointer transition-all ${
                              selectedUserId === member.id
                                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                                : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60 opacity-80'
                            }`}
                          >
                            <input
                              type="radio"
                              name="candidateMember"
                              value={member.id}
                              checked={selectedUserId === member.id}
                              onChange={() => setSelectedUserId(member.id)}
                              className="text-indigo-600 focus:ring-indigo-500"
                            />
                            <Avatar name={member.name || 'Member'} src={member.profileImage} size="sm" />
                            <div className="min-w-0 text-xs flex-1">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center justify-between gap-1.5">
                                <span>{member.name}</span>
                                {member.onLeave && (
                                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                    [🏖️ On Leave]
                                  </span>
                                )}
                              </p>
                              {member.missingSkills && member.missingSkills.length > 0 && (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400 truncate">
                                  Missing: {member.missingSkills.join(', ')}
                                </p>
                              )}
                            </div>
                          </label>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
                {availableMembers.map((member) => {
                  const onLeave = isUserOnLeaveOnDate(member, dueDate);
                  return (
                    <label
                      key={member.id}
                      className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all ${
                        selectedUserId === member.id
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <input
                        type="radio"
                        name="candidateMember"
                        value={member.id}
                        checked={selectedUserId === member.id}
                        onChange={() => {
                          setSelectedUserId(member.id);
                          onPendingMemberChange?.(resolveMemberItem(member.id, selectedTeamId));
                        }}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <Avatar name={member.name || 'Member'} src={member.profileImage} size="sm" />
                      <div className="min-w-0 text-xs flex-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                          <span>{member.name}</span>
                          {onLeave && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                              [🏖️ On Leave]
                            </span>
                          )}
                        </p>
                        {member.email && <p className="text-xxs text-slate-400 truncate">{member.email}</p>}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="secondary" size="sm" onClick={() => setStep(1)}>
                Back to Teams
              </Button>
              <Button
                size="sm"
                isLoading={isSubmitting}
                disabled={!selectedUserId || availableMembers.length === 0}
                onClick={handleConfirm}
              >
                {confirmLabel || 'Confirm Member'}
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Inline 2-Step Variant for TaskModal
  return (
    <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 space-y-3 shadow-xs animate-in fade-in">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
        <span className="text-xxs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
          <Users className="w-3 h-3" /> Select Member <ChevronRight className="w-3 h-3" /> Team Hierarchy
        </span>
        <div className="flex items-center gap-2">
          {onAssignToMe && currentUser && !excludedSet.has(currentUser.id) && (
            <button
              type="button"
              onClick={onAssignToMe}
              className="text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300 text-xxs font-semibold cursor-pointer flex items-center gap-1"
            >
              <UserCheck className="w-3 h-3" /> Assign to me
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xxs font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Cross-Team Hint */}
      {suggestions?.otherTeamsWithQualifiedMembers && suggestions.otherTeamsWithQualifiedMembers.length > 0 && (
        <div className="rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 p-2 text-xs text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2 flex-wrap">
          <span className="flex items-center gap-1.5 font-semibold text-xxs">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Qualified staff found in other teams:
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {suggestions.otherTeamsWithQualifiedMembers.map((ot) => (
              <button
                key={ot.teamId}
                type="button"
                onClick={() => handleSelectTeam(ot.teamId)}
                className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700 font-bold hover:bg-indigo-50 dark:hover:bg-slate-700 transition-colors cursor-pointer text-xxs"
              >
                {ot.teamName} ({ot.qualifiedCount})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Step 1: Select Team"
          value={selectedTeamId}
          onChange={(e) => handleSelectTeam(e.target.value)}
          options={[
            { label: 'Select team...', value: '' },
            ...teams.map((t) => ({ label: t.name, value: t.id })),
          ]}
        />

        <Select
          label="Step 2: Choose Member"
          value={selectedUserId}
          onChange={(e) => {
            const uid = e.target.value;
            setSelectedUserId(uid);
            onPendingMemberChange?.(resolveMemberItem(uid, selectedTeamId));
          }}
          disabled={!selectedTeamId || availableMembers.length === 0}
          options={
            !selectedTeamId
              ? [{ label: 'Select a team first...', value: '' }]
              : availableMembers.length === 0
              ? [{ label: 'No eligible members in this team', value: '' }]
              : suggestions
              ? [
                  { label: 'Select team member...', value: '' },
                  ...suggestions.recommended
                    .filter((m) => !excludedSet.has(m.id))
                    .map((m) => ({
                      label: `⭐ ${m.name}`,
                      description: `100% skill match • ${formatDuration(m.remainingHours)} free`,
                      value: m.id,
                    })),
                  ...suggestions.other
                    .filter((m) => !excludedSet.has(m.id))
                    .map((m) => ({
                      label: `${m.name}${m.onLeave ? ' [🏖️ On Leave]' : ''}`,
                      description: [
                        m.onLeave ? '🏖️ On Leave' : null,
                        m.missingSkills?.length ? `Missing: ${m.missingSkills.join(', ')}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || undefined,
                      value: m.id,
                    })),
                ]
              : [
                  { label: 'Select team member...', value: '' },
                  ...availableMembers.map((m) => ({
                    label: `${m.name}${isUserOnLeaveOnDate(m, dueDate) ? ' [🏖️ On Leave]' : ''}`,
                    description: isUserOnLeaveOnDate(m, dueDate) ? '🏖️ On Leave' : undefined,
                    value: m.id,
                  })),
                ]
          }
        />
      </div>

      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="text-xxs text-slate-500 dark:text-slate-400">
          {selectedUserId ? '✓ Member selected' : 'Choose a member from the dropdown'}
        </span>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onPendingMemberChange?.(null);
              onCancel();
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!selectedUserId}
            onClick={handleConfirm}
            className={selectedUserId ? 'ring-2 ring-indigo-500/40 shadow-xs' : ''}
          >
            Confirm Member
          </Button>
        </div>
      </div>
    </div>
  );
}
