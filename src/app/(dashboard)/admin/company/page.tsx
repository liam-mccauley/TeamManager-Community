'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Toast from '@/components/ui/Toast';
import Link from 'next/link';
import { Building2, Upload, Trash2, CheckCircle2, Image as ImageIcon, ArrowLeft, Coffee } from 'lucide-react';

export default function AdminCompanySettingsPage() {
  const [company, setCompany] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [defaultLunchMinutes, setDefaultLunchMinutes] = useState<number>(60);
  const [isLunchPaid, setIsLunchPaid] = useState<boolean>(true);
  const [isSavingLunch, setIsSavingLunch] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadCompanyData = async () => {
    setIsLoading(true);
    try {
      const data = await api.get('/api/company');
      if (data) {
        setCompany(data);
        setCompanyName(data.name || '');
        setLogoPreview(data.logoData || null);
        setDefaultLunchMinutes(data.defaultLunchMinutes ?? 60);
        setIsLunchPaid(data.isLunchPaid ?? true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCompanyData();
  }, []);

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Image file size must be less than 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setLogoPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveLogo = async () => {
    setIsSaving(true);
    try {
      await api.post('/api/company/logo', { logoData: logoPreview });
      setToastMessage('Company logo updated successfully! Refresh to apply across the app.');
      loadCompanyData();
    } catch (err) {
      console.error(err);
      alert('Failed to update logo');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveLogo = async () => {
    setIsSaving(true);
    try {
      await api.post('/api/company/logo', { logoData: null });
      setLogoPreview(null);
      setToastMessage('Logo removed successfully.');
      loadCompanyData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setIsSaving(true);
    try {
      await api.patch('/api/company', { name: companyName });
      setToastMessage('Company name updated successfully!');
      loadCompanyData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveLunchSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingLunch(true);
    try {
      await api.patch('/api/company', {
        defaultLunchMinutes: Number(defaultLunchMinutes),
        isLunchPaid,
      });
      setToastMessage('Lunch & break policy updated! Synced to all team members.');
      loadCompanyData();
    } catch (err) {
      console.error(err);
      alert('Failed to update lunch policy');
    } finally {
      setIsSavingLunch(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <LoadingSpinner size="lg" />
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
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Building2 className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
          Company Logo & Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage your organisation details and custom company logo displayed across the application.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Company Logo Card */}
        <Card title="Company Logo">
          <div className="space-y-6">
            <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-950/40">
              {logoPreview ? (
                <div className="relative group">
                  <img
                    src={logoPreview}
                    alt="Company Logo Preview"
                    className="max-h-32 max-w-xs object-contain rounded-lg p-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1.5 shadow-lg hover:bg-red-500 transition-all"
                    title="Remove Logo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="text-center py-4 space-y-2">
                  <ImageIcon className="h-12 w-12 text-slate-400 dark:text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">No custom logo set</p>
                  <p className="text-xxs text-slate-400 dark:text-slate-500">Upload a PNG, JPG, WebP, or SVG (Max 2MB)</p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <label className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 px-4 py-2.5 transition-colors border border-slate-300 dark:border-slate-700 shadow-xs">
                <Upload className="h-4 w-4" />
                Choose Image File
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp, image/svg+xml"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
              </label>

              {logoPreview !== company?.logoData && (
                <Button onClick={handleSaveLogo} isLoading={isSaving} className="w-full">
                  <CheckCircle2 className="h-4 w-4 mr-1.5" /> Save Logo to Database
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Company Profile Details */}
        <Card title="Organisation Details">
          <form onSubmit={handleUpdateName} className="space-y-5">
            <Input
              label="Company / Organisation Name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Acme Logistics Group"
            />

            <div className="grid grid-cols-3 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
              <div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">{company?._count?.users || 0}</div>
                <div className="text-xxs text-slate-400 dark:text-slate-500 uppercase font-semibold">Users</div>
              </div>
              <div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">{company?._count?.teams || 0}</div>
                <div className="text-xxs text-slate-400 dark:text-slate-500 uppercase font-semibold">Teams</div>
              </div>
              <div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">{company?._count?.tasks || 0}</div>
                <div className="text-xxs text-slate-400 dark:text-slate-500 uppercase font-semibold">Tasks</div>
              </div>
            </div>

            <Button type="submit" isLoading={isSaving} className="w-full">
              Update Organisation Name
            </Button>
          </form>
        </Card>

        {/* Break & Lunch Policy Card */}
        <Card title="Break & Lunch Policy" className="md:col-span-2">
          <form onSubmit={handleSaveLunchSettings} className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl text-indigo-600 dark:text-indigo-400">
                <Coffee className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Standard Daily Break Duration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure default lunch/break times subtracted from daily team member capacity calculations. Updating this syncs to all company members.
                </p>
              </div>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Lunch Break (Minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  max="180"
                  step="5"
                  value={defaultLunchMinutes}
                  onChange={(e) => setDefaultLunchMinutes(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <p className="text-xxs text-slate-400 dark:text-slate-500 mt-1">
                  Common settings: 30 minutes (0.5h), 45 minutes (0.75h), or 60 minutes (1.0h).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Lunch Break Pay Status
                </label>
                <div className="flex items-center gap-4 mt-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="radio"
                      name="lunchPaidStatus"
                      checked={isLunchPaid === true}
                      onChange={() => setIsLunchPaid(true)}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Paid Lunch (Full contracted weekly capacity)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="radio"
                      name="lunchPaidStatus"
                      checked={isLunchPaid === false}
                      onChange={() => setIsLunchPaid(false)}
                      className="text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Unpaid Lunch (Deducts lunch from weekly capacity)</span>
                  </label>
                </div>
                <p className="text-xxs text-slate-400 dark:text-slate-500 mt-1">
                  Determines whether weekly contracted hours (e.g. 40h) include or exclude break time.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <Button type="submit" isLoading={isSavingLunch}>
                Save Break Policy & Sync Members
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
