'use client';

import React, { useState, useEffect } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { api } from '@/lib/api';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useRouter } from 'next/navigation';
import { Calendar as CalendarIcon, Filter, User, Users, RefreshCw } from 'lucide-react';
import { resolveTaskTargetId } from '@/lib/recurrence';

export default function CalendarPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [viewScope, setViewScope] = useState<'me' | 'team'>('me');
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialLoaded, setIsInitialLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    const loadTeams = async () => {
      try {
        const tList = await api.get('/api/teams?hierarchical=true');
        setTeams(tList || []);
        if (tList && tList.length > 0) {
          let initialId = tList[0].id;
          try {
            const savedTeamId = typeof window !== 'undefined' ? localStorage.getItem('team_manager_default_team_id') : null;
            if (savedTeamId && tList.some((t: any) => t.id === savedTeamId)) {
              initialId = savedTeamId;
            }
          } catch (e) {
            // ignore
          }
          setSelectedTeamId(initialId);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsInitialLoaded(true);
      }
    };
    loadTeams();
  }, []);

  const loadTasks = async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (viewScope === 'me') {
        queryParams.set('assignedTo', 'me');
      }
      if (selectedTeamId) {
        queryParams.set('teamId', selectedTeamId);
      }
      queryParams.set('includeProjected', 'true');
      const url = `/api/tasks?${queryParams.toString()}`;
      const tData = await api.get(url);
      setTasks(tData || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      await loadTasks();
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (isInitialLoaded) {
      loadTasks();
    }
  }, [selectedTeamId, viewScope, isInitialLoaded]);

  useEffect(() => {
    const handleFocus = () => {
      loadTasks();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [selectedTeamId, viewScope]);

  const handleTeamChange = (teamId: string) => {
    setSelectedTeamId(teamId);
    if (teamId) {
      try {
        localStorage.setItem('team_manager_default_team_id', teamId);
      } catch (e) {
        // ignore
      }
    }
  };

  const priorityColors: Record<string, string> = {
    LOW: '#64748b',       // slate-500
    MEDIUM: '#3b82f6',    // blue-500
    HIGH: '#f97316',      // orange-500
    URGENT: '#ef4444',    // red-500
  };

  // Convert tasks to FullCalendar event objects (duration calculated backwards from due date)
  const events = tasks.map((t) => {
    const end = new Date(t.dueDate);
    const start = new Date(end.getTime() - (t.estimatedHours || 1) * 3600000);
    const isProjected = Boolean(t.isProjectedRecurring);
    const baseColor = priorityColors[t.priority] || '#3b82f6';

    return {
      id: t.id,
      title: isProjected ? `↻ ${t.title}` : t.title,
      start: start.toISOString(),
      end: end.toISOString(),
      backgroundColor: isProjected ? '#6366f1' : baseColor,
      borderColor: isProjected ? '#4f46e5' : baseColor,
      textColor: '#ffffff',
      extendedProps: {
        status: t.status,
        priority: t.priority,
        assignee: t.assignedTo?.name,
        isProjectedRecurring: isProjected,
        realTaskId: resolveTaskTargetId(t),
      },
    };
  });

  const handleEventClick = (info: any) => {
    const targetId = info.event?.extendedProps?.realTaskId || info.event?.id;
    if (targetId) {
      router.push(`/tasks/${targetId}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <CalendarIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-500" />
            Operations Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Task schedules and shift timelines</p>
        </div>

        {/* Controls: Scope Switcher and Team Selector */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Scope Toggle: My Tasks vs Entire Team */}
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-xs">
            <button
              type="button"
              onClick={() => setViewScope('me')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewScope === 'me'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              My Tasks
            </button>
            <button
              type="button"
              onClick={() => setViewScope('team')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewScope === 'team'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Entire Team
            </button>
          </div>

          {/* Filter by Team */}
          <div className="w-full sm:w-56">
            <Select
              aria-label="Filter by Team"
              value={selectedTeamId}
              onChange={(e) => handleTeamChange(e.target.value)}
              options={[
                { label: 'All Teams', value: '' },
                ...teams.map((tm) => ({ label: tm.name, value: tm.id })),
              ]}
            />
          </div>

          {/* Sync Now Button */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleSyncNow}
            isLoading={isSyncing}
            disabled={isLoading}
            className="gap-1.5 font-semibold"
            aria-label="Sync Now"
            title="Sync Now"
          >
            {!isSyncing && <RefreshCw className="h-3.5 w-3.5" />}
            <span>Sync Now</span>
          </Button>
        </div>
      </div>

      {/* Main Calendar View */}
      {isLoading ? (
        <div className="flex justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs shadow-xs dark:shadow-xl font-sans">
          <style jsx global>{`
            .fc {
              --fc-border-color: #e2e8f0;
              --fc-page-bg-color: transparent;
              --fc-neutral-bg-color: #f8fafc;
              --fc-list-event-hover-bg-color: #f1f5f9;
              --fc-today-bg-color: rgba(99, 102, 241, 0.06);
              color: #1e293b;
            }
            .dark .fc {
              --fc-border-color: #1e293b;
              --fc-page-bg-color: transparent;
              --fc-neutral-bg-color: #0f172a;
              --fc-list-event-hover-bg-color: #1e293b;
              --fc-today-bg-color: rgba(99, 102, 241, 0.08);
              color: #f1f5f9;
            }
            .fc .fc-toolbar {
              flex-wrap: wrap;
              gap: 0.75rem;
            }
            .fc .fc-toolbar-title {
              font-size: 1.125rem;
              font-weight: 800;
              color: #0f172a;
            }
            .dark .fc .fc-toolbar-title {
              color: #f8fafc;
            }
            .fc .fc-button-primary {
              background-color: #f1f5f9;
              border-color: #cbd5e1;
              color: #334155;
              font-weight: 600;
              font-size: 0.75rem;
              border-radius: 0.625rem;
              padding: 0.35rem 0.65rem;
              transition: all 0.2s;
            }
            @media (min-width: 640px) {
              .fc .fc-button-primary {
                font-size: 0.875rem;
                padding: 0.4rem 0.8rem;
                border-radius: 0.75rem;
              }
            }
            .fc .fc-button-primary:hover {
              background-color: #e2e8f0;
              color: #0f172a;
            }
            .dark .fc .fc-button-primary {
              background-color: #1e293b;
              border-color: #334155;
              color: #cbd5e1;
            }
            .dark .fc .fc-button-primary:hover {
              background-color: #334155;
              color: #ffffff;
            }
            .fc .fc-button-active {
              background-color: #4f46e5 !important;
              border-color: #4f46e5 !important;
              color: #ffffff !important;
            }
            .fc-theme-standard td, .fc-theme-standard th {
              border-color: #e2e8f0;
            }
            .dark .fc-theme-standard td, .dark .fc-theme-standard th {
              border-color: #1e293b;
            }
            .fc .fc-col-header-cell-cushion {
              color: #64748b;
              font-size: 0.75rem;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              padding: 0.5rem 0;
            }
            .dark .fc .fc-col-header-cell-cushion {
              color: #94a3b8;
            }
            .fc-event {
              border-radius: 0.375rem;
              padding: 2px 4px;
              cursor: pointer;
              font-size: 0.7rem;
              font-weight: 600;
              box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            }
            @media (max-width: 640px) {
              .fc .fc-toolbar {
                flex-direction: column;
                align-items: stretch;
              }
              .fc .fc-toolbar-chunk {
                display: flex;
                justify-content: center;
              }
            }
          `}</style>
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay',
            }}
            events={events}
            eventClick={handleEventClick}
            height="auto"
          />
        </div>
      )}
    </div>
  );
}
