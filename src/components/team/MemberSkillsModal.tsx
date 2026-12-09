'use client';

import React, { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import { api } from '@/lib/api';
import { Award, Check, Search, AlertCircle } from 'lucide-react';

export interface MemberSkill {
  id: string;
  name: string;
  description?: string | null;
}

export interface MemberSkillsUser {
  id: string;
  name: string;
  profileImage?: string | null;
  skills?: MemberSkill[] | null;
}

export interface MemberSkillsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: MemberSkillsUser | null;
  availableSkills: MemberSkill[];
  onSuccess?: (updatedUser: any) => void | Promise<void>;
}

export default function MemberSkillsModal({
  isOpen,
  onClose,
  user,
  availableSkills,
  onSuccess,
}: MemberSkillsModalProps) {
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user && isOpen) {
      const initialIds = (user.skills || []).map((s) => s.id);
      setSelectedSkillIds(initialIds);
      setSearchQuery('');
      setErrorMsg(null);
    }
  }, [user, isOpen]);

  if (!user) return null;

  const toggleSkill = (skillId: string) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const filteredSkills = availableSkills.filter((s) => {
    const q = searchQuery.toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
  });

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await api.patch(`/api/users/${user.id}`, {
        skillIds: selectedSkillIds,
      });
      if (onSuccess) {
        await onSuccess(res);
      }
      onClose();
    } catch (err: any) {
      console.error('Failed to update member skills:', err);
      setErrorMsg(err.message || 'Failed to save skills. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Manage Member Qualifications"
      maxWidth="lg"
    >
      <div className="space-y-5">
        {/* User Card Header */}
        <div className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
          <Avatar name={user.name} src={user.profileImage} size="md" />
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {user.name}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign relevant skills, certifications, and licences to this team member.
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/40">
              <Award className="h-3.5 w-3.5" />
              {selectedSkillIds.length} Assigned
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl border border-red-500/30 bg-red-50 dark:bg-red-950/40 text-xs text-red-600 dark:text-red-300">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Search Filter */}
        {availableSkills.length > 5 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search available skills..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        )}

        {/* Skills Badge Grid */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Available Skills & Competencies ({availableSkills.length})
          </label>

          {availableSkills.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
              <Award className="h-8 w-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                No company skills configured yet.
              </p>
              <p className="text-xxs text-slate-400 dark:text-slate-500 mt-1">
                Company administrators can create skills in System Administration.
              </p>
            </div>
          ) : filteredSkills.length === 0 ? (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No skills match &quot;{searchQuery}&quot;
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto p-1">
              {filteredSkills.map((skill) => {
                const isSelected = selectedSkillIds.includes(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => toggleSkill(skill.id)}
                    title={skill.description || undefined}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs hover:bg-indigo-700'
                        : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-200/60 dark:border-slate-700/60'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                    )}
                    <span>{skill.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="ghost" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSave} isLoading={isSaving}>
            Save Skills
          </Button>
        </div>
      </div>
    </Modal>
  );
}
