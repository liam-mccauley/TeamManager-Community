'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useTheme, Theme } from '@/components/theme/ThemeProvider';
import { api } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatDuration } from '@/lib/duration';
import {
  User,
  Sun,
  Moon,
  Check,
  Shield,
  Building2,
  MapPin,
  Mail,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Calendar,
  Clock,
  CheckSquare,
  Square,
  Trash2,
  ArrowRight,
  Copy,
  ExternalLink,
  RefreshCw,
  CalendarCheck,
  Key,
  BarChart3,
  Monitor,
  Sliders,
  Contrast,
  Type,
  ZapOff,
  Award,
} from 'lucide-react';
import { useAccessibility, DensityMode } from '@/components/theme/AccessibilityProvider';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import AvatarPickerModal from '@/components/ui/AvatarPickerModal';
import SkillIcon from '@/components/ui/SkillIcon';
import { USER_AVATARS_MAP } from '@/lib/avatar-and-icon-library';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import StatusBadge from '@/components/tasks/StatusBadge';

interface InitialUserData {
  id: string;
  name: string;
  email: string;
  role: string;
  companyName: string;
  siteName: string;
  theme: string;
  densityMode?: string;
  highContrast?: boolean;
  dyslexicFont?: boolean;
  reducedMotion?: boolean;
  profileImage?: string | null;
  leaveStart?: string;
  leaveEnd?: string;
  leaveReason?: string;
  skillsEnabled?: boolean;
  skills?: Array<{ id: string; name: string; description?: string | null; icon?: string | null }>;
}

interface ProfileFormProps {
  initialUser: InitialUserData;
}

export default function ProfileForm({ initialUser }: ProfileFormProps) {
  const { theme, setTheme } = useTheme();
  const {
    density,
    highContrast,
    dyslexicFont,
    reducedMotion,
    setDensity,
    setHighContrast,
    setDyslexicFont,
    setReducedMotion,
  } = useAccessibility();
  const router = useRouter();

  const [displayName, setDisplayName] = useState(initialUser.name || '');
  const [profileImage, setProfileImage] = useState<string | null>(initialUser.profileImage || null);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<Theme>(
    (initialUser.theme === 'light' || initialUser.theme === 'dark' || initialUser.theme === 'system' ? initialUser.theme : theme) as Theme
  );
  const [isSavingName, setIsSavingName] = useState(false);
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleSaveAvatar = async (newAvatarId: string | null) => {
    try {
      await api.patch('/api/users/me', { profileImage: newAvatarId });
      setProfileImage(newAvatarId);
      setStatusMessage({ type: 'success', text: 'Profile avatar updated successfully!' });
      router.refresh();
    } catch (err: any) {
      console.error('Failed to update avatar:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to update avatar' });
    }
  };

  // Annual Leave State
  const [leaveStart, setLeaveStart] = useState(initialUser.leaveStart || '');
  const [leaveEnd, setLeaveEnd] = useState(initialUser.leaveEnd || '');
  const [leaveReason, setLeaveReason] = useState(initialUser.leaveReason || '');
  const [activeLeave, setActiveLeave] = useState<{
    start: string;
    end: string;
    reason: string;
  } | null>(
    initialUser.leaveStart && initialUser.leaveEnd
      ? { start: initialUser.leaveStart, end: initialUser.leaveEnd, reason: initialUser.leaveReason || '' }
      : null
  );

  const [overlappingTasks, setOverlappingTasks] = useState<any[]>([]);
  const [isLoadingLeaveTasks, setIsLoadingLeaveTasks] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [reassignColleagueId, setReassignColleagueId] = useState('');
  const [isSavingLeave, setIsSavingLeave] = useState(false);
  const [isClearingLeave, setIsClearingLeave] = useState(false);
  const [leaveMessage, setLeaveMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Calendar Sync State
  const [calendarSyncData, setCalendarSyncData] = useState<{
    token: string;
    feedUrl: string;
    webcalUrl: string;
    googleSubscribeUrl: string;
  } | null>(null);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState(false);
  const [isRegeneratingToken, setIsRegeneratingToken] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [copiedFeedUrl, setCopiedFeedUrl] = useState(false);
  const [calendarSyncMessage, setCalendarSyncMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Fetch calendar feed token
  const fetchCalendarToken = async () => {
    setIsLoadingCalendar(true);
    try {
      const data = await api.get('/api/users/me/calendar-token');
      setCalendarSyncData(data);
    } catch (err) {
      console.error('Failed to load calendar feed token:', err);
    } finally {
      setIsLoadingCalendar(false);
    }
  };

  useEffect(() => {
    fetchCalendarToken();
  }, []);

  const handleCopyFeedUrl = () => {
    if (!calendarSyncData?.feedUrl) return;
    navigator.clipboard.writeText(calendarSyncData.feedUrl);
    setCopiedFeedUrl(true);
    setCalendarSyncMessage({
      type: 'success',
      text: 'Calendar feed URL copied to clipboard! Paste this URL into Google Calendar.',
    });
    setTimeout(() => setCopiedFeedUrl(false), 3000);
  };

  const handleRegenerateToken = async () => {
    setIsRegeneratingToken(true);
    setCalendarSyncMessage(null);
    try {
      const data = await api.post('/api/users/me/calendar-token', {});
      setCalendarSyncData(data);
      setCalendarSyncMessage({
        type: 'success',
        text: 'Calendar feed token successfully regenerated and revoked old links!',
      });
      setShowRegenerateConfirm(false);
    } catch (err: any) {
      console.error(err);
      setCalendarSyncMessage({
        type: 'error',
        text: err.message || 'Failed to regenerate calendar token',
      });
    } finally {
      setIsRegeneratingToken(false);
    }
  };

  useEffect(() => {
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      setSelectedTheme(theme);
    }
  }, [theme]);

  // Fetch overlapping tasks when leave dates change
  useEffect(() => {
    if (!leaveStart || !leaveEnd) {
      setOverlappingTasks([]);
      setSelectedTaskIds([]);
      return;
    }

    const fetchLeaveTasks = async () => {
      setIsLoadingLeaveTasks(true);
      try {
        const data = await api.get(`/api/users/${initialUser.id}/leave?start=${leaveStart}&end=${leaveEnd}`);
        const tasks = data?.tasks || [];
        setOverlappingTasks(tasks);
        // By default select all overlapping tasks for convenience
        setSelectedTaskIds(tasks.map((t: any) => t.id));
      } catch (err) {
        console.error('Failed to fetch leave overlapping tasks:', err);
      } finally {
        setIsLoadingLeaveTasks(false);
      }
    };

    fetchLeaveTasks();
  }, [leaveStart, leaveEnd, initialUser.id]);

  // Derive unique eligible colleagues from overlapping tasks' teams
  const eligibleColleagues = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>();
    overlappingTasks.forEach((task) => {
      if (task.team?.members) {
        task.team.members.forEach((m: any) => {
          if (m.user && m.user.id !== initialUser.id) {
            map.set(m.user.id, m.user);
          }
        });
      }
      if (task.team?.manager && task.team.manager.id !== initialUser.id) {
        map.set(task.team.manager.id, task.team.manager);
      }
    });
    return Array.from(map.values());
  }, [overlappingTasks, initialUser.id]);

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedTaskIds.length === overlappingTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(overlappingTasks.map((t) => t.id));
    }
  };

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setStatusMessage({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }

    setIsSavingName(true);
    setStatusMessage(null);

    try {
      await api.patch('/api/users/me', { name: displayName.trim() });
      setStatusMessage({
        type: 'success',
        text: 'Display name updated successfully! Changes will reflect across your workspace.',
      });
      router.refresh();
    } catch (err: unknown) {
      console.error('Error updating name:', err);
      const message = err instanceof Error ? err.message : 'Failed to update display name. Please try again.';
      setStatusMessage({
        type: 'error',
        text: message,
      });
    } finally {
      setIsSavingName(false);
    }
  };

  const handleSelectThemeOption = async (newTheme: Theme) => {
    setSelectedTheme(newTheme);
    await setTheme(newTheme, false);
  };

  const handleSaveTheme = async () => {
    setIsSavingTheme(true);
    setStatusMessage(null);

    try {
      await setTheme(selectedTheme, true);
      const themeLabel =
        selectedTheme === 'system'
          ? 'System Default'
          : selectedTheme === 'dark'
          ? 'Dark Mode'
          : 'Light Mode';
      setStatusMessage({
        type: 'success',
        text: `Theme preference saved as ${themeLabel}.`,
      });
      router.refresh();
    } catch (err: unknown) {
      console.error('Error saving theme:', err);
      setStatusMessage({
        type: 'error',
        text: 'Failed to persist theme preference.',
      });
    } finally {
      setIsSavingTheme(false);
    }
  };

  // Save Annual Leave & Optionally Bulk Reassign Tasks
  const handleSaveLeave = async (reassign: boolean) => {
    if (!leaveStart || !leaveEnd) {
      setLeaveMessage({ type: 'error', text: 'Please choose both Leave Start and Leave End dates.' });
      return;
    }
    if (new Date(leaveStart) > new Date(leaveEnd)) {
      setLeaveMessage({ type: 'error', text: 'Leave Start date cannot be after Leave End date.' });
      return;
    }
    if (reassign && selectedTaskIds.length > 0 && !reassignColleagueId) {
      setLeaveMessage({ type: 'error', text: 'Please select a colleague to reassign the selected tasks to.' });
      return;
    }

    setIsSavingLeave(true);
    setLeaveMessage(null);

    try {
      // 1. Save Leave Range
      await api.post(`/api/users/${initialUser.id}/leave`, {
        leaveStart,
        leaveEnd,
        leaveReason,
      });

      // 2. Perform bulk task reallocation if requested
      if (reassign && selectedTaskIds.length > 0 && reassignColleagueId) {
        await api.post('/api/tasks/bulk-reassign', {
          taskIds: selectedTaskIds,
          newAssigneeId: reassignColleagueId,
        });
      }

      setActiveLeave({ start: leaveStart, end: leaveEnd, reason: leaveReason });
      setLeaveMessage({
        type: 'success',
        text: reassign && selectedTaskIds.length > 0
          ? `Annual leave scheduled and ${selectedTaskIds.length} task${selectedTaskIds.length === 1 ? '' : 's'} successfully reallocated!`
          : 'Annual leave period saved successfully!',
      });

      // Refresh task list
      const updatedData = await api.get(`/api/users/${initialUser.id}/leave?start=${leaveStart}&end=${leaveEnd}`);
      setOverlappingTasks(updatedData?.tasks || []);
      setSelectedTaskIds([]);
      router.refresh();
    } catch (err: any) {
      console.error('Error saving leave:', err);
      setLeaveMessage({ type: 'error', text: err.message || 'Failed to save annual leave.' });
    } finally {
      setIsSavingLeave(false);
    }
  };

  // Clear Annual Leave
  const handleClearLeave = async () => {
    setIsClearingLeave(true);
    setLeaveMessage(null);
    try {
      await api.post(`/api/users/${initialUser.id}/leave`, { clearLeave: true });
      setActiveLeave(null);
      setLeaveStart('');
      setLeaveEnd('');
      setLeaveReason('');
      setOverlappingTasks([]);
      setSelectedTaskIds([]);
      setLeaveMessage({ type: 'success', text: 'Annual leave cleared. You are marked active.' });
      router.refresh();
    } catch (err: any) {
      console.error('Error clearing leave:', err);
      setLeaveMessage({ type: 'error', text: err.message || 'Failed to clear leave.' });
    } finally {
      setIsClearingLeave(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
            <User className="h-5 w-5" />
          </div>
          Profile & Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Customise your user identity, interface appearance, and manage annual leave schedule
        </p>
      </div>

      {/* Global Status Banner */}
      {statusMessage && (
        <div
          className={`flex items-start gap-3 rounded-2xl p-4 text-sm font-medium transition-all ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
              : 'bg-red-50 text-red-900 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">{statusMessage.text}</div>
        </div>
      )}

      {/* Section 1: User Identity Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Personal Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update how your name appears to team members and managers across the platform
            </p>
          </div>
        </div>

        {/* Profile Avatar Selection Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <Avatar name={displayName || initialUser.name} src={profileImage} size="xl" className="ring-4 ring-indigo-500/20 shadow-xs" />
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Profile Avatar</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {profileImage?.startsWith('avatar:')
                  ? 'Custom Avatar Selected'
                  : 'Default Initials Avatar'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setIsAvatarModalOpen(true)}
            className="shrink-0 gap-1.5 font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            Choose Avatar
          </Button>
        </div>

        <form onSubmit={handleUpdateName} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input
                label="Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Liam McCauley"
                required
              />
            </div>
            <div>
              <Input
                label="Email Address"
                value={initialUser.email}
                disabled
                helperText="Google Workspace linked account (read-only)"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              isLoading={isSavingName}
              disabled={displayName === initialUser.name}
              className="gap-2 font-bold"
            >
              {!isSavingName && <Save className="h-4 w-4" />}
              Save Display Name
            </Button>
          </div>
        </form>
      </div>

      {/* Section 1b: Qualifications & Skills Card */}
      {initialUser.skillsEnabled !== false && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Qualifications & Skills
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verified skills and certifications attached to your staff profile for smart task allocation
              </p>
            </div>
          </div>

          {initialUser.skills && initialUser.skills.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {initialUser.skills.map((skill) => (
                <div
                  key={skill.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80 text-xs font-semibold shadow-2xs"
                >
                  <SkillIcon icon={skill.icon} size="md" className="text-indigo-600 dark:text-indigo-400" />
                  <span>{skill.name}</span>
                  {skill.description && (
                    <span className="text-xxs text-indigo-500 dark:text-indigo-400 font-normal">
                      — {skill.description}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No formal skills or certifications recorded on your profile.
              </p>
              <p className="text-xxs text-slate-400 dark:text-slate-500 mt-1">
                Qualifications are awarded by your team manager or organisation administrator in User Management.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Annual Leave & Out of Office */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-500" />
              Annual Leave & Out of Office
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Schedule your planned leave and bulk reallocate active tasks due during your absence
            </p>
          </div>

          {activeLeave && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20 text-xs font-semibold">
                🏖️ On Leave: {new Date(activeLeave.start).toLocaleDateString()} – {new Date(activeLeave.end).toLocaleDateString()}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearLeave}
                disabled={isClearingLeave}
                className="text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Clear Leave
              </Button>
            </div>
          )}
        </div>

        {leaveMessage && (
          <div
            className={`flex items-start gap-3 rounded-xl p-3.5 text-xs font-medium ${
              leaveMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-red-50 text-red-900 border border-red-200 dark:bg-red-950/40 dark:text-red-300'
            }`}
          >
            {leaveMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <div>{leaveMessage.text}</div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Leave From *"
            type="date"
            value={leaveStart}
            onChange={(e) => setLeaveStart(e.target.value)}
            required
          />
          <Input
            label="Leave To *"
            type="date"
            value={leaveEnd}
            onChange={(e) => setLeaveEnd(e.target.value)}
            required
          />
          <Input
            label="Reason / Notes"
            placeholder="e.g. Summer Vacation, Medical"
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
          />
        </div>

        {/* Live Overlapping Tasks Detection & Bulk Reallocation */}
        {leaveStart && leaveEnd && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Tasks Due During Leave Window ({overlappingTasks.length})
                </h3>
              </div>

              {overlappingTasks.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  {selectedTaskIds.length === overlappingTasks.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>

            {isLoadingLeaveTasks ? (
              <div className="flex items-center justify-center py-6 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Scanning active tasks for date overlaps...
              </div>
            ) : overlappingTasks.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-1.5" />
                <p className="font-semibold text-slate-800 dark:text-slate-200">No Task Conflicts Detected</p>
                <p className="text-xxs">You currently have no active or incomplete tasks due between these dates.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {overlappingTasks.map((t) => {
                    const isSelected = selectedTaskIds.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        onClick={() => toggleTaskSelection(t.id)}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer text-xs ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="shrink-0 text-indigo-600 dark:text-indigo-400">
                            {isSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-slate-100 truncate">{t.title}</p>
                            <p className="text-xxs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                              <span>Due: {new Date(t.dueDate).toLocaleDateString()}</span>
                              <span>•</span>
                              <span>{formatDuration(t.estimatedHours)} est</span>
                              {t.team?.name && (
                                <>
                                  <span>•</span>
                                  <span className="font-semibold text-purple-600 dark:text-purple-400">{t.team.name}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <PriorityBadge priority={t.priority} />
                          <StatusBadge status={t.status} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Colleague Reassignment Section */}
                {overlappingTasks.length > 0 && (
                  <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex-1">
                        <label className="block text-xxs font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Reassign {selectedTaskIds.length} Selected Task{selectedTaskIds.length === 1 ? '' : 's'} To:
                        </label>
                        <Select
                          value={reassignColleagueId}
                          onChange={(e) => setReassignColleagueId(e.target.value)}
                          options={[
                            { label: 'Select eligible colleague...', value: '' },
                            ...eligibleColleagues.map((c) => ({
                              label: `${c.name} (${c.email})`,
                              value: c.id,
                            })),
                          ]}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSaveLeave(false)}
                disabled={isSavingLeave}
              >
                Save Leave Only
              </Button>

              {overlappingTasks.length > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleSaveLeave(true)}
                  disabled={isSavingLeave || selectedTaskIds.length === 0 || !reassignColleagueId}
                  isLoading={isSavingLeave}
                >
                  <ArrowRight className="h-4 w-4 mr-1.5" />
                  Save Leave & Reassign ({selectedTaskIds.length})
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Interface Theme Preference */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Interface Theme
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select your preferred color theme. Changes apply across all devices instantly.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {/* Light Mode Card */}
            <div
              onClick={() => handleSelectThemeOption('light')}
              className={`relative cursor-pointer rounded-2xl border-2 p-5 transition-all duration-200 hover:scale-[1.01] ${
                selectedTheme === 'light'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 shadow-md ring-2 ring-indigo-600/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                  <Sun className="h-5 w-5" />
                </div>
                {selectedTheme === 'light' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Light Mode</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Bright background with crisp dark typography for well-lit environments.
              </p>
            </div>

            {/* Dark Mode Card */}
            <div
              onClick={() => handleSelectThemeOption('dark')}
              className={`relative cursor-pointer rounded-2xl border-2 p-5 transition-all duration-200 hover:scale-[1.01] ${
                selectedTheme === 'dark'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 shadow-md ring-2 ring-indigo-600/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
                  <Moon className="h-5 w-5" />
                </div>
                {selectedTheme === 'dark' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Dark Mode</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Deep slate background designed for low-light workspaces.
              </p>
            </div>

            {/* System Default Card */}
            <div
              onClick={() => handleSelectThemeOption('system')}
              className={`relative cursor-pointer rounded-2xl border-2 p-5 transition-all duration-200 hover:scale-[1.01] ${
                selectedTheme === 'system'
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 shadow-md ring-2 ring-indigo-600/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  <Monitor className="h-5 w-5" />
                </div>
                {selectedTheme === 'system' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white">System Default</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Automatically matches your device&apos;s OS appearance schedule.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={handleSaveTheme}
              isLoading={isSavingTheme}
              className="gap-2 font-bold"
            >
              {!isSavingTheme && <Save className="h-4 w-4" />}
              Save Theme Preference
            </Button>
          </div>

          {/* Sub-section: Information Density */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-indigo-500" />
                Information Density
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Control the compactness of data tables, task lists, and spacing across all views.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {/* Comfortable Mode Card */}
              <div
                data-testid="density-comfortable-card"
                onClick={() => setDensity('comfortable')}
                className={`relative cursor-pointer rounded-2xl border-2 p-4 transition-all duration-200 hover:scale-[1.01] ${
                  density === 'comfortable'
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 shadow-md ring-2 ring-indigo-600/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Comfortable (Default)
                  </span>
                  {density === 'comfortable' && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Spacious padding and touch-friendly table row heights (py-3 to py-4) for relaxed reading.
                </p>
              </div>

              {/* Compact Mode Card */}
              <div
                data-testid="density-compact-card"
                onClick={() => setDensity('compact')}
                className={`relative cursor-pointer rounded-2xl border-2 p-4 transition-all duration-200 hover:scale-[1.01] ${
                  density === 'compact'
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 shadow-md ring-2 ring-indigo-600/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Compact Mode
                  </span>
                  {density === 'compact' && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Dense row padding (py-1.5), condensed margins, and scaled badges for maximum screen real estate.
                </p>
              </div>
            </div>
          </div>

          {/* Sub-section: Accessibility View Modes */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Contrast className="h-4 w-4 text-indigo-500" />
                Accessibility & Sensory Modes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fine-tune contrast, typography, and motion to match your accessibility needs.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {/* High Contrast */}
              <div className="flex flex-col justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Contrast className="h-3.5 w-3.5 text-amber-500" />
                      High Contrast (AAA)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Solid 2px borders, 7:1+ contrast ratios, and clear focus indicators without blurs.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
                  <span className="text-xxs font-bold uppercase text-slate-400">
                    {highContrast ? 'Enabled' : 'Disabled'}
                  </span>
                  <button
                    data-testid="profile-contrast-toggle"
                    type="button"
                    onClick={() => setHighContrast(!highContrast)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      highContrast ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    role="switch"
                    aria-checked={highContrast}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        highContrast ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Dyslexic Font */}
              <div className="flex flex-col justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Type className="h-3.5 w-3.5 text-indigo-500" />
                      Dyslexia-Friendly Font
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Applies Atkinson Hyperlegible typeface with relaxed line-height and generous word spacing.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
                  <span className="text-xxs font-bold uppercase text-slate-400">
                    {dyslexicFont ? 'Enabled' : 'Disabled'}
                  </span>
                  <button
                    data-testid="profile-font-toggle"
                    type="button"
                    onClick={() => setDyslexicFont(!dyslexicFont)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      dyslexicFont ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    role="switch"
                    aria-checked={dyslexicFont}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        dyslexicFont ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Reduced Motion */}
              <div className="flex flex-col justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <ZapOff className="h-3.5 w-3.5 text-blue-500" />
                      Reduced Motion
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Disables page transitions, modal slides, drawer animations, and background effects.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
                  <span className="text-xxs font-bold uppercase text-slate-400">
                    {reducedMotion ? 'Enabled' : 'Disabled'}
                  </span>
                  <button
                    data-testid="profile-motion-toggle"
                    type="button"
                    onClick={() => setReducedMotion(!reducedMotion)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      reducedMotion ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    role="switch"
                    aria-checked={reducedMotion}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        reducedMotion ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Google Calendar & Live Calendar Sync */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                Google Calendar & Live Sync
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                  Auto-Sync Enabled
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically synchronise your assigned tasks and deadlines directly to your personal Google Calendar, Outlook, or Apple Calendar.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {calendarSyncData?.googleSubscribeUrl && (
              <a
                href={calendarSyncData.googleSubscribeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                1-Click Google Calendar Sync
              </a>
            )}
          </div>
        </div>

        {calendarSyncMessage && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              calendarSyncMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                : 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-800/50'
            }`}
          >
            {calendarSyncMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            )}
            <span>{calendarSyncMessage.text}</span>
          </div>
        )}

        {/* Private Feed URL Display */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Your Private Calendar Feed URL (.ics)
          </label>
          <div className="flex flex-col sm:flex-row items-stretch gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                readOnly
                value={isLoadingCalendar ? 'Generating secure token...' : calendarSyncData?.feedUrl || ''}
                className="w-full pl-3.5 pr-4 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 select-all focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleCopyFeedUrl}
              disabled={isLoadingCalendar || !calendarSyncData?.feedUrl}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-all cursor-pointer"
            >
              {copiedFeedUrl ? (
                <>
                  <Check className="h-4 w-4 text-emerald-500" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowRegenerateConfirm(true)}
              disabled={isRegeneratingToken || isLoadingCalendar}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 px-3.5 py-2.5 text-xs font-bold text-amber-700 dark:text-amber-300 transition-all cursor-pointer"
              title="Revoke previous link and generate a new high-entropy token"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRegeneratingToken ? 'animate-spin' : ''}`} />
              <span>{isRegeneratingToken ? 'Revoking...' : 'Revoke & Rotate'}</span>
            </button>
          </div>
        </div>

        {/* Security & Setup Guide */}
        <div className="grid gap-4 sm:grid-cols-2 pt-2">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Security & Data Isolation
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This feed is secured with a 256-bit cryptographic token and strictly isolated to tasks assigned to your user ID in your company. If you lose a device, click <strong>Revoke & Rotate</strong> to immediately cut off all access.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ExternalLink className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Setup in Google Calendar
            </h4>
            <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1 list-decimal list-inside leading-relaxed">
              <li>Click <strong>1-Click Google Calendar Sync</strong> or copy the URL above.</li>
              <li>In Google Calendar, open <strong>Other calendars (+)</strong> → <strong>From URL</strong>.</li>
              <li>Paste the URL and click <strong>Add calendar</strong>.</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Section 5: Personal Productivity & Reporting */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Personal Productivity & Reporting
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect your task completion timelines, on-time delivery percentages, and download personal reports.
            </p>
          </div>
          <Link href="/reports">
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0">
              <BarChart3 className="h-3.5 w-3.5 mr-1.5" />
              View My Productivity
            </Button>
          </Link>
        </div>
      </div>

      {/* Section 6: Organisation & Tenant Details */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
          Organisation & Assignment
        </h3>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80">
            <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="truncate">
              <p className="text-xxs uppercase font-bold text-slate-400 dark:text-slate-500">Company</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {initialUser.companyName || 'Not Assigned'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80">
            <MapPin className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="truncate">
              <p className="text-xxs uppercase font-bold text-slate-400 dark:text-slate-500">Site Location</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {initialUser.siteName || 'Headquarters'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80">
            <Shield className="h-5 w-5 text-purple-600 dark:text-purple-400 shrink-0" />
            <div className="truncate">
              <p className="text-xxs uppercase font-bold text-slate-400 dark:text-slate-500">Role Authority</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {initialUser.role.replace('_', ' ')}
              </p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showRegenerateConfirm}
        title="Revoke & Regenerate Calendar Token?"
        message="Are you sure you want to regenerate your calendar feed URL? Any existing calendar subscriptions (Google Calendar, Apple, Outlook) will stop updating until you update them with the new link."
        confirmLabel="Revoke & Rotate"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isRegeneratingToken}
        onConfirm={handleRegenerateToken}
        onCancel={() => setShowRegenerateConfirm(false)}
      />

      <AvatarPickerModal
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        currentAvatar={profileImage}
        userName={displayName || initialUser.name}
        onSave={handleSaveAvatar}
      />
    </div>
  );
}
