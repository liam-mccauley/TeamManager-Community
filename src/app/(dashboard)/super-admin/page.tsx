'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Drawer from '@/components/ui/Drawer';
import Card from '@/components/ui/Card';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Toast from '@/components/ui/Toast';
import {
  Globe,
  Plus,
  Building2,
  Users,
  CheckCircle2,
  Edit2,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Crown,
  UserPlus,
  ArrowRight,
  Search,
  AlertTriangle,
  Shield,
  X,
  Lock,
  Award,
  Sparkles,
  Eye,
  EyeOff,
  Clock,
} from 'lucide-react';
import {
  DEFAULT_WHATS_NEW_CONFIG,
  WhatsNewConfig,
  WhatsNewItem,
  WhatsNewItemType,
} from '@/lib/whats-new';

export default function SuperAdminPage() {
  const [companies, setCompanies] = useState<any[]>([]);
  const [superAdmins, setSuperAdmins] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);
  const [isDeleteAdminModalOpen, setIsDeleteAdminModalOpen] = useState(false);
  const [adminToDelete, setAdminToDelete] = useState<{ id: string; name: string; email: string } | null>(null);

  // Selected company & users state
  const [selectedCompany, setSelectedCompany] = useState<any>(null);
  const [companyUsers, setCompanyUsers] = useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  // Form states
  const [newCompanyName, setNewCompanyName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');

  // Add Super Admin form state
  const [newSuperAdminName, setNewSuperAdminName] = useState('');
  const [newSuperAdminEmail, setNewSuperAdminEmail] = useState('');

  const [editCompanyName, setEditCompanyName] = useState('');
  const [editCompanySkillsEnabled, setEditCompanySkillsEnabled] = useState(true);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');

  // Add Company Admin to company form state
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState('COMPANY_ADMIN');
  const [newUserHours, setNewUserHours] = useState('40');
  const [userSearchQuery, setUserSearchQuery] = useState('');

  // What's New platform changelog state
  const [whatsNewConfig, setWhatsNewConfig] = useState<WhatsNewConfig>(DEFAULT_WHATS_NEW_CONFIG);
  const [isWhatsNewModalOpen, setIsWhatsNewModalOpen] = useState(false);
  const [editWhatsNewVersion, setEditWhatsNewVersion] = useState('');
  const [editWhatsNewDate, setEditWhatsNewDate] = useState('');
  const [editWhatsNewIsEnabled, setEditWhatsNewIsEnabled] = useState(true);
  const [editWhatsNewItems, setEditWhatsNewItems] = useState<WhatsNewItem[]>([]);

  // Task Archiving / Purge state
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [archiveOlderThanDays, setArchiveOlderThanDays] = useState('30');
  const [archiveCompanyId, setArchiveCompanyId] = useState('ALL');
  const [archivePreviewCount, setArchivePreviewCount] = useState<number | null>(null);
  const [isLoadingArchivePreview, setIsLoadingArchivePreview] = useState(false);
  const [isPurging, setIsPurging] = useState(false);

  const handleEnterCompany = async (companyId: string) => {
    try {
      await api.post('/api/auth/switch-company', { companyId });
      window.location.href = '/dashboard';
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to enter company view');
    }
  };

  useEffect(() => {
    if (!isArchiveModalOpen) return;
    const fetchPreview = async () => {
      setIsLoadingArchivePreview(true);
      try {
        const data = await api.get(
          `/api/super-admin/archive-tasks?olderThanDays=${archiveOlderThanDays}&companyId=${archiveCompanyId}`
        );
        setArchivePreviewCount(typeof data?.count === 'number' ? data.count : 0);
      } catch (err) {
        console.error('Failed to fetch archive preview:', err);
        setArchivePreviewCount(0);
      } finally {
        setIsLoadingArchivePreview(false);
      }
    };
    fetchPreview();
  }, [isArchiveModalOpen, archiveOlderThanDays, archiveCompanyId]);

  const handleExecutePurge = async () => {
    setIsPurging(true);
    try {
      const res = await api.post('/api/super-admin/archive-tasks', {
        olderThanDays: parseInt(archiveOlderThanDays, 10),
        companyId: archiveCompanyId,
      });
      setIsArchiveModalOpen(false);
      setToastMessage(`Successfully purged ${res.deletedCount || 0} completed tasks older than ${archiveOlderThanDays} days.`);
      loadData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to purge completed tasks');
    } finally {
      setIsPurging(false);
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [compList, adminList, me, whatsNew] = await Promise.all([
        api.get('/api/super-admin/companies'),
        api.get('/api/super-admin/admins'),
        api.get('/api/users/me').catch(() => null),
        api.get('/api/super-admin/whats-new').catch(() => DEFAULT_WHATS_NEW_CONFIG),
      ]);
      setCompanies(compList || []);
      setSuperAdmins(adminList || []);
      setCurrentUser(me);
      if (whatsNew && Array.isArray(whatsNew.items)) {
        setWhatsNewConfig(whatsNew);
      } else {
        setWhatsNewConfig(DEFAULT_WHATS_NEW_CONFIG);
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

  const loadCompanyUsers = async (companyId: string) => {
    setIsLoadingUsers(true);
    try {
      const res = await api.get(`/api/super-admin/companies/${companyId}`);
      if (res?.users) {
        setCompanyUsers(res.users);
      }
      setSelectedCompany(res);
    } catch (err: any) {
      console.error(err);
      setToastMessage('Failed to load company users');
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleOpenUsersModal = (comp: any) => {
    setSelectedCompany(comp);
    setIsUsersModalOpen(true);
    loadCompanyUsers(comp.id);
  };

  const handleOpenEditModal = (comp: any) => {
    setSelectedCompany(comp);
    setEditCompanyName(comp.name);
    setEditCompanySkillsEnabled(comp.skillsEnabled !== false);
    setErrorMessage(null);
    setIsEditModalOpen(true);
  };

  const handleOpenDeleteModal = (comp: any) => {
    if (companies.length <= 1) {
      setToastMessage('Cannot delete the only remaining company on the platform.');
      return;
    }
    setSelectedCompany(comp);
    setDeleteConfirmationText('');
    setErrorMessage(null);
    setIsDeleteModalOpen(true);
  };

  // Quick toggle Skills module for a company tenant
  const handleToggleCompanySkills = async (companyId: string, currentEnabled: boolean) => {
    const nextVal = !currentEnabled;
    try {
      await api.patch(`/api/super-admin/companies/${companyId}`, {
        skillsEnabled: nextVal,
      });
      setCompanies((prev) =>
        prev.map((c) => (c.id === companyId ? { ...c, skillsEnabled: nextVal } : c))
      );
      setToastMessage(`Skills module ${nextVal ? 'enabled' : 'disabled'} for company.`);
    } catch (err: any) {
      console.error(err);
      setToastMessage(err?.message || 'Failed to update skills module setting');
    }
  };

  // Create Company
  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim() || !adminEmail.trim() || !adminName.trim()) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.post('/api/super-admin/companies', {
        name: newCompanyName,
        adminName,
        adminEmail,
      });
      setNewCompanyName('');
      setAdminName('');
      setAdminEmail('');
      setIsCreateModalOpen(false);
      setToastMessage('New company and Company Admin created successfully!');
      loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to create company');
    } finally {
      setIsSaving(false);
    }
  };

  // Add Super Admin
  const handleAddSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSuperAdminName.trim() || !newSuperAdminEmail.trim()) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.post('/api/super-admin/admins', {
        name: newSuperAdminName.trim(),
        email: newSuperAdminEmail.trim(),
      });
      setNewSuperAdminName('');
      setNewSuperAdminEmail('');
      setIsAddAdminModalOpen(false);
      setToastMessage('Super Admin added successfully!');
      loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to add Super Admin');
    } finally {
      setIsSaving(false);
    }
  };

  // Open Remove Super Admin Confirmation Modal
  const handleOpenDeleteAdminModal = (admin: { id: string; name: string; email: string }) => {
    if (superAdmins.length <= 1) {
      setToastMessage('Cannot remove the only remaining Super Admin.');
      return;
    }
    const isMe = currentUser?.id === admin.id || currentUser?.email?.toLowerCase() === admin.email?.toLowerCase();
    if (isMe) {
      setToastMessage('You cannot remove yourself as a Super Admin.');
      return;
    }
    setAdminToDelete(admin);
    setErrorMessage(null);
    setIsDeleteAdminModalOpen(true);
  };

  // Confirm Remove Super Admin
  const handleConfirmDeleteSuperAdmin = async () => {
    if (!adminToDelete) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.delete(`/api/super-admin/admins/${adminToDelete.id}`);
      setToastMessage(`Super Admin "${adminToDelete.name}" removed successfully.`);
      setIsDeleteAdminModalOpen(false);
      setAdminToDelete(null);
      loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to remove Super Admin');
    } finally {
      setIsSaving(false);
    }
  };

  // Update / Rename Company & Skills Configuration
  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCompanyName.trim() || !selectedCompany) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.patch(`/api/super-admin/companies/${selectedCompany.id}`, {
        name: editCompanyName.trim(),
        skillsEnabled: editCompanySkillsEnabled,
      });
      setIsEditModalOpen(false);
      setToastMessage(`Company "${editCompanyName.trim()}" updated successfully.`);
      await loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to update company');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Company
  const handleDeleteCompany = async () => {
    if (!selectedCompany) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.delete(`/api/super-admin/companies/${selectedCompany.id}`);
      setIsDeleteModalOpen(false);
      setSelectedCompany(null);
      setToastMessage('Company and all associated data deleted.');
      await loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to delete company');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle What's New Global Visibility
  const handleToggleWhatsNewVisibility = async () => {
    const updated = {
      ...whatsNewConfig,
      isEnabled: !whatsNewConfig.isEnabled,
    };
    try {
      const res = await api.put('/api/super-admin/whats-new', updated);
      setWhatsNewConfig(res || updated);
      setToastMessage(`Platform Changelog is now ${updated.isEnabled ? 'visible' : 'hidden'} across all companies.`);
    } catch (err: any) {
      console.error(err);
      setToastMessage(err?.message || 'Failed to update changelog visibility');
    }
  };

  // Open Edit What's New Modal
  const handleOpenEditWhatsNewModal = () => {
    setEditWhatsNewVersion(whatsNewConfig.version);
    setEditWhatsNewDate(whatsNewConfig.date);
    setEditWhatsNewIsEnabled(whatsNewConfig.isEnabled !== false);
    setEditWhatsNewItems(
      whatsNewConfig.items.map((it) => ({
        id: it.id,
        type: it.type,
        title: it.title,
        description: it.description,
      }))
    );
    setIsWhatsNewModalOpen(true);
  };

  // Save What's New
  const handleSaveWhatsNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWhatsNewVersion.trim() || !editWhatsNewDate.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        version: editWhatsNewVersion.trim(),
        date: editWhatsNewDate.trim(),
        isEnabled: editWhatsNewIsEnabled,
        items: editWhatsNewItems.map((it, idx) => ({
          id: it.id || `item-${idx + 1}-${Date.now()}`,
          type: it.type,
          title: it.title.trim(),
          description: it.description.trim(),
        })),
      };
      const res = await api.put('/api/super-admin/whats-new', payload);
      setWhatsNewConfig(res || payload);
      setIsWhatsNewModalOpen(false);
      setToastMessage('Platform changelog updated successfully!');
    } catch (err: any) {
      console.error(err);
      setToastMessage(err?.message || 'Failed to save platform changelog');
    } finally {
      setIsSaving(false);
    }
  };

  // What's New Item Operations
  const handleAddWhatsNewItem = () => {
    setEditWhatsNewItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}`,
        type: 'improvement',
        title: '',
        description: '',
      },
    ]);
  };

  const handleRemoveWhatsNewItem = (index: number) => {
    setEditWhatsNewItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateWhatsNewItem = (index: number, field: string, value: any) => {
    setEditWhatsNewItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, [field]: value } : it))
    );
  };

  // Add Company Admin to Company
  const handleAddUserToCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim() || !newUserName.trim() || !selectedCompany) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await api.post(`/api/super-admin/companies/${selectedCompany.id}/users`, {
        email: newUserEmail.trim(),
        name: newUserName.trim(),
        role: 'COMPANY_ADMIN',
        hoursPerWeek: parseFloat(newUserHours) || 40,
      });
      setNewUserEmail('');
      setNewUserName('');
      setNewUserRole('COMPANY_ADMIN');
      setIsAddUserModalOpen(false);
      setToastMessage('Company Admin provisioned successfully!');
      await loadCompanyUsers(selectedCompany.id);
      await loadData();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err?.message || 'Failed to provision Company Admin');
    } finally {
      setIsSaving(false);
    }
  };

  // Change User Role (Promote/Demote)
  const handleChangeUserRole = async (userId: string, newRole: string) => {
    try {
      await api.patch(`/api/users/${userId}`, { role: newRole });
      setToastMessage(`User role updated to ${newRole}`);
      if (selectedCompany) {
        await loadCompanyUsers(selectedCompany.id);
        await loadData();
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to update role');
    }
  };

  // Toggle User Access
  const handleToggleUserAccess = async (user: any) => {
    try {
      await api.patch(`/api/users/${user.id}`, { isAuthorised: !user.isAuthorised });
      if (selectedCompany) {
        await loadCompanyUsers(selectedCompany.id);
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to toggle access');
    }
  };

  // Filter companies
  const filteredCompanies = companies.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalGlobalUsers = companies.reduce((sum, c) => sum + (c._count?.users || 0), 0);
  const totalGlobalTeams = companies.reduce((sum, c) => sum + (c._count?.teams || 0), 0);
  const totalGlobalTasks = companies.reduce((sum, c) => sum + (c._count?.tasks || 0), 0);
  const totalDailyActiveUsers = companies.reduce((sum, c) => sum + (c.usageStats?.dailyActiveUsersCount || 0), 0);
  const totalWeeklyActiveUsers = companies.reduce((sum, c) => sum + (c.usageStats?.weeklyActiveUsersCount || 0), 0);
  const totalMonthlyActiveUsers = companies.reduce((sum, c) => sum + (c.usageStats?.monthlyActiveUsersCount || 0), 0);

  return (
    <div className="space-y-8">
      {toastMessage && (
        <Toast message={toastMessage} variant="success" onClose={() => setToastMessage(null)} />
      )}

      {/* Header & Action Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Globe className="h-7 w-7 text-amber-600 dark:text-amber-400" />
            Super Administrator Control Plane
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage multi-tenant companies, platform super admins, and organisation access
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button
            variant="secondary"
            data-testid="open-archive-tasks-modal-btn"
            onClick={() => {
              setErrorMessage(null);
              setIsArchiveModalOpen(true);
            }}
            className="text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-950/30 shadow-xs text-xs font-bold"
          >
            <Trash2 className="h-4 w-4 mr-1.5" />
            Archive / Purge Tasks
          </Button>

          <Button
            variant="secondary"
            onClick={() => { setErrorMessage(null); setIsAddAdminModalOpen(true); }}
            className="text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/30 hover:bg-amber-50 dark:hover:bg-amber-950/30 shadow-xs text-xs font-bold"
          >
            <Shield className="h-4 w-4 mr-1.5" />
            Add Super Admin
          </Button>

          <Button onClick={() => { setErrorMessage(null); setIsCreateModalOpen(true); }} className="text-xs font-bold">
            <Plus className="h-4 w-4 mr-1.5" />
            Create New Company
          </Button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Super Admins Roster Card */}
      {/* ========================================================================= */}
      <div className="rounded-2xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/50 dark:bg-gradient-to-b dark:from-amber-950/20 dark:to-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                Platform Super Administrators ({superAdmins.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Users with unrestricted global access across all organisations</p>
            </div>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => { setErrorMessage(null); setIsAddAdminModalOpen(true); }}
            className="text-xs"
          >
            <UserPlus className="h-3.5 w-3.5 mr-1" />
            Add Super Admin
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2">
          {superAdmins.map((admin) => {
            const isMe = currentUser?.id === admin.id || currentUser?.email?.toLowerCase() === admin.email?.toLowerCase();

            return (
              <div
                key={admin.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 flex items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={admin.name} src={admin.profileImage} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{admin.name}</span>
                      {isMe && (
                        <span className="rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.2 text-[9px] font-extrabold uppercase border border-amber-200 dark:border-amber-500/30">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xxs text-slate-500 dark:text-slate-400 font-mono truncate">{admin.email}</p>
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-400 font-semibold mt-0.5">
                      <Crown className="h-2.5 w-2.5" /> Super Admin
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {isMe ? (
                    <span
                      title="You cannot remove your own Super Admin access"
                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-600 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-not-allowed inline-flex items-center"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  ) : superAdmins.length <= 1 ? (
                    <span
                      title="Cannot remove the only remaining Super Admin"
                      className="p-1.5 rounded-lg text-slate-400 dark:text-slate-600 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-not-allowed inline-flex items-center"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenDeleteAdminModal(admin)}
                      title={`Remove Super Admin ${admin.name}`}
                      className="p-1.5 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-800/40 transition-colors inline-flex items-center"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* Platform Changelog ("What's New") Card */}
      {/* ========================================================================= */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/20 bg-indigo-50/40 dark:bg-gradient-to-b dark:from-indigo-950/20 dark:to-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Platform Changelog (What&apos;s New)
                </h2>
                <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {whatsNewConfig.version}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  • {whatsNewConfig.date}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    whatsNewConfig.isEnabled
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {whatsNewConfig.isEnabled ? 'Visible Globally' : 'Hidden Globally'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Broadcast platform updates, improvements, and fixes across all tenant companies
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleWhatsNewVisibility}
              data-testid="whats-new-toggle-visibility"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-xs transition-all cursor-pointer"
            >
              {whatsNewConfig.isEnabled ? (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                  <span>Hide Globally</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Show Globally</span>
                </>
              )}
            </button>

            <Button
              size="sm"
              onClick={handleOpenEditWhatsNewModal}
              data-testid="open-edit-whats-new-btn"
              className="text-xs"
            >
              <Edit2 className="h-3.5 w-3.5 mr-1" />
              Edit Changelog
            </Button>
          </div>
        </div>

        {/* Live Items Preview */}
        <div className="grid gap-3 sm:grid-cols-2 pt-2">
          {(whatsNewConfig?.items || []).map((it) => (
            <div
              key={it.id}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 space-y-1 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    it.type === 'feature'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200'
                      : it.type === 'fix'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200'
                      : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200'
                  }`}
                >
                  {it.type === 'feature' ? 'New' : it.type === 'fix' ? 'Fix' : 'Improvement'}
                </span>
                <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                  {it.title}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {it.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Global Platform KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Companies</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{companies.length}</h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs space-y-2.5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Global Users</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{totalGlobalUsers}</h3>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-1.5 text-center">
            <div className="p-1 rounded-md bg-emerald-50 dark:bg-emerald-950/30">
              <span className="block text-xs font-bold text-emerald-700 dark:text-emerald-300">{totalDailyActiveUsers}</span>
              <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 24h</span>
            </div>
            <div className="p-1 rounded-md bg-indigo-50 dark:bg-indigo-950/30">
              <span className="block text-xs font-bold text-indigo-700 dark:text-indigo-300">{totalWeeklyActiveUsers}</span>
              <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 7d</span>
            </div>
            <div className="p-1 rounded-md bg-purple-50 dark:bg-purple-950/30">
              <span className="block text-xs font-bold text-purple-700 dark:text-purple-300">{totalMonthlyActiveUsers}</span>
              <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 30d</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Global Teams</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{totalGlobalTeams}</h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Tasks</p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">{totalGlobalTasks}</h3>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search companies by name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-hidden focus:border-amber-500 shadow-xs"
          />
        </div>
        <p className="text-xs text-slate-500 font-medium">
          Showing {filteredCompanies.length} of {companies.length} organisations
        </p>
      </div>

      {/* Companies List */}
      {isLoading ? (
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      ) : filteredCompanies.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-12 text-center shadow-xs">
          <Building2 className="h-10 w-10 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-300">No companies found</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Create your first company to get started.</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCompanies.map((c) => {
            const companyAdmins = c.users || [];

            return (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs p-6 shadow-xs dark:shadow-lg flex flex-col justify-between space-y-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
              >
                <div className="space-y-4">
                  {/* Top Bar with Logo & Action Buttons */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {c.logoData ? (
                        <img
                          src={c.logoData}
                          alt={c.name}
                          className="h-10 max-w-[90px] object-contain rounded-lg border border-slate-200 dark:border-slate-800 p-1 bg-white dark:bg-slate-950 shadow-xs shrink-0"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold border border-amber-200 dark:border-amber-500/20">
                          <Building2 className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-base text-slate-900 dark:text-white truncate" title={c.name}>
                          {c.name}
                        </h3>
                        <p className="text-xxs text-slate-400 dark:text-slate-500 truncate font-mono">ID: {c.id.slice(0, 8)}...</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEditModal(c)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                        title="Rename Company"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleOpenDeleteModal(c)}
                        className="p-1.5 rounded-lg text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        title="Delete Company"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Company Admins Badge */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/50 p-3 space-y-1">
                    <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400/90 flex items-center gap-1">
                      <Crown className="h-3 w-3" /> Company Admin
                    </span>
                    {companyAdmins.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500 italic">No Company Admin assigned</p>
                    ) : (
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {companyAdmins.map((a: any) => a.name).join(', ')}
                      </p>
                    )}
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800/60">
                      <span className="block font-bold text-slate-900 dark:text-white text-base">
                        {c.usageStats ? `${c.usageStats.authorisedUsersCount}/${c.usageStats.totalUsersCount}` : (c._count?.users || 0)}
                      </span>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold">Active Users</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800/60">
                      <span className="block font-bold text-slate-900 dark:text-white text-base">{c._count?.teams || 0}</span>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold">Teams</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800/60">
                      <span className="block font-bold text-slate-900 dark:text-white text-base">
                        {c.usageStats ? `${c.usageStats.activeTasksCount} / ${c.usageStats.completedTasksCount}` : (c._count?.tasks || 0)}
                      </span>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold">Tasks (Act/Done)</span>
                    </div>
                  </div>

                  {/* User Logins Activity KPI Bar */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40 p-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-indigo-500" /> Active Logins
                      </span>
                      <span>Usage</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                      <div className="p-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/50 dark:border-emerald-500/20">
                        <span className="block font-bold text-emerald-700 dark:text-emerald-300">
                          {c.usageStats?.dailyActiveUsersCount ?? 0}
                        </span>
                        <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 24h</span>
                      </div>
                      <div className="p-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/50 dark:border-indigo-500/20">
                        <span className="block font-bold text-indigo-700 dark:text-indigo-300">
                          {c.usageStats?.weeklyActiveUsersCount ?? 0}
                        </span>
                        <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 7d</span>
                      </div>
                      <div className="p-1 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200/50 dark:border-purple-500/20">
                        <span className="block font-bold text-purple-700 dark:text-purple-300">
                          {c.usageStats?.monthlyActiveUsersCount ?? 0}
                        </span>
                        <span className="text-[9px] uppercase font-semibold text-slate-500 dark:text-slate-400">Past 30d</span>
                      </div>
                    </div>
                  </div>

                  {/* Feature Modules & Add-ons (Skills Toggle) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                          <Award className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Skills & Qualifications
                            </span>
                            {(c.skillsEnabled ?? true) ? (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                Disabled
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">
                            {(c.skillsEnabled ?? true)
                              ? 'Feature module active for this tenant'
                              : 'Disabled (locked behind paywall tier)'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleCompanySkills(c.id, c.skillsEnabled ?? true)}
                        className={`relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                          (c.skillsEnabled ?? true) ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                        role="switch"
                        aria-checked={c.skillsEnabled ?? true}
                        aria-label={`Toggle Skills Module for ${c.name}`}
                        title={`Turn Skills module ${(c.skillsEnabled ?? true) ? 'off' : 'on'} for ${c.name}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            (c.skillsEnabled ?? true) ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Enter Company & Manage Users Action Buttons */}
                <div className="flex flex-col gap-2 pt-2">
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid={`enter-company-btn-${c.id}`}
                    onClick={() => handleEnterCompany(c.id)}
                    className="w-full justify-center text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                  >
                    <ArrowRight className="h-3.5 w-3.5 mr-1.5" />
                    Enter Company View
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleOpenUsersModal(c)}
                    className="w-full justify-center text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-amber-400 dark:hover:border-amber-500/40 hover:text-amber-700 dark:hover:text-amber-300"
                  >
                    <Users className="h-3.5 w-3.5 mr-1.5" />
                    Manage Users & Admins
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* Add Super Admin Drawer */}
      {/* ========================================================================= */}
      <Drawer isOpen={isAddAdminModalOpen} onClose={() => setIsAddAdminModalOpen(false)} title="Add Platform Super Administrator" size="lg">
        <form onSubmit={handleAddSuperAdmin} className="space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
              {errorMessage}
            </div>
          )}

          <p className="text-xs text-slate-400">
            Super Admins receive unrestricted access to manage all companies, rosters, and system settings.
          </p>

          <Input
            label="Full Name *"
            placeholder="e.g. John Smith"
            value={newSuperAdminName}
            onChange={(e) => setNewSuperAdminName(e.target.value)}
          />

          <Input
            label="Google Email Address (SSO) *"
            type="email"
            placeholder="alex.smith@example.com"
            value={newSuperAdminEmail}
            onChange={(e) => setNewSuperAdminEmail(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsAddAdminModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Grant Super Admin</Button>
          </div>
        </form>
      </Drawer>

      {/* ========================================================================= */}
      {/* Remove Super Admin Confirmation Modal */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDeleteAdminModalOpen}
        onClose={() => {
          setIsDeleteAdminModalOpen(false);
          setAdminToDelete(null);
        }}
        title="Remove Platform Super Administrator"
      >
        <div className="space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
              {errorMessage}
            </div>
          )}

          <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-800 dark:text-red-300 space-y-2">
            <p className="font-bold flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Warning: Revoke Platform Super Admin Privileges
            </p>
            <p>
              Are you sure you want to remove <strong>{adminToDelete?.name}</strong> ({adminToDelete?.email}) as a Platform Super Administrator?
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              This user will lose platform-level administration access immediately. If they have a separate company account, that account will remain unaffected.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsDeleteAdminModalOpen(false);
                setAdminToDelete(null);
              }}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmDeleteSuperAdmin}
              isLoading={isSaving}
            >
              Confirm Remove Admin
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 1. Create Company Drawer */}
      {/* ========================================================================= */}
      <Drawer isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create New Tenant Company" size="lg">
        <form onSubmit={handleCreateCompany} className="space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
              {errorMessage}
            </div>
          )}

          <Input
            label="Company Name *"
            placeholder="e.g. Pacific Logistics Ltd"
            value={newCompanyName}
            onChange={(e) => setNewCompanyName(e.target.value)}
          />

          <Input
            label="Initial Company Admin Name *"
            placeholder="e.g. Jane Doe"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
          />

          <Input
            label="Initial Company Admin Email (SSO Whitelisted) *"
            type="email"
            placeholder="jane.doe@company.com"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsCreateModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Create Company</Button>
          </div>
        </form>
      </Drawer>

      {/* ========================================================================= */}
      {/* 2. Edit / Rename Company Drawer */}
      {/* ========================================================================= */}
      <Drawer isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title={`Edit Company Settings: ${selectedCompany?.name}`} size="lg">
        <form onSubmit={handleUpdateCompany} className="space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
              {errorMessage}
            </div>
          )}

          <Input
            label="Company Name *"
            placeholder="Enter updated company name"
            value={editCompanyName}
            onChange={(e) => setEditCompanyName(e.target.value)}
          />

          {/* Skills & Qualifications Module Switch */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between">
            <div className="space-y-0.5 pr-4">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-indigo-500" />
                Skills & Qualifications Module
              </label>
              <p className="text-xxs text-slate-400">
                Turn the skills management feature on or off for this company tenant.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditCompanySkillsEnabled(!editCompanySkillsEnabled)}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                editCompanySkillsEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              role="switch"
              aria-checked={editCompanySkillsEnabled}
              aria-label="Toggle Skills & Qualifications module"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  editCompanySkillsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={isSaving}>Save Changes</Button>
          </div>
        </form>
      </Drawer>

      {/* ========================================================================= */}
      {/* 3. Delete Company Safety Confirmation Modal */}
      {/* ========================================================================= */}
      <Modal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)} title={`Delete ${selectedCompany?.name}?`}>
        <div className="space-y-4">
          {errorMessage && (
            <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
              {errorMessage}
            </div>
          )}

          <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-800 dark:text-red-300 space-y-2">
            <p className="font-bold flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Warning: This action will delete this company's teams and tasks.
            </p>
            <p>
              Deleting <strong>{selectedCompany?.name}</strong> will remove company-specific teams, categories, and tasks. Any Super Administrators will automatically remain protected and preserved across other organisations.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              To confirm deletion, please type <span className="font-mono text-red-600 dark:text-red-400 font-bold select-all">{selectedCompany?.name}</span> below:
            </label>
            <Input
              placeholder={selectedCompany?.name || 'Enter company name'}
              value={deleteConfirmationText}
              onChange={(e) => setDeleteConfirmationText(e.target.value)}
              className="border-red-300 dark:border-red-900/40 focus:border-red-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setIsDeleteModalOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={handleDeleteCompany}
              isLoading={isSaving}
              disabled={deleteConfirmationText.trim() !== selectedCompany?.name?.trim() || isSaving}
            >
              Confirm Delete Company
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* 4. Company Users & Company Admin Provisioning Drawer */}
      {/* ========================================================================= */}
      <Drawer
        isOpen={isUsersModalOpen}
        onClose={() => {
          setIsUsersModalOpen(false);
          setIsAddUserModalOpen(false);
          setUserSearchQuery('');
        }}
        title={`Manage Users — ${selectedCompany?.name}`}
        size="xl"
      >
        <div className="space-y-6">
          {/* Header & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provision Company Admins or enter the company view for full user &amp; team management in {selectedCompany?.name}.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="secondary"
                data-testid="drawer-enter-company-view-btn"
                onClick={() => selectedCompany && handleEnterCompany(selectedCompany.id)}
                className="text-xs font-bold"
              >
                <ArrowRight className="h-3.5 w-3.5 mr-1" />
                Enter Company View
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setErrorMessage(null);
                  setIsAddUserModalOpen(!isAddUserModalOpen);
                }}
                className="text-xs font-bold"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1" />
                + Add Company Admin
              </Button>
            </div>
          </div>

          {/* Inline Collapsible "+ Add Company Admin" Form (no stacked modal!) */}
          {isAddUserModalOpen && (
            <form
              onSubmit={handleAddUserToCompany}
              data-testid="inline-add-company-admin-form"
              className="p-4 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20 space-y-4 animate-in fade-in duration-150"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5" />
                  Provision New Company Admin
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {errorMessage && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200 font-medium">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Full Name *"
                  placeholder="e.g., Alex Smith"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  required
                />

                <Input
                  label="Email Address (SSO) *"
                  type="email"
                  placeholder="alex.smith@company.com"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Role is fixed to <strong>COMPANY_ADMIN</strong>. For standard users, use Enter Company View.
                </span>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setIsAddUserModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" isLoading={isSaving}>
                    Provision Company Admin
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* Live User Search Input */}
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              placeholder="Search users in this company by name or email..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {isLoadingUsers ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner size="md" />
            </div>
          ) : companyUsers.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-xs">
              No users found in this company. Click &ldquo;+ Add Company Admin&rdquo; to provision an administrator.
            </div>
          ) : (
            <div className="space-y-3">
              {companyUsers
                .filter((u) => {
                  if (!userSearchQuery.trim()) return true;
                  const q = userSearchQuery.toLowerCase();
                  return (
                    (u.name || '').toLowerCase().includes(q) ||
                    (u.email || '').toLowerCase().includes(q)
                  );
                })
                .map((user) => {
                const isCompanyAdmin = user.role === 'COMPANY_ADMIN';
                const isSuperAdmin = user.role === 'SUPER_ADMIN';

                return (
                  <div
                    key={user.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isCompanyAdmin
                        ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* User Info */}
                      <div className="flex items-center gap-3">
                        <Avatar name={user.name} size="sm" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">{user.name}</span>
                            {isCompanyAdmin && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/10 px-2 py-0.2 text-[10px] font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                                <Crown className="h-2.5 w-2.5" /> Company Admin
                              </span>
                            )}
                            {isSuperAdmin && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 dark:bg-purple-500/10 px-2 py-0.2 text-[10px] font-bold text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
                                <Globe className="h-2.5 w-2.5" /> Super Admin
                              </span>
                            )}
                          </div>
                          <p className="text-xxs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{user.email}</p>
                        </div>
                      </div>

                      {/* Role Selector & Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Direct Role Selector */}
                        <select
                          value={user.role}
                          onChange={(e) => handleChangeUserRole(user.id, e.target.value)}
                          className="bg-white dark:bg-slate-900 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 px-2.5 py-1 focus:outline-hidden focus:border-amber-500 shadow-xs"
                        >
                          <option value="USER">User</option>
                          <option value="MANAGER">Manager</option>
                          <option value="COMPANY_ADMIN">Company Admin</option>
                        </select>

                        {/* Authorise / Revoke Toggle */}
                        <Button
                          variant={user.isAuthorised ? 'ghost' : 'secondary'}
                          size="sm"
                          onClick={() => handleToggleUserAccess(user)}
                          className={`text-xs ${user.isAuthorised ? 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300' : 'text-red-500 dark:text-red-400'}`}
                          title={user.isAuthorised ? 'Click to revoke access' : 'Click to authorise'}
                        >
                          {user.isAuthorised ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Drawer>

      {/* ========================================================================= */}
      {/* 6. Edit Platform What's New Changelog Drawer */}
      {/* ========================================================================= */}
      <Drawer
        isOpen={isWhatsNewModalOpen}
        onClose={() => setIsWhatsNewModalOpen(false)}
        title="Edit Platform Changelog"
        size="xl"
      >
        <form onSubmit={handleSaveWhatsNew} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Input
                label="Version *"
                value={editWhatsNewVersion}
                onChange={(e) => setEditWhatsNewVersion(e.target.value)}
                placeholder="e.g. v1.5"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Bumping this (e.g. v1.4 → v1.5) automatically re-shows the banner to users.
              </p>
            </div>

            <div>
              <Input
                label="Release Date *"
                value={editWhatsNewDate}
                onChange={(e) => setEditWhatsNewDate(e.target.value)}
                placeholder="e.g. November 2026"
                required
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="whats-new-is-enabled"
              checked={editWhatsNewIsEnabled}
              onChange={(e) => setEditWhatsNewIsEnabled(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
            />
            <label htmlFor="whats-new-is-enabled" className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              Show &quot;What&apos;s new&quot; banner to users on dashboard across all companies
            </label>
          </div>

          {/* Items Editor */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Changelog Items ({editWhatsNewItems.length})
              </label>
              <button
                type="button"
                onClick={handleAddWhatsNewItem}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>

            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {editWhatsNewItems.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-1">
                      <select
                        value={item.type}
                        onChange={(e) => handleUpdateWhatsNewItem(idx, 'type', e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <option value="improvement">Improvement</option>
                        <option value="fix">Fix</option>
                        <option value="feature">New</option>
                      </select>

                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => handleUpdateWhatsNewItem(idx, 'title', e.target.value)}
                        placeholder="Item Title (e.g. Human-Friendly Durations)"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        required
                      />
                    </div>

                    {editWhatsNewItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveWhatsNewItem(idx)}
                        className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <textarea
                    value={item.description}
                    onChange={(e) => handleUpdateWhatsNewItem(idx, 'description', e.target.value)}
                    placeholder="Description text displayed under the title..."
                    rows={2}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setIsWhatsNewModalOpen(false)} type="button">
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save & Publish'}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* ========================================================================= */}
      {/* Archive / Purge Completed Tasks Modal */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
        title="Archive & Purge Completed Tasks"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Permanently delete completed tasks older than a specific retention period to optimise database storage and performance.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Company Scope
              </label>
              <select
                value={archiveCompanyId}
                onChange={(e) => setArchiveCompanyId(e.target.value)}
                className="w-full text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 px-3 py-2 focus:outline-none"
              >
                <option value="ALL">All Companies (Global)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Retention Period (Completed Over X Days Ago)
              </label>
              <select
                value={archiveOlderThanDays}
                onChange={(e) => setArchiveOlderThanDays(e.target.value)}
                className="w-full text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 px-3 py-2 focus:outline-none"
              >
                <option value="30">Over 30 days completed</option>
                <option value="60">Over 60 days completed</option>
                <option value="90">Over 90 days completed</option>
                <option value="180">Over 180 days completed</option>
                <option value="365">Over 1 year completed</option>
              </select>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/50 dark:bg-amber-950/20 text-xs space-y-1">
              <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                Dry-Run Preview
              </span>
              <p className="text-amber-800/80 dark:text-amber-300/80">
                {isLoadingArchivePreview
                  ? 'Calculating eligible completed tasks...'
                  : `Found ${archivePreviewCount ?? 0} completed tasks eligible for permanent deletion.`}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setIsArchiveModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="confirm-purge-tasks-btn"
              onClick={handleExecutePurge}
              disabled={isPurging || (archivePreviewCount !== null && archivePreviewCount === 0)}
              isLoading={isPurging}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Confirm Permanent Purge
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
