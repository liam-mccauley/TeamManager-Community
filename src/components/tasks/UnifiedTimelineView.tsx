'use client';

import React, { useMemo, useState } from 'react';
import { TodayTask } from './TodayTaskCard';
import TimelineTaskModal from './TimelineTaskModal';
import { getTeamIconComponent } from '@/lib/avatar-and-icon-library';
import { formatDuration } from '@/lib/duration';
import {
  Clock,
  Users,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
} from 'lucide-react';

interface UnifiedTimelineViewProps {
  tasks: TodayTask[];
  teams: any[];
  currentTime: Date;
  mode: 'unified' | 'grouped_by_team';
  selectedTeamId?: string;
}

interface EnrichedTask extends TodayTask {
  calculatedStart: Date;
  calculatedEnd: Date;
  teamIcon?: string;
  teamManagerName?: string;
}

interface TaskLane {
  lastEnd: number;
  tasks: EnrichedTask[];
}

export default function UnifiedTimelineView({
  tasks,
  teams,
  currentTime,
  mode,
  selectedTeamId = 'ALL',
}: UnifiedTimelineViewProps) {
  const [selectedTask, setSelectedTask] = useState<EnrichedTask | null>(null);

  // Map team managers and icons for quick lookup
  const teamMetaMap = useMemo(() => {
    const map = new Map<string, { managerName: string; icon: string; name: string }>();
    teams.forEach((tm) => {
      map.set(tm.id, {
        managerName: tm.manager?.name || 'Unassigned',
        icon: tm.icon || 'users',
        name: tm.name || 'Team',
      });
    });
    return map;
  }, [teams]);

  // Enrich each task with calculatedStart, calculatedEnd, teamIcon, and teamManagerName
  const enrichedTasks = useMemo<EnrichedTask[]>(() => {
    return tasks.map((t) => {
      const deadline = new Date(t.dueDate);
      const durationHours = t.estimatedHours && t.estimatedHours > 0 ? t.estimatedHours : 0.5;
      const start = new Date(deadline.getTime() - durationHours * 3600000);

      const teamId = t.team?.id;
      const meta = teamId ? teamMetaMap.get(teamId) : null;

      return {
        ...t,
        calculatedStart: start,
        calculatedEnd: deadline,
        teamIcon: meta?.icon || (t.team as any)?.icon || 'users',
        teamManagerName: meta?.managerName || 'Unassigned',
      };
    });
  }, [tasks, teamMetaMap]);

  // Compute overall timeline bounds snapped to the nearest hour
  const { timelineStart, timelineEnd, totalDurationMs, hourlyTicks } = useMemo(() => {
    if (enrichedTasks.length === 0) {
      const fallbackStart = new Date(currentTime);
      fallbackStart.setHours(7, 0, 0, 0);
      const fallbackEnd = new Date(currentTime);
      fallbackEnd.setHours(19, 0, 0, 0);
      return {
        timelineStart: fallbackStart,
        timelineEnd: fallbackEnd,
        totalDurationMs: fallbackEnd.getTime() - fallbackStart.getTime(),
        hourlyTicks: [],
      };
    }

    let minTimeMs = Math.min(...enrichedTasks.map((t) => t.calculatedStart.getTime()));
    let maxTimeMs = Math.max(...enrichedTasks.map((t) => t.calculatedEnd.getTime()));

    // Expand to include current time if it falls on the same calendar day
    const isSameDay =
      currentTime.getFullYear() === enrichedTasks[0].calculatedEnd.getFullYear() &&
      currentTime.getMonth() === enrichedTasks[0].calculatedEnd.getMonth() &&
      currentTime.getDate() === enrichedTasks[0].calculatedEnd.getDate();

    if (isSameDay) {
      minTimeMs = Math.min(minTimeMs, currentTime.getTime());
      maxTimeMs = Math.max(maxTimeMs, currentTime.getTime());
    }

    // Snap start down to the hour
    const start = new Date(minTimeMs);
    start.setMinutes(0, 0, 0);

    // Snap end up to the next full hour
    const end = new Date(maxTimeMs);
    if (end.getMinutes() > 0 || end.getSeconds() > 0 || end.getMilliseconds() > 0) {
      end.setHours(end.getHours() + 1, 0, 0, 0);
    } else {
      end.setMinutes(0, 0, 0);
    }

    // Safeguard minimum 2 hour span
    if (end.getTime() - start.getTime() < 2 * 3600000) {
      end.setTime(start.getTime() + 2 * 3600000);
    }

    const totalMs = end.getTime() - start.getTime();

    // Generate hourly ticks
    const ticks: Date[] = [];
    const curr = new Date(start);
    while (curr.getTime() <= end.getTime()) {
      ticks.push(new Date(curr));
      curr.setHours(curr.getHours() + 1);
    }

    return {
      timelineStart: start,
      timelineEnd: end,
      totalDurationMs: totalMs,
      hourlyTicks: ticks,
    };
  }, [enrichedTasks, currentTime]);

  // Current time position percentage
  const currentTimePct = useMemo(() => {
    if (totalDurationMs <= 0) return null;
    const pct = ((currentTime.getTime() - timelineStart.getTime()) / totalDurationMs) * 100;
    if (pct < 0 || pct > 100) return null;
    return pct;
  }, [currentTime, timelineStart, totalDurationMs]);

  // Greedy Lane Allocation function
  const packTasksIntoLanes = (taskList: EnrichedTask[]): TaskLane[] => {
    const sorted = [...taskList].sort(
      (a, b) => a.calculatedStart.getTime() - b.calculatedStart.getTime() || a.calculatedEnd.getTime() - b.calculatedEnd.getTime()
    );

    const lanes: TaskLane[] = [];

    sorted.forEach((task) => {
      // Find the first lane where lastEnd is before or equal to this task's start time
      // 60-second visual buffer to avoid touch collisions
      const fittingLane = lanes.find((lane) => lane.lastEnd <= task.calculatedStart.getTime());

      if (fittingLane) {
        fittingLane.tasks.push(task);
        fittingLane.lastEnd = task.calculatedEnd.getTime();
      } else {
        lanes.push({
          lastEnd: task.calculatedEnd.getTime(),
          tasks: [task],
        });
      }
    });

    return lanes;
  };

  // Unified Lanes
  const unifiedLanes = useMemo(() => {
    return packTasksIntoLanes(enrichedTasks);
  }, [enrichedTasks]);

  // Grouped by Team Lanes
  const teamGroupedSwimlanes = useMemo(() => {
    const map = new Map<string, { team: any; tasks: EnrichedTask[] }>();

    teams.forEach((tm) => {
      map.set(tm.id, { team: tm, tasks: [] });
    });

    map.set('UNASSIGNED_TEAM', {
      team: { id: 'UNASSIGNED_TEAM', name: 'General / No Team', icon: 'users' },
      tasks: [],
    });

    enrichedTasks.forEach((t) => {
      const teamId = t.team?.id || 'UNASSIGNED_TEAM';
      if (map.has(teamId)) {
        map.get(teamId)!.tasks.push(t);
      } else {
        map.set(teamId, {
          team: t.team || { id: teamId, name: 'Other Team', icon: 'users' },
          tasks: [t],
        });
      }
    });

    return Array.from(map.values())
      .filter((group) => {
        if (selectedTeamId !== 'ALL' && group.team.id !== selectedTeamId) return false;
        return group.tasks.length > 0;
      })
      .map((group) => {
        return {
          team: group.team,
          tasks: group.tasks,
          lanes: packTasksIntoLanes(group.tasks),
        };
      });
  }, [teams, enrichedTasks, selectedTeamId]);

  // Helper to get status colors for bubbles
  const getTaskBubbleStyle = (task: EnrichedTask) => {
    const isOverdue = task.status !== 'COMPLETE' && currentTime.getTime() > task.calculatedEnd.getTime();

    if (isOverdue) {
      return 'bg-red-500 hover:bg-red-600 text-white border-red-400 dark:border-red-600 shadow-xs shadow-red-500/20';
    }
    if (task.status === 'COMPLETE') {
      return 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-400 dark:border-emerald-600 shadow-xs shadow-emerald-500/20';
    }
    if (task.status === 'IN_PROGRESS') {
      return 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-400 dark:border-indigo-500 shadow-xs shadow-indigo-500/20';
    }
    if (task.status === 'SUPPORT_REQUIRED') {
      return 'bg-amber-500 hover:bg-amber-600 text-white border-amber-400 dark:border-amber-500 shadow-xs shadow-amber-500/20';
    }
    // NOT_STARTED
    return 'bg-slate-500 hover:bg-slate-600 text-white border-slate-400 dark:border-slate-500 shadow-xs';
  };

  // Render a set of lanes on the timeline
  const renderLanes = (lanes: TaskLane[]) => {
    return (
      <div className="space-y-2 py-2">
        {lanes.map((lane, laneIdx) => (
          <div key={laneIdx} className="relative h-9 w-full">
            {lane.tasks.map((task) => {
              const startMs = task.calculatedStart.getTime();
              const endMs = task.calculatedEnd.getTime();
              const leftPct = Math.max(0, ((startMs - timelineStart.getTime()) / totalDurationMs) * 100);
              const durationPct = ((endMs - startMs) / totalDurationMs) * 100;
              // Minimum visual width (at least 2.5% of timeline or 34px)
              const widthPct = Math.max(2.5, durationPct);

              const TeamIcon = getTeamIconComponent(task.teamIcon || 'users');
              const bubbleStyle = getTaskBubbleStyle(task);
              const startStr = task.calculatedStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const endStr = task.calculatedEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const durationHours = task.estimatedHours || 0.5;

              const isOverdue = task.status !== 'COMPLETE' && currentTime.getTime() > task.calculatedEnd.getTime();
              const diffMs = currentTime.getTime() - task.calculatedEnd.getTime();
              const diffMins = Math.round(diffMs / 60000);
              const overdueHours = Math.floor(diffMins / 60);
              const overdueMinutes = diffMins % 60;
              const overdueStr = `Overdue by ${overdueHours > 0 ? `${overdueHours}h ` : ''}${overdueMinutes}m`;

              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedTask(task)}
                  title={`${task.title}\n${task.rolledOverFrom ? `Rolled over from ${new Date(task.rolledOverFrom).toLocaleDateString()}\n` : ''}${isOverdue ? `${overdueStr}\n` : ''}${startStr} - ${endStr} (${formatDuration(durationHours)})\nStatus: ${task.status.replace('_', ' ')}`}
                  className={`absolute top-0 h-9 rounded-xl border px-2.5 flex items-center gap-1.5 cursor-pointer transition-all duration-150 hover:scale-[1.02] hover:z-20 z-10 overflow-hidden ${bubbleStyle}`}
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    minWidth: '40px',
                  }}
                >
                  <TeamIcon className="h-4 w-4 shrink-0 opacity-90" />
                  <span className="truncate text-xs font-semibold text-left select-none">
                    {task.title}
                  </span>
                  {task.rolledOverFrom && (
                    <span className="hidden sm:inline-flex items-center text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/90 dark:bg-amber-950/90 px-1 rounded border border-amber-300/40">
                      Rollover
                    </span>
                  )}
                  {isOverdue && <span className="sr-only">{overdueStr}</span>}
                  <span className="hidden xl:inline-flex items-center gap-1 text-[10px] font-mono opacity-80 whitespace-nowrap ml-auto">
                    <span>{formatDuration(durationHours)}</span>
                    <span>•</span>
                    <span>{startStr}–{endStr}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  // Render the shared time header with hour markers
  const renderTimeHeader = () => {
    return (
      <div className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 py-2.5 px-8 sm:px-10 select-none">
        <div className="relative h-6 w-full">
          {hourlyTicks.map((tick, i) => {
            const pct = ((tick.getTime() - timelineStart.getTime()) / totalDurationMs) * 100;
            const hourLabel = tick.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return (
              <div
                key={i}
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
                style={{ left: `${pct}%` }}
              >
                <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {hourLabel}
                </span>
                <div className="h-1.5 w-0.5 bg-slate-300 dark:bg-slate-700 mt-0.5" />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render background vertical grid lines
  const renderGridLines = () => {
    return (
      <div className="absolute inset-y-0 left-8 sm:left-10 right-8 sm:right-10 pointer-events-none">
        {hourlyTicks.map((tick, i) => {
          const pct = ((tick.getTime() - timelineStart.getTime()) / totalDurationMs) * 100;
          return (
            <div
              key={i}
              className="absolute top-0 bottom-0 w-px border-r border-dashed border-slate-200 dark:border-slate-800/80"
              style={{ left: `${pct}%` }}
            />
          );
        })}
      </div>
    );
  };

  // Render current time vertical line
  const renderCurrentTimeLine = () => {
    if (currentTimePct === null) return null;

    return (
      <div className="absolute inset-y-0 left-8 sm:left-10 right-8 sm:right-10 pointer-events-none z-30">
        <div
          className="absolute top-0 bottom-0 flex flex-col items-center"
          style={{ left: `${currentTimePct}%` }}
        >
          {/* Glow badge at the top */}
          <div className="-translate-x-1/2 -top-1 absolute bg-red-600 text-white font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-full shadow-md flex items-center gap-1 uppercase tracking-wider whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
            NOW {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
          {/* Vertical laser line */}
          <div className="h-full w-0.5 bg-red-500 dark:bg-red-400 shadow-xs shadow-red-500" />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Legend & Navigation Hint */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-white dark:bg-slate-900/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <span className="font-semibold text-slate-500 dark:text-slate-400">Status Legend:</span>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-red-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300 font-medium">Overdue</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300 font-medium">Complete</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-indigo-600 inline-block" />
            <span className="text-slate-700 dark:text-slate-300 font-medium">In Progress</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-amber-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300 font-medium">Support Req.</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-slate-500 inline-block" />
            <span className="text-slate-700 dark:text-slate-300 font-medium">Not Started</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 flex items-center gap-1">
          <Info className="h-3.5 w-3.5 text-indigo-500" />
          Click any task bubble to view details & manager info
        </div>
      </div>

      {mode === 'unified' ? (
        /* ======================================================================= */
        /* Single Unified Timeline View                                            */
        /* ======================================================================= */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                Unified Chronological Target Timeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All scheduled tasks rendered from earliest kickoff ({timelineStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) to final deadline ({timelineEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-1 rounded-xl border border-indigo-200 dark:border-indigo-500/20">
              {enrichedTasks.length} Milestones · {unifiedLanes.length} Active {unifiedLanes.length === 1 ? 'Lane' : 'Lanes'}
            </span>
          </div>

          {/* Timeline Canvas Container with Horizontal Scroll Support */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
            <div className="min-w-[850px] relative">
              {renderTimeHeader()}
              <div className="relative px-8 sm:px-10 py-4 min-h-[140px]">
                {renderGridLines()}
                {renderCurrentTimeLine()}
                {renderLanes(unifiedLanes)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ======================================================================= */
        /* Synchronised Swimlanes Grouped By Team                                  */
        /* ======================================================================= */
        <div className="space-y-6">
          {teamGroupedSwimlanes.map((group) => {
            const teamTotal = group.tasks.length;
            const teamCompleted = group.tasks.filter((t) => t.status === 'COMPLETE').length;
            const teamOverdue = group.tasks.filter((t) => {
              if (t.status === 'COMPLETE') return false;
              return currentTime.getTime() > t.calculatedEnd.getTime();
            }).length;
            const teamAtRisk = group.tasks.filter((t) => {
              if (t.status === 'COMPLETE') return false;
              const diffMs = t.calculatedEnd.getTime() - currentTime.getTime();
              return diffMs >= 0 && Math.round(diffMs / 60000) <= 90;
            }).length;
            const teamPct = teamTotal > 0 ? Math.round((teamCompleted / teamTotal) * 100) : 0;
            const TeamIcon = getTeamIconComponent(group.team.icon || 'users');

            return (
              <div
                key={group.team.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs space-y-4 shadow-xs"
              >
                {/* Team Header & Progress Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20 font-bold">
                      <TeamIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        {group.team.name}
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {teamTotal} {teamTotal === 1 ? 'task' : 'tasks'}
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Manager: <span className="font-semibold text-slate-700 dark:text-slate-300">{group.team.manager?.name || 'Unassigned'}</span> · {teamCompleted} of {teamTotal} completed ({teamPct}%)
                      </p>
                    </div>
                  </div>

                  {/* Summary Badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {teamOverdue > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-red-50 dark:bg-red-950/40 px-2.5 py-1 text-xs font-bold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/50">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {teamOverdue} Overdue
                      </span>
                    )}
                    {teamAtRisk > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 dark:bg-orange-950/40 px-2.5 py-1 text-xs font-semibold text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800/50">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {teamAtRisk} At Risk
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {teamCompleted}/{teamTotal} Done
                    </span>
                  </div>
                </div>

                {/* Team Progress Track */}
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      teamPct === 100
                        ? 'bg-emerald-500'
                        : teamOverdue > 0
                        ? 'bg-linear-to-r from-emerald-500 to-amber-500'
                        : 'bg-indigo-600'
                    }`}
                    style={{ width: `${teamPct}%` }}
                  />
                </div>

                {/* Team Timeline Swimlane Canvas */}
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 mt-3">
                  <div className="min-w-[850px] relative">
                    {renderTimeHeader()}
                    <div className="relative px-8 sm:px-10 py-4 min-h-[90px]">
                      {renderGridLines()}
                      {renderCurrentTimeLine()}
                      {renderLanes(group.lanes)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Details Popover Modal */}
      <TimelineTaskModal
        task={selectedTask}
        isOpen={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        teamManagerName={selectedTask?.teamManagerName}
        currentTime={currentTime}
      />
    </div>
  );
}
