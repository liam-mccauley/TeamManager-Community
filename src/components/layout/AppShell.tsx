'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import Header from './Header';
import CommandPalette from './CommandPalette';
import { AvailableCompany } from './CompanySwitcher';
import { api } from '@/lib/api';
import { LogOut } from 'lucide-react';

interface User {
  id: string;
  name?: string | null;
  email?: string | null;
  role: string;
  profileImage?: string | null;
  companyId?: string;
  companyName?: string;
  companyLogoData?: string | null;
  availableCompanies?: AvailableCompany[];
  isEnteredCompany?: boolean;
}

interface AppShellProps {
  user: User;
  children: React.ReactNode;
}

const OPERATIONAL_ROUTES = [
  '/calendar',
  '/tasks/today',
  '/team',
  '/tasks',
  '/operations',
  '/admin/operations',
];

export function isOperationalPath(pathname: string | null): boolean {
  if (!pathname) return false;
  // Detail page /tasks/[id] is a focused detail view, not a widescreen operational dashboard
  if (pathname.startsWith('/tasks/') && pathname !== '/tasks/today') {
    return false;
  }
  return OPERATIONAL_ROUTES.some((route) => pathname === route || pathname.startsWith(route + '/'));
}

export default function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [widescreenPreference, setWidescreenPreference] = useState<'auto' | 'full' | 'standard'>('auto');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('team_manager_widescreen_mode') as 'auto' | 'full' | 'standard' | null;
      if (saved === 'full' || saved === 'standard') {
        setWidescreenPreference(saved);
      }
    } catch (_err) {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K or Ctrl+K opens Command Palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
      // Cmd+B or Ctrl+B toggles Sidebar Collapse Rail
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isOperational = isOperationalPath(pathname);
  const isWidescreen =
    widescreenPreference === 'full'
      ? true
      : widescreenPreference === 'standard'
      ? false
      : isOperational;

  const handleToggleWidescreen = () => {
    const next = isWidescreen ? 'standard' : 'full';
    setWidescreenPreference(next);
    try {
      localStorage.setItem('team_manager_widescreen_mode', next);
    } catch (_err) {
      // ignore
    }
  };

  const handleExitCompany = async () => {
    try {
      await api.post('/api/auth/switch-company', { action: 'exit' });
      window.location.href = '/super-admin';
    } catch (err) {
      console.error('Failed to exit company view:', err);
      window.location.href = '/super-admin';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150">
      <Sidebar
        userRole={user.role}
        companyId={user.companyId || ''}
        companyName={user.companyName}
        companyLogoData={user.companyLogoData}
        availableCompanies={user.availableCompanies}
        isEnteredCompany={user.isEnteredCompany}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <Header
        userName={user.name || 'Organisation Member'}
        userEmail={user.email || ''}
        userImage={user.profileImage}
        companyName={user.companyName}
        onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        isSidebarCollapsed={isSidebarCollapsed}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        isWidescreen={isWidescreen}
        onToggleWidescreen={handleToggleWidescreen}
      />

      <div
        className={`pt-16 transition-all duration-200 ${
          isSidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
        }`}
      >
        {user.role === 'SUPER_ADMIN' && user.isEnteredCompany && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span>
                Viewing <strong>{user.companyName}</strong> as Super Admin (Virtual Manager Mode)
              </span>
            </div>
            <button
              type="button"
              onClick={handleExitCompany}
              data-testid="exit-company-banner-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit Company View</span>
            </button>
          </div>
        )}
        <main
          className={`transition-all duration-150 ${
            isWidescreen
              ? 'w-full max-w-none p-4 sm:p-6 md:p-8 2xl:px-10'
              : 'mx-auto max-w-7xl p-4 sm:p-6 md:p-8'
          }`}
        >
          {children}
        </main>
      </div>

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        userRole={user.role}
      />
    </div>
  );
}


