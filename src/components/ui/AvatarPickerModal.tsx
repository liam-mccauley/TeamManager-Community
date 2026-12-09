'use client';

import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import { USER_AVATARS } from '@/lib/avatar-and-icon-library';
import { Check } from 'lucide-react';

interface AvatarPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAvatar?: string | null;
  userName: string;
  onSave: (avatarId: string | null) => Promise<void> | void;
}

export default function AvatarPickerModal({
  isOpen,
  onClose,
  currentAvatar,
  userName,
  onSave,
}: AvatarPickerModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(currentAvatar || null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(selectedId);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Choose Profile Avatar" maxWidth="2xl">
      <div className="space-y-6">
        {/* Top Header / Live Preview */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
          <Avatar name={userName} src={selectedId} size="xl" className="ring-4 ring-indigo-500/20 shadow-xs" />
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              {userName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedId ? 'Custom Avatar Selected' : 'Using Default Initials'}
            </p>
          </div>
          {selectedId && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedId(null)}
              className="text-xs shrink-0"
            >
              Reset to Initials
            </Button>
          )}
        </div>

        {/* Clean Avatar Gallery Grid */}
        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-3.5 max-h-80 overflow-y-auto p-1.5 pr-2">
          {/* Default Initials Option */}
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className={`group relative flex items-center justify-center p-3 rounded-2xl border transition-all cursor-pointer aspect-square ${
              selectedId === null
                ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500/30'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
            title="Default Initials"
            aria-label="Default Initials"
          >
            <div className="flex flex-col items-center gap-1.5">
              <Avatar name={userName} src={null} size="lg" />
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Initials
              </span>
            </div>
            {selectedId === null && (
              <span className="absolute top-2 right-2 flex items-center justify-center h-4 w-4 rounded-full bg-indigo-600 text-white text-[10px]">
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            )}
          </button>

          {/* Preset Avatars */}
          {USER_AVATARS.map((avatar) => {
            const isSelected = selectedId === avatar.id;
            return (
              <button
                key={avatar.id}
                type="button"
                onClick={() => setSelectedId(avatar.id)}
                className={`group relative flex items-center justify-center p-2 rounded-2xl border transition-all cursor-pointer aspect-square ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
                aria-label={`Select avatar ${avatar.id}`}
              >
                <div className="h-12 w-12 shrink-0 rounded-full overflow-hidden shadow-2xs group-hover:scale-108 transition-transform">
                  {avatar.render('w-full h-full')}
                </div>
                {isSelected && (
                  <span className="absolute top-2 right-2 flex items-center justify-center h-4 w-4 rounded-full bg-indigo-600 text-white text-[10px]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Apply Avatar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
