'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CheckSquare,
  Calendar,
  Users,
  MessageSquare,
  Shield,
  User,
  HelpCircle,
  X,
  Clock,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import CompanySwitcher, { AvailableCompany } from './CompanySwitcher';
import { api } from '@/lib/api';

interface SidebarProps {
  userRole: string;
  companyId?: string;
  companyName?: string;
  companyLogoData?: string | null;
  availableCompanies?: AvailableCompany[];
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isEnteredCompany?: boolean;
}

export default function Sidebar({
  userRole,
  companyId = '',
  companyName = 'TeamManager',
  companyLogoData,
  availableCompanies = [],
  isMobileOpen = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  isEnteredCompany = true,
}: SidebarProps) {
  const pathname = usePathname();
  const [isExiting, setIsExiting] = useState(false);

  const handleExitCompany = async () => {
    setIsExiting(true);
    try {
      await api.post('/api/auth/switch-company', { action: 'exit' });
      window.location.href = '/super-admin';
    } catch (err) {
      console.error('Failed to exit company view:', err);
      window.location.href = '/super-admin';
    }
  };

  // Auto-close mobile drawer when user navigates
  useEffect(() => {
    onCloseMobile?.();
  }, [pathname]);

  const isPlatformMode = userRole === 'SUPER_ADMIN' && !isEnteredCompany;

  const navigation = isPlatformMode
    ? []
    : [
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
        { name: "Today's Plan vs Actual", href: '/tasks/today', icon: Clock },
        { name: 'Tasks', href: '/tasks', icon: CheckSquare },
        { name: 'Calendar', href: '/calendar', icon: Calendar },
        { name: 'Team', href: '/team', icon: Users },
        { name: 'Reports', href: '/reports', icon: BarChart3 },
        { name: 'Channels', href: '/channels', icon: MessageSquare },
      ];

  const showAdmin = !isPlatformMode && (userRole === 'SUPER_ADMIN' || userRole === 'COMPANY_ADMIN' || userRole === 'ADMIN');

  return (
    <>
      {/* Mobile Drawer Backdrop Overlay */}
      {isMobileOpen && (
        <div
          data-testid="sidebar-backdrop"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200 md:hidden animate-in fade-in"
        />
      )}

      <aside
        data-testid="sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 transition-all duration-200 ease-in-out md:translate-x-0 ${
          isCollapsed ? 'w-16' : 'w-64'
        } ${isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}
      >
        {/* Top Left Company Logo & Organisation Switcher + Mobile Close Button */}
        <div
          className={`flex h-16 items-center border-b border-slate-200 dark:border-slate-800/80 ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <CompanySwitcher
                currentCompanyId={companyId}
                currentCompanyName={companyName}
                currentCompanyLogoData={companyLogoData}
                currentUserRole={userRole}
                availableCompanies={availableCompanies}
              />
            </div>
          )}
          {isCollapsed && (
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-500 text-white shadow-md shadow-indigo-500/20 font-bold text-xs"
              title={companyName}
            >
              {companyName ? companyName.charAt(0).toUpperCase() : 'T'}
            </div>
          )}
          <button
            onClick={onCloseMobile}
            className="md:hidden ml-2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            title="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className={`flex-1 space-y-1.5 py-6 ${isCollapsed ? 'px-2' : 'px-4'}`}>
          {navigation.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && item.href !== '/tasks' && pathname.startsWith(item.href)) ||
              (item.href === '/tasks' && (pathname === '/tasks' || (pathname.startsWith('/tasks/') && !pathname.startsWith('/tasks/today'))));
            return (
              <Link
                key={item.name}
                href={item.href}
                title={isCollapsed ? item.name : undefined}
                className={`flex items-center rounded-xl py-3 text-sm font-medium transition-all duration-200 ${
                  isCollapsed ? 'justify-center px-2' : 'gap-3.5 px-3.5'
                } ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-600 border border-indigo-200 dark:bg-indigo-600/10 dark:text-indigo-400 dark:border-indigo-500/20 font-bold'
                    : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900 dark:hover:bg-slate-900/50 dark:text-slate-400 dark:hover:text-slate-200 border border-transparent'
                }`}
              >
                <item.icon className="h-4.5 w-4.5 shrink-0" />
                <span className={isCollapsed ? 'sr-only' : ''}>{item.name}</span>
              </Link>
            );
          })}

          {showAdmin && (
            <Link
              href="/admin"
              title={isCollapsed ? 'Admin Tools' : undefined}
              className={`flex items-center rounded-xl py-3 text-sm font-medium transition-all duration-200 ${
                isCollapsed ? 'justify-center px-2' : 'gap-3.5 px-3.5'
              } ${
                pathname.startsWith('/admin')
                  ? 'bg-purple-50 text-purple-600 border border-purple-200 dark:bg-purple-600/10 dark:text-purple-400 dark:border-purple-500/20 font-bold'
                  : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900 dark:hover:bg-slate-900/50 dark:text-slate-400 dark:hover:text-slate-200 border border-transparent'
              }`}
            >
              <Shield className="h-4.5 w-4.5 shrink-0" />
              <span className={isCollapsed ? 'sr-only' : ''}>Admin Tools</span>
            </Link>
          )}

          {userRole === 'SUPER_ADMIN' && isEnteredCompany && (
            <div className="pt-2 border-t border-amber-200 dark:border-amber-500/20 my-2">
              <button
                type="button"
                data-testid="exit-company-view-btn"
                onClick={handleExitCompany}
                disabled={isExiting}
                title={isCollapsed ? 'Exit Company View' : undefined}
                className={`w-full flex items-center rounded-xl py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors ${
                  isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                }`}
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className={isCollapsed ? 'sr-only' : ''}>
                  {isExiting ? 'Exiting...' : 'Exit Company View'}
                </span>
              </button>
            </div>
          )}

          {/* Profile & Settings & Help Navigation Links */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 my-2 space-y-1">
            <Link
              href="/profile"
              title={isCollapsed ? 'Profile & Settings' : undefined}
              className={`flex items-center rounded-xl py-3 text-sm font-medium transition-all duration-200 ${
                isCollapsed ? 'justify-center px-2' : 'gap-3.5 px-3.5'
              } ${
                pathname.startsWith('/profile')
                  ? 'bg-indigo-50 text-indigo-600 border border-indigo-200 dark:bg-indigo-600/10 dark:text-indigo-400 dark:border-indigo-500/20 font-bold'
                  : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900 dark:hover:bg-slate-900/50 dark:text-slate-400 dark:hover:text-slate-200 border border-transparent'
              }`}
            >
              <User className="h-4.5 w-4.5 shrink-0" />
              <span className={isCollapsed ? 'sr-only' : ''}>Profile & Settings</span>
            </Link>

            <Link
              href="/help"
              title={isCollapsed ? 'Help & Support' : undefined}
              className={`flex items-center rounded-xl py-3 text-sm font-medium transition-all duration-200 ${
                isCollapsed ? 'justify-center px-2' : 'gap-3.5 px-3.5'
              } ${
                pathname.startsWith('/help')
                  ? 'bg-indigo-50 text-indigo-600 border border-indigo-200 dark:bg-indigo-600/10 dark:text-indigo-400 dark:border-indigo-500/20 font-bold'
                  : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900 dark:hover:bg-slate-900/50 dark:text-slate-400 dark:hover:text-slate-200 border border-transparent'
              }`}
            >
              <HelpCircle className="h-4.5 w-4.5 shrink-0" />
              <span className={isCollapsed ? 'sr-only' : ''}>Help & Support</span>
            </Link>
          </div>
        </nav>

        {/* Bottom bar with Collapse Toggle */}
        <div className="border-t border-slate-200 dark:border-slate-800/80 p-3 flex items-center justify-between">
          {!isCollapsed && (
            <p className="text-xxs tracking-wider uppercase text-slate-400 dark:text-slate-600 font-semibold truncate">
              Multi-Tenant Platform
            </p>
          )}
          <button
            data-testid="sidebar-collapse-toggle"
            onClick={onToggleCollapse}
            className={`hidden md:flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
              isCollapsed ? 'mx-auto' : ''
            }`}
            title={isCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
      </aside>
    </>
  );
}

