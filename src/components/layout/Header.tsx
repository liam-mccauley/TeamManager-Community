'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Bell, LogOut, CheckCheck, ExternalLink, Sun, Moon, Monitor, User as UserIcon, Menu, Search, Maximize2, Minimize2, Sliders, Eye } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { api } from '@/lib/api';
import { useTheme } from '@/components/theme/ThemeProvider';
import { useAccessibility } from '@/components/theme/AccessibilityProvider';
import Link from 'next/link';

interface HeaderProps {
  userName: string;
  userEmail: string;
  userImage?: string | null;
  companyName?: string;
  onOpenMobileMenu?: () => void;
  isSidebarCollapsed?: boolean;
  onOpenCommandPalette?: () => void;
  isWidescreen?: boolean;
  onToggleWidescreen?: () => void;
}

export default function Header({
  userName,
  userEmail,
  userImage,
  companyName,
  onOpenMobileMenu,
  isSidebarCollapsed = false,
  onOpenCommandPalette,
  isWidescreen = false,
  onToggleWidescreen,
}: HeaderProps) {
  const { theme, resolvedTheme, toggleTheme } = useTheme();
  const {
    density,
    highContrast,
    dyslexicFont,
    reducedMotion,
    toggleDensity,
    toggleHighContrast,
    toggleDyslexicFont,
    toggleReducedMotion,
  } = useAccessibility();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isA11yOpen, setIsA11yOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const a11yDropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const data = await api.get('/api/notifications');
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
      if (a11yDropdownRef.current && !a11yDropdownRef.current.contains(e.target as Node)) {
        setIsA11yOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.patch(`/api/notifications/${id}/read`);
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.post('/api/notifications/read-all');
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSignOut = () => {
    signOut({ redirectTo: '/login' });
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 px-4 sm:px-6 backdrop-blur-md transition-all duration-200 ${
        isSidebarCollapsed ? 'md:pl-22' : 'md:pl-70'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Mobile Hamburger Toggle Button */}
        <button
          data-testid="mobile-menu-toggle"
          onClick={onOpenMobileMenu}
          className="md:hidden rounded-lg p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none"
          title="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <h2 className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[120px] sm:max-w-xs md:max-w-none">
          {companyName ? `${companyName} Operations` : 'Operations Centre'}
        </h2>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        {/* Quick Command Palette Spotlight Trigger */}
        <button
          data-testid="command-palette-trigger"
          onClick={onOpenCommandPalette}
          className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-900 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 transition-all duration-150"
          title="Open command palette (⌘K)"
        >
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span className="hidden md:inline text-slate-500 dark:text-slate-400">Search or jump to...</span>
          <kbd className="hidden sm:inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 shadow-2xs">
            ⌘K
          </kbd>
        </button>

        {/* Quick Theme Toggle */}
        <button
          data-testid="theme-toggle-btn"
          onClick={(e) => {
            (e.currentTarget as HTMLElement).blur();
            toggleTheme();
          }}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200 focus:outline-none transition-all duration-200"
          title={`Theme: ${theme === 'system' ? 'System Default' : theme === 'dark' ? 'Dark Mode' : 'Light Mode'} (click to cycle)`}
        >
          {theme === 'system' ? (
            <Monitor className="h-5 w-5" />
          ) : resolvedTheme === 'dark' ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </button>

        {/* Quick Accessibility Controls Dropdown */}
        <div className="relative" ref={a11yDropdownRef}>
          <button
            data-testid="accessibility-menu-btn"
            onClick={() => setIsA11yOpen(!isA11yOpen)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200 focus:outline-none transition-all duration-200"
            title="Display & Accessibility Options"
            aria-label="Display & Accessibility Options"
          >
            <Sliders className="h-5 w-5" />
          </button>

          {isA11yOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 space-y-3 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 text-indigo-500" />
                  Display & Accessibility
                </h3>
                <Link
                  href="/profile"
                  onClick={() => setIsA11yOpen(false)}
                  className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold"
                >
                  Settings
                </Link>
              </div>

              <div className="space-y-2 text-xs">
                {/* Density Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Compact Density</span>
                  <button
                    data-testid="header-compact-toggle"
                    onClick={() => toggleDensity()}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      density === 'compact' ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-checked={density === 'compact'}
                    role="switch"
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        density === 'compact' ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* High Contrast Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">High Contrast (AAA)</span>
                  <button
                    data-testid="header-contrast-toggle"
                    onClick={() => toggleHighContrast()}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      highContrast ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-checked={highContrast}
                    role="switch"
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        highContrast ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Dyslexic Font Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Dyslexia Font</span>
                  <button
                    data-testid="header-font-toggle"
                    onClick={() => toggleDyslexicFont()}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      dyslexicFont ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-checked={dyslexicFont}
                    role="switch"
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        dyslexicFont ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Reduced Motion Toggle */}
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Reduced Motion</span>
                  <button
                    data-testid="header-motion-toggle"
                    onClick={() => toggleReducedMotion()}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      reducedMotion ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-checked={reducedMotion}
                    role="switch"
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                        reducedMotion ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Widescreen Canvas Toggle */}
        {onToggleWidescreen && (
          <button
            data-testid="widescreen-toggle-btn"
            onClick={onToggleWidescreen}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200 focus:outline-none transition-all duration-200"
            title={isWidescreen ? 'Switch to Standard Width' : 'Switch to Widescreen / Full Width'}
            aria-label={isWidescreen ? 'Switch to Standard Width' : 'Switch to Widescreen / Full Width'}
          >
            {isWidescreen ? (
              <Minimize2 className="h-5 w-5" />
            ) : (
              <Maximize2 className="h-5 w-5" />
            )}
          </button>
        )}

        {/* Notification Bell & Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            data-testid="notification-bell"
            onClick={() => setIsOpen(!isOpen)}
            className="relative rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200 focus:outline-none transition-all duration-200"
          >
            <span className="sr-only">View notifications</span>
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-extrabold text-white ring-2 ring-white dark:ring-slate-950">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown Panel */}
          {isOpen && (
            <div className="absolute -right-12 sm:right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 space-y-3 z-50 backdrop-blur-xl animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Notifications
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 text-xs px-2 py-0.5 font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </h3>

                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllAsRead}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 transition-colors font-semibold"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.isRead && handleMarkAsRead(n.id)}
                      className={`group rounded-xl border p-3 transition-all cursor-pointer ${
                        n.isRead
                          ? 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-950/20 text-slate-500 dark:text-slate-400'
                          : 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 text-slate-900 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium leading-snug">{n.message}</p>
                        {!n.isRead && (
                          <span className="h-2 w-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/40 text-[10px] text-slate-400 dark:text-slate-500">
                        <span>{new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <div className="flex items-center gap-2">
                          {n.relatedTeamId && (
                            <Link
                              href={`/channels?teamId=${n.relatedTeamId}`}
                              onClick={() => setIsOpen(false)}
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                            >
                              Open Channel <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                          {n.relatedTaskId && (
                            <Link
                              href={`/tasks/${n.relatedTaskId}`}
                              onClick={() => setIsOpen(false)}
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                            >
                              View Task <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile & Link to /profile */}
        <div className="flex items-center gap-3 border-l border-slate-200 dark:border-slate-800 pl-4 sm:pl-6">
          <Link
            href="/profile"
            className="flex items-center gap-3 p-1.5 -m-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors group"
            title="View Profile & Settings"
          >
            {userImage ? (
              <img
                src={userImage}
                alt={userName}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 group-hover:border-indigo-500/50">
                {userName ? userName.charAt(0).toUpperCase() : 'U'}
              </div>
            )}
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                {userName || 'User'}
              </span>
              <span className="text-xxs text-slate-500">{userEmail}</span>
            </div>
          </Link>

          <button
            onClick={handleSignOut}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-red-400 focus:outline-none transition-all duration-200"
            title="Log Out"
          >
            <LogOut className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
