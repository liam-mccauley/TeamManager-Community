'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Toast from '@/components/ui/Toast';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Award,
  Edit2,
  AlertTriangle,
  Users,
  CheckSquare,
  Search,
} from 'lucide-react';
import { SKILL_ICONS } from '@/lib/avatar-and-icon-library';
import SkillIcon from '@/components/ui/SkillIcon';
import IconPicker from '@/components/ui/IconPicker';

export default function AdminSkillsPage() {
  const [skills, setSkills] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New Skill form state
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillDescription, setNewSkillDescription] = useState('');
  const [newSkillIcon, setNewSkillIcon] = useState('award');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Skill state
  const [editingSkill, setEditingSkill] = useState<any | null>(null);
  const [editSkillName, setEditSkillName] = useState('');
  const [editSkillDescription, setEditSkillDescription] = useState('');
  const [editSkillIcon, setEditSkillIcon] = useState('award');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Confirmation state
  const [skillToDelete, setSkillToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [skillsEnabled, setSkillsEnabled] = useState(true);

  const loadSkills = async () => {
    setIsLoading(true);
    try {
      const [me, company] = await Promise.all([
        api.get('/api/users/me').catch(() => null),
        api.get('/api/company').catch(() => null),
      ]);
      const isEnabled = company?.skillsEnabled !== undefined
        ? Boolean(company.skillsEnabled)
        : me?.skillsEnabled !== undefined
        ? Boolean(me.skillsEnabled)
        : true;

      if (!isEnabled) {
        setSkillsEnabled(false);
        setIsLoading(false);
        return;
      }
      const data = await api.get('/api/skills');
      setSkills(data || []);
    } catch (err) {
      console.error('Failed to load skills:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSkills();
  }, []);

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      await api.post('/api/skills', {
        name: newSkillName.trim(),
        description: newSkillDescription.trim() || undefined,
        icon: newSkillIcon || 'award',
      });
      setNewSkillName('');
      setNewSkillDescription('');
      setNewSkillIcon('award');
      setToastMessage('Skill created successfully!');
      await loadSkills();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create skill');
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenEdit = (skill: any) => {
    setEditingSkill(skill);
    setEditSkillName(skill.name);
    setEditSkillDescription(skill.description || '');
    setEditSkillIcon(skill.icon || 'award');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSkill || !editSkillName.trim()) return;
    setIsSavingEdit(true);
    setEditError(null);
    try {
      await api.patch(`/api/skills/${editingSkill.id}`, {
        name: editSkillName.trim(),
        description: editSkillDescription.trim() || null,
        icon: editSkillIcon || 'award',
      });
      setEditingSkill(null);
      setToastMessage('Skill updated successfully!');
      await loadSkills();
    } catch (err: any) {
      setEditError(err.message || 'Failed to update skill');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!skillToDelete) return;
    setIsDeleting(true);
    try {
      await api.delete(`/api/skills/${skillToDelete.id}`);
      setToastMessage(`Skill "${skillToDelete.name}" deleted.`);
      setSkillToDelete(null);
      await loadSkills();
    } catch (err: any) {
      alert(err.message || 'Failed to delete skill');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredSkills = skills.filter((s) => {
    const q = searchQuery.toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
  });

  if (!skillsEnabled) {
    return (
      <div className="space-y-6">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin Overview
        </Link>

        <Card className="p-8 text-center max-w-xl mx-auto">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-4">
            <Award className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Skills & Qualifications Module is Disabled
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            This module is currently turned off by your platform Super Administrator. Please contact your Super Admin to enable Skills management.
          </p>
          <div className="mt-6">
            <Link href="/admin">
              <Button>Back to Admin Overview</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin"
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Admin Overview
      </Link>

      {toastMessage && (
        <Toast
          message={toastMessage}
          variant="success"
          onClose={() => setToastMessage(null)}
        />
      )}

      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <Award className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
          Skills & Qualifications
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure company-wide qualifications, licences, and certifications. Used to match staff qualifications with task requirements.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Add Skill Form */}
        <div className="lg:col-span-1">
          <Card title="Add New Skill">
            <form onSubmit={handleCreateSkill} className="space-y-4">
              {createError && (
                <div className="rounded-xl border border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-600 dark:text-red-300">
                  {createError}
                </div>
              )}

              <Input
                label="Skill or Certification Name"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="e.g. Forklift Certified, First Aid, Night Dispatch"
                required
              />

              <IconPicker
                label="Skill Icon"
                value={newSkillIcon}
                onChange={setNewSkillIcon}
                options={SKILL_ICONS}
                modalTitle="Choose Skill Icon"
                colorScheme="indigo"
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description (Optional)
                </label>
                <textarea
                  value={newSkillDescription}
                  onChange={(e) => setNewSkillDescription(e.target.value)}
                  placeholder="e.g. Counterbalance licence, level 2 responder, certified for hazardous goods"
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all resize-none"
                />
              </div>

              <Button type="submit" isLoading={isCreating} className="w-full">
                <Plus className="h-4 w-4 mr-1.5" /> Create Skill
              </Button>
            </form>
          </Card>
        </div>

        {/* Skills Directory Table */}
        <div className="lg:col-span-2">
          <Card
            title={`Company Skills Directory (${skills.length})`}
            action={
              <div className="relative w-48 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search skills..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            }
          >
            {isLoading ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner size="md" />
              </div>
            ) : filteredSkills.length === 0 ? (
              <div className="text-center py-12 text-slate-500 dark:text-slate-400 text-xs">
                {searchQuery ? 'No skills match your search.' : 'No skills created yet. Add your first skill on the left!'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-900/40 rounded-lg px-2 -mx-2 transition-colors"
                  >
                    <div className="min-w-0 flex-1 flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        <SkillIcon icon={skill.icon} name={skill.name} size="md" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {skill.name}
                          </span>
                        </div>
                        {skill.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {skill.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-1.5 text-xxs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Users className="h-3 w-3 text-indigo-500" />
                            <strong className="text-slate-700 dark:text-slate-300 font-semibold">{skill._count?.users || 0}</strong> qualified staff
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <CheckSquare className="h-3 w-3 text-emerald-500" />
                            <strong className="text-slate-700 dark:text-slate-300 font-semibold">{skill._count?.tasks || 0}</strong> active tasks
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(skill)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        title="Edit Skill"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSkillToDelete(skill)}
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                        title="Delete Skill"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Edit Skill Modal */}
      <Modal
        isOpen={Boolean(editingSkill)}
        onClose={() => setEditingSkill(null)}
        title="Edit Skill / Qualification"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-xl border border-red-500/30 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-600 dark:text-red-300">
              {editError}
            </div>
          )}

          <Input
            label="Skill Name"
            value={editSkillName}
            onChange={(e) => setEditSkillName(e.target.value)}
            required
          />

          <IconPicker
            label="Skill Icon"
            value={editSkillIcon}
            onChange={setEditSkillIcon}
            options={SKILL_ICONS}
            modalTitle="Choose Skill Icon"
            colorScheme="indigo"
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description (Optional)
            </label>
            <textarea
              value={editSkillDescription}
              onChange={(e) => setEditSkillDescription(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingSkill(null)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSavingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(skillToDelete)}
        onClose={() => setSkillToDelete(null)}
        title="Confirm Skill Deletion"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to permanently delete the skill <strong>&quot;{skillToDelete?.name}&quot;</strong>?
          </p>

          {(skillToDelete?._count?.users > 0 || skillToDelete?._count?.tasks > 0) && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">In-Use Cascade Warning:</p>
                <p>
                  This skill is currently assigned to <strong>{skillToDelete._count.users} team member(s)</strong> and required by <strong>{skillToDelete._count.tasks} task(s)</strong>.
                </p>
                <p className="text-xxs text-amber-700 dark:text-amber-300">
                  Deleting it will remove this qualification from those staff profiles and detach it from all associated tasks.
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSkillToDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isDeleting}
              onClick={handleConfirmDelete}
            >
              Delete Skill
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
