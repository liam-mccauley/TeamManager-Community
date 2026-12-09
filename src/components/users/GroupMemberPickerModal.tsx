'use client';

import React, { useState, useMemo } from 'react';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import { Search, UserPlus, X, Check } from 'lucide-react';

export interface GroupMemberPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  users: any[];
  excludeUserIds: string[];
  onSelectUser: (user: any) => Promise<void>;
  actionLabel?: string;
}

export default function GroupMemberPickerModal({
  isOpen,
  onClose,
  title,
  description,
  users,
  excludeUserIds,
  onSelectUser,
  actionLabel = 'Add',
}: GroupMemberPickerModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Candidates: active/authorised users not already having the privilege
  const candidateUsers = useMemo(() => {
    const excludeSet = new Set(excludeUserIds);
    return users
      .filter((u) => !excludeSet.has(u.id))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [users, excludeUserIds]);

  // Search filtered
  const filteredCandidates = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return candidateUsers;
    return candidateUsers.filter(
      (u) =>
        (u.name && u.name.toLowerCase().includes(term)) ||
        (u.email && u.email.toLowerCase().includes(term))
    );
  }, [candidateUsers, searchTerm]);

  const handleSelect = async (user: any) => {
    setLoadingUserId(user.id);
    setError('');
    try {
      await onSelectUser(user);
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to add user to group');
    } finally {
      setLoadingUserId(null);
    }
  };

  const handleClose = () => {
    setSearchTerm('');
    setError('');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={title}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {description}
        </p>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search active users by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            autoFocus
            className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
          {filteredCandidates.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500">
              {candidateUsers.length === 0
                ? 'All eligible users are already assigned to this group.'
                : 'No users matching your search query.'}
            </div>
          ) : (
            filteredCandidates.map((u) => {
              const isAdding = loadingUserId === u.id;
              return (
                <div
                  key={u.id}
                  className="p-3 flex items-center justify-between gap-3 hover:bg-white dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Avatar name={u.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {u.name}
                        </span>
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
                      <p className="text-xxs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {u.email}
                      </p>
                    </div>
                  </div>

                  <Button
                    size="xs"
                    variant="primary"
                    isLoading={isAdding}
                    disabled={loadingUserId !== null}
                    onClick={() => handleSelect(u)}
                  >
                    <UserPlus className="h-3.5 w-3.5 mr-1" />
                    {actionLabel}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="secondary" size="sm" onClick={handleClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
