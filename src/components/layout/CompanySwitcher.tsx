'use client';

import React, { useState, useRef, useEffect } from 'react';
import { api } from '@/lib/api';
import { Building2, ChevronsUpDown, Check, Globe } from 'lucide-react';
import Link from 'next/link';

export interface AvailableCompany {
  id: string;
  name: string;
  role: string;
  logoData?: string | null;
}

interface CompanySwitcherProps {
  currentCompanyId: string;
  currentCompanyName: string;
  currentCompanyLogoData?: string | null;
  currentUserRole: string;
  availableCompanies?: AvailableCompany[];
}

export default function CompanySwitcher({
  currentCompanyId,
  currentCompanyName,
  currentCompanyLogoData,
  currentUserRole,
  availableCompanies = [],
}: CompanySwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const hasMultiple = availableCompanies.length > 1 || currentUserRole === 'SUPER_ADMIN';

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectCompany = async (companyId: string) => {
    if (companyId === currentCompanyId) {
      setIsOpen(false);
      return;
    }

    setIsSwitching(true);
    try {
      await api.post('/api/auth/switch-company', { companyId });
      setIsOpen(false);
      // Reload page to re-initialise tenant context across all components
      window.location.href = '/dashboard';
    } catch (err: any) {
      console.error('Failed to switch company:', err);
      alert(err.message || 'Failed to switch organisation');
      setIsSwitching(false);
    }
  };

  return (
    <div className="relative w-full" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => hasMultiple && setIsOpen(!isOpen)}
        disabled={!hasMultiple || isSwitching}
        className={`w-full flex items-center justify-between gap-3 p-2 rounded-xl border transition-all text-left group ${
          hasMultiple
            ? 'hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900/80 border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 cursor-pointer'
            : 'border-transparent bg-transparent cursor-default'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {currentCompanyLogoData ? (
            <img
              src={currentCompanyLogoData}
              alt={currentCompanyName || 'Logo'}
              className="h-8 max-w-[120px] object-contain rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 shadow-xs shrink-0"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 text-white shadow-md shadow-indigo-500/20">
              <Building2 className="h-4.5 w-4.5" />
            </div>
          )}

          <div className="flex flex-col truncate">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {currentCompanyName || 'TeamManager'}
            </span>
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold truncate">
              {currentUserRole === 'SUPER_ADMIN'
                ? 'Super Admin'
                : currentUserRole === 'COMPANY_ADMIN'
                ? 'Company Admin'
                : 'Operations'}
            </span>
          </div>
        </div>

        {hasMultiple && (
          <ChevronsUpDown className="h-4 w-4 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-300 shrink-0 transition-colors" />
        )}
      </button>

      {/* Switcher Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2 shadow-2xl backdrop-blur-md space-y-1 max-h-80 overflow-y-auto">
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1">
            <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500">
              Switch Organisation
            </p>
          </div>

          {availableCompanies.map((comp) => {
            const isCurrent = comp.id === currentCompanyId;

            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => handleSelectCompany(comp.id)}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all ${
                  isCurrent
                    ? 'bg-indigo-50 dark:bg-indigo-600/15 border border-indigo-200 dark:border-indigo-500/30 text-indigo-900 dark:text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 border border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {comp.logoData ? (
                    <img
                      src={comp.logoData}
                      alt={comp.name}
                      className="h-6 max-w-[50px] object-contain rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 shrink-0"
                    />
                  ) : (
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Building2 className="h-3.5 w-3.5" />
                    </div>
                  )}

                  <div className="truncate">
                    <p className="text-xs font-bold truncate">{comp.name}</p>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 uppercase font-semibold">
                      {comp.role.replace('_', ' ')}
                    </p>
                  </div>
                </div>

                {isCurrent && <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 ml-2" />}
              </button>
            );
          })}

          {currentUserRole === 'SUPER_ADMIN' && (
            <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800/80">
              <Link
                href="/super-admin"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 p-2 rounded-xl text-xs font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/20 transition-colors"
              >
                <Globe className="h-3.5 w-3.5" />
                Manage All Companies
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
