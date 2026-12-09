'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2, Tag, GitCommit, Layers, Edit2, AlertTriangle } from 'lucide-react';

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<any[]>([]);
  const [processes, setProcesses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [newCategory, setNewCategory] = useState('');
  const [newProcess, setNewProcess] = useState('');

  // Edit State
  const [editingCategory, setEditingCategory] = useState<any | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [isSavingCategoryEdit, setIsSavingCategoryEdit] = useState(false);

  const [editingProcess, setEditingProcess] = useState<any | null>(null);
  const [editProcessName, setEditProcessName] = useState('');
  const [isSavingProcessEdit, setIsSavingProcessEdit] = useState(false);

  // Delete Confirmation State
  const [categoryToDelete, setCategoryToDelete] = useState<any | null>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  const [processToDelete, setProcessToDelete] = useState<any | null>(null);
  const [isDeletingProcess, setIsDeletingProcess] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cData, pData] = await Promise.all([
        api.get('/api/categories'),
        api.get('/api/processes'),
      ]);
      setCategories(cData || []);
      setProcesses(pData || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    try {
      const sites = await api.get('/api/sites');
      const siteId = sites[0]?.id;
      await api.post('/api/categories', { name: newCategory.trim(), siteId });
      setNewCategory('');
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenEditCategory = (cat: any) => {
    setEditingCategory(cat);
    setEditCategoryName(cat.name);
  };

  const handleSaveEditCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || !editCategoryName.trim()) return;
    setIsSavingCategoryEdit(true);
    try {
      await api.patch(`/api/categories/${editingCategory.id}`, { name: editCategoryName.trim() });
      setEditingCategory(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingCategoryEdit(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    setIsDeletingCategory(true);
    try {
      await api.delete(`/api/categories/${categoryToDelete.id}`);
      setCategoryToDelete(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeletingCategory(false);
    }
  };

  const handleAddProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProcess.trim()) return;
    try {
      const sites = await api.get('/api/sites');
      const siteId = sites[0]?.id;
      await api.post('/api/processes', { name: newProcess.trim(), siteId });
      setNewProcess('');
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenEditProcess = (proc: any) => {
    setEditingProcess(proc);
    setEditProcessName(proc.name);
  };

  const handleSaveEditProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProcess || !editProcessName.trim()) return;
    setIsSavingProcessEdit(true);
    try {
      await api.patch(`/api/processes/${editingProcess.id}`, { name: editProcessName.trim() });
      setEditingProcess(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingProcessEdit(false);
    }
  };

  const handleConfirmDeleteProcess = async () => {
    if (!processToDelete) return;
    setIsDeletingProcess(true);
    try {
      await api.delete(`/api/processes/${processToDelete.id}`);
      setProcessToDelete(null);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeletingProcess(false);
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

      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <Layers className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          Categories & Processes
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Create, rename, and remove task classification tags and operational workflow processes</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Categories Card */}
          <Card title="Task Categories">
            <div className="space-y-4">
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <Input
                  placeholder="New category name..."
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                />
                <Button type="submit">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>

              <div className="space-y-2">
                {categories.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">No categories created.</p>
                ) : (
                  categories.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Tag className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        {c.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditCategory(c)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
                          title="Rename Category"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setCategoryToDelete(c)}
                          className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Delete Category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>

          {/* Processes Card */}
          <Card title="Workflow Processes">
            <div className="space-y-4">
              <form onSubmit={handleAddProcess} className="flex gap-2">
                <Input
                  placeholder="New process name..."
                  value={newProcess}
                  onChange={(e) => setNewProcess(e.target.value)}
                />
                <Button type="submit">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>

              <div className="space-y-2">
                {processes.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">No processes created.</p>
                ) : (
                  processes.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <GitCommit className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        {p.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditProcess(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
                          title="Rename Process"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setProcessToDelete(p)}
                          className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Delete Process"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Edit Category Modal */}
      <Modal
        isOpen={!!editingCategory}
        onClose={() => setEditingCategory(null)}
        title="Rename Category"
      >
        <form onSubmit={handleSaveEditCategory} className="space-y-4">
          <Input
            label="Category Name *"
            value={editCategoryName}
            onChange={(e) => setEditCategoryName(e.target.value)}
            required
          />
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setEditingCategory(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSavingCategoryEdit}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Category Modal */}
      <Modal
        isOpen={!!categoryToDelete}
        onClose={() => setCategoryToDelete(null)}
        title="Delete Category"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-1">Warning: Delete Category</p>
              <p>
                Are you sure you want to delete category <strong>{categoryToDelete?.name}</strong>?
                Existing tasks with this category will be updated to uncategorised.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setCategoryToDelete(null)} disabled={isDeletingCategory}>Cancel</Button>
            <Button type="button" variant="danger" isLoading={isDeletingCategory} onClick={handleConfirmDeleteCategory}>Delete Category</Button>
          </div>
        </div>
      </Modal>

      {/* Edit Process Modal */}
      <Modal
        isOpen={!!editingProcess}
        onClose={() => setEditingProcess(null)}
        title="Rename Process"
      >
        <form onSubmit={handleSaveEditProcess} className="space-y-4">
          <Input
            label="Process Name *"
            value={editProcessName}
            onChange={(e) => setEditProcessName(e.target.value)}
            required
          />
          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setEditingProcess(null)}>Cancel</Button>
            <Button type="submit" isLoading={isSavingProcessEdit}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Process Modal */}
      <Modal
        isOpen={!!processToDelete}
        onClose={() => setProcessToDelete(null)}
        title="Delete Process"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold mb-1">Warning: Delete Process</p>
              <p>
                Are you sure you want to delete process <strong>{processToDelete?.name}</strong>?
                Existing tasks with this process will be updated to unassigned process.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setProcessToDelete(null)} disabled={isDeletingProcess}>Cancel</Button>
            <Button type="button" variant="danger" isLoading={isDeletingProcess} onClick={handleConfirmDeleteProcess}>Delete Process</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
