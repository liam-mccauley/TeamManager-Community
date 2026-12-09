/**
 * Productivity report aggregation and Excel workbook export, masking
 * confidential task titles when the viewer lacks permission.
 */
import * as XLSX from 'xlsx';
import { canViewConfidential, PermissionActor, TaskPermissionContext } from './task-permissions';

export interface TaskReportItem {
  id: string;
  title: string;
  isConfidential: boolean;
  team: string;
  category: string;
  assignedTo: string;
  assignedToEmail: string;
  assignedToId: string;
  assignedBy: string;
  assignedById: string;
  status: string;
  priority: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  dueDate: string;
  dueTime: string;
  estimatedHours: number;
  actualHours: number | null;
  durationVarianceMinutes: number | null;
  isCompletedLate: boolean;
  reassignedCount: number;
}

export interface PersonSummaryItem {
  userId: string;
  name: string;
  email: string;
  role: string;
  totalTasks: number;
  completedOnTime: number;
  completedLate: number;
  openTasks: number;
  reassignedCount: number;
  totalEstimatedHours: number;
  totalActualHours: number;
  onTimePercentage: number;
}

export interface ProductivityReportData {
  timeframe: {
    startDate: string;
    endDate: string;
  };
  overview: {
    totalTasks: number;
    completedTasks: number;
    completedOnTime: number;
    completedLate: number;
    onTimeRate: number;
    totalEstimatedHours: number;
    totalActualHours: number;
  };
  tasks: TaskReportItem[];
  persons: PersonSummaryItem[];
}

/**
 * Computes granular task metrics and timeline variance from tasks and their audit logs.
 */
export function computeTaskReportMetrics(
  tasks: any[],
  currentActorOrId: string | PermissionActor
): TaskReportItem[] {
  const actor: PermissionActor | null = typeof currentActorOrId === 'string'
    ? { id: currentActorOrId }
    : (currentActorOrId || null);

  return tasks.map((task) => {
    const isConfidential = Boolean(task.isConfidential);
    const canSeeDetails = canViewConfidential(actor, task as TaskPermissionContext);

    const taskTitle = canSeeDetails ? task.title : 'Confidential Task';
    const auditLogs = Array.isArray(task.auditLogs) ? task.auditLogs : [];

    // 1. Calculate Started At timestamp
    let startedAt: Date | null = null;
    const startLog = auditLogs.find(
      (log: any) =>
        log.action === 'STATUS_CHANGED' &&
        (log.details?.includes('IN_PROGRESS') || log.details?.includes('In Progress'))
    );

    if (startLog) {
      startedAt = new Date(startLog.createdAt);
    } else if (task.status === 'IN_PROGRESS' || task.status === 'COMPLETE') {
      startedAt = new Date(task.createdAt);
    }

    // 2. Calculate Completed At timestamp
    let completedAt: Date | null = null;
    if (task.completedAt) {
      completedAt = new Date(task.completedAt);
    } else if (task.status === 'COMPLETE') {
      const completeLog = auditLogs.find(
        (log: any) =>
          log.action === 'STATUS_CHANGED' &&
          (log.details?.includes('COMPLETE') || log.details?.includes('Complete'))
      );
      completedAt = completeLog ? new Date(completeLog.createdAt) : new Date(task.updatedAt || task.createdAt);
    }

    // 3. Due Date & Target Comparison
    const parsedDueDate = task.dueDate ? new Date(task.dueDate) : null;
    const isTargetDueValid = parsedDueDate && !isNaN(parsedDueDate.getTime());
    const targetDueDate = isTargetDueValid ? parsedDueDate : new Date();

    const dueHours = isTargetDueValid ? String(targetDueDate.getHours()).padStart(2, '0') : '00';
    const dueMins = isTargetDueValid ? String(targetDueDate.getMinutes()).padStart(2, '0') : '00';
    const dueTimeString = `${dueHours}:${dueMins}`;

    let isCompletedLate = false;
    let durationVarianceMinutes: number | null = null;
    let actualHours: number | null = null;

    if (completedAt && isTargetDueValid) {
      // Completed late if completedAt > targetDueDate
      isCompletedLate = completedAt.getTime() > targetDueDate.getTime();
      durationVarianceMinutes = Math.round((completedAt.getTime() - targetDueDate.getTime()) / 60000);

      if (startedAt) {
        const diffMs = Math.max(0, completedAt.getTime() - startedAt.getTime());
        actualHours = Math.round((diffMs / 3600000) * 100) / 100;
      } else {
        actualHours = task.estimatedHours || 0.5;
      }
    } else if (task.status !== 'COMPLETE' && isTargetDueValid) {
      const now = new Date();
      if (now.getTime() > targetDueDate.getTime()) {
        isCompletedLate = true;
        durationVarianceMinutes = Math.round((now.getTime() - targetDueDate.getTime()) / 60000);
      }
    }

    // 4. Reassignment count
    const reassignedCount = auditLogs.filter((log: any) => log.action === 'REASSIGNED').length;

    const createdAtDate = task.createdAt ? new Date(task.createdAt) : new Date();
    const safeCreatedAt = !isNaN(createdAtDate.getTime()) ? createdAtDate.toISOString() : new Date().toISOString();

    return {
      id: task.id,
      title: taskTitle,
      isConfidential,
      team: task.team?.name || 'Unassigned',
      category: task.category?.name || 'General',
      assignedTo: task.assignedTo?.name || 'Unassigned',
      assignedToEmail: task.assignedTo?.email || '',
      assignedToId: task.assignedToId || '',
      assignedBy: task.createdBy?.name || 'System',
      assignedById: task.createdById || '',
      status: task.status,
      priority: task.priority,
      createdAt: safeCreatedAt,
      startedAt: startedAt && !isNaN(startedAt.getTime()) ? startedAt.toISOString() : null,
      completedAt: completedAt && !isNaN(completedAt.getTime()) ? completedAt.toISOString() : null,
      dueDate: isTargetDueValid ? targetDueDate.toISOString() : safeCreatedAt,
      dueTime: dueTimeString,
      estimatedHours: task.estimatedHours || 0.5,
      actualHours,
      durationVarianceMinutes,
      isCompletedLate,
      reassignedCount,
    };
  });
}

/**
 * Aggregates task records by employee into a Person Summary rollup.
 */
export function computePersonSummaries(tasks: TaskReportItem[]): PersonSummaryItem[] {
  const personMap = new Map<string, PersonSummaryItem>();

  for (const t of tasks) {
    const key = t.assignedToId || 'unassigned';
    const existing = personMap.get(key) || {
      userId: key,
      name: t.assignedTo || 'Unassigned',
      email: t.assignedToEmail || '',
      role: 'STAFF',
      totalTasks: 0,
      completedOnTime: 0,
      completedLate: 0,
      openTasks: 0,
      reassignedCount: 0,
      totalEstimatedHours: 0,
      totalActualHours: 0,
      onTimePercentage: 0,
    };

    existing.totalTasks += 1;
    existing.totalEstimatedHours += t.estimatedHours || 0;
    existing.reassignedCount += t.reassignedCount || 0;

    if (t.status === 'COMPLETE') {
      if (t.isCompletedLate) {
        existing.completedLate += 1;
      } else {
        existing.completedOnTime += 1;
      }
      if (t.actualHours !== null) {
        existing.totalActualHours += t.actualHours;
      } else {
        existing.totalActualHours += t.estimatedHours || 0.5;
      }
    } else {
      existing.openTasks += 1;
    }

    personMap.set(key, existing);
  }

  const result: PersonSummaryItem[] = [];
  personMap.forEach((item) => {
    const completedTotal = item.completedOnTime + item.completedLate;
    item.onTimePercentage =
      completedTotal > 0 ? Math.round((item.completedOnTime / completedTotal) * 100) : 0;
    item.totalEstimatedHours = Math.round(item.totalEstimatedHours * 10) / 10;
    item.totalActualHours = Math.round(item.totalActualHours * 10) / 10;
    result.push(item);
  });

  return result.sort((a, b) => b.totalTasks - a.totalTasks);
}

/**
 * Generates a 2-Tab Excel (.xlsx) buffer:
 * - Tab 1: Task Led Productivity
 * - Tab 2: Person Summary
 */
export function generateProductivityExcelBuffer(
  taskItems: TaskReportItem[],
  personSummaries: PersonSummaryItem[]
): Buffer {
  const wb = XLSX.utils.book_new();

  // Tab 1 Format
  const tab1Data = taskItems.map((t) => ({
    'Task ID': t.id.slice(0, 8),
    'Task Title': t.title,
    'Confidential': t.isConfidential ? 'Yes' : 'No',
    'Team': t.team,
    'Category': t.category,
    'Assigned To': t.assignedTo,
    'Assigned By': t.assignedBy,
    'Status': t.status.replace(/_/g, ' '),
    'Priority': t.priority,
    'Created At': t.createdAt ? new Date(t.createdAt).toLocaleString() : '',
    'Started At': t.startedAt ? new Date(t.startedAt).toLocaleString() : 'Not Started',
    'Completed At': t.completedAt ? new Date(t.completedAt).toLocaleString() : 'Open',
    'Target Due Date': t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '',
    'Target Due Time': t.dueTime || '',
    'Est Duration (Hrs)': t.estimatedHours,
    'Actual Duration (Hrs)': t.actualHours !== null ? t.actualHours : '',
    'Completed Late?': t.isCompletedLate ? 'YES (LATE)' : 'No (On Time)',
    'Late/Early Variance (Mins)': t.durationVarianceMinutes !== null ? t.durationVarianceMinutes : '',
    'Reassignments': t.reassignedCount,
  }));

  const ws1 = XLSX.utils.json_to_sheet(tab1Data);
  XLSX.utils.book_append_sheet(wb, ws1, 'TASK Led Productivity');

  // Tab 2 Format
  const tab2Data = personSummaries.map((p) => ({
    'Employee Name': p.name,
    'Email': p.email,
    'Total Tasks Assigned': p.totalTasks,
    'Completed On Time': p.completedOnTime,
    'Completed Late': p.completedLate,
    'Open / In Progress': p.openTasks,
    'On-Time Delivery %': `${p.onTimePercentage}%`,
    'Reassigned Tasks': p.reassignedCount,
    'Total Allocated Time (Hrs)': p.totalEstimatedHours,
    'Total Actual Logged Time (Hrs)': p.totalActualHours,
  }));

  const ws2 = XLSX.utils.json_to_sheet(tab2Data);
  XLSX.utils.book_append_sheet(wb, ws2, 'Person Summary');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
