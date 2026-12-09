'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  HelpCircle,
  Search,
  PlusCircle,
  Eye,
  UserCheck,
  User,
  RotateCw,
  MessageSquare,
  Paperclip,
  Calendar as CalendarIcon,
  BarChart3,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  BookOpen,
  ArrowRight,
  Users,
  Layers,
  X,
  AtSign,
  CheckSquare,
  Trash2,
  Crown,
  Shield,
  Hash,
  Palmtree,
  CalendarCheck,
  AlertTriangle,
  Lock,
  FileSpreadsheet,
  Bell,
  Command,
  SlidersHorizontal,
  Smartphone,
  Maximize2,
  LayoutGrid,
  Award,
} from 'lucide-react';
import Card from '@/components/ui/Card';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import Button from '@/components/ui/Button';

export default function HelpPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'today' | 'leave' | 'channels' | 'admin' | 'workload' | 'reports' | 'calendar' | 'roles' | 'shortcuts' | 'faqs'>('tasks');
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: 'How do Collaborative Tasks (multi-assignee tasks) work?',
      a: 'Collaborative Tasks allow multiple colleagues from any team to work together on a single task. On the Task Detail page, open the "Collaborators" tab and click "Add Collaborator" to assign colleagues using the 2-step team and member selector. Each collaborator can update their individual status (Not Started, In Progress, Waiting, Support Required, Complete).',
    },
    {
      q: 'How does overall task status calculate when multiple collaborators are assigned?',
      a: 'The task status automatically rolls up from individual member statuses: the task is only COMPLETE when 100% of assigned collaborators mark their individual portion as Complete. If ANY collaborator requests SUPPORT_REQUIRED, the overall task immediately flags SUPPORT_REQUIRED. If at least one member is In Progress or Complete while others are pending, the task is marked IN_PROGRESS.',
    },
    {
      q: 'How does workload calculation work for collaborative tasks?',
      a: 'Each assigned collaborator commits the task\'s full estimated duration to their individual weekly and daily capacity, ensuring fair capacity planning across multi-department initiatives.',
    },
    {
      q: 'How do Task Dependencies (prerequisites and blocked by) work?',
      a: 'On any Task Detail page, open the "Dependencies" tab to view prerequisites ("Blocked By") and downstream tasks ("Blocking"). You can click "Add Prerequisite" to link a blocker. Tasks with incomplete prerequisites display a 🔒 Blocked badge across cards and boards. When all prerequisite tasks reach Completed, TeamManager automatically notifies the downstream task assignee.',
    },
    {
      q: 'Can task dependencies cross different teams?',
      a: 'Yes! The 2-step dependency selector allows you to pick any team in your organisation first, and then pick from incomplete tasks within that team. Dependencies between different companies are strictly prevented.',
    },
    {
      q: 'How does privacy work with confidential tasks in dependencies?',
      a: 'Confidential tasks are strictly hidden from the dependency search picker unless you are the allocated assignee. In dependency lists, non-assignees only see the title masked as "Confidential Task" while preserving live status and due date.',
    },
    {
      q: 'What happens if a circular dependency loop is created?',
      a: 'TeamManager enforces a Directed Acyclic Graph (DAG) using cycle detection algorithms. If a proposed dependency would create a loop (direct like A -> B -> A or transitive like A -> B -> C -> A), the system prevents it and displays "Circular dependency detected".',
    },
    {
      q: 'How does Task Status Tracking and notification work?',
      a: 'When creating or editing a task, you can enable "Track Status & Notify User" and select a colleague. Whenever that task transitions between statuses (Not Started, In Progress, Support Required, Completed) via individual or bulk updates, the selected user receives an in-app notification. Self-notifications are automatically suppressed if the watcher updates the task themselves.',
    },
    {
      q: 'How does the Today\'s Plan vs. Actual execution tracker work?',
      a: 'The Today\'s Plan vs Actual screen (/tasks/today) continuously monitors all tasks scheduled for the current date across every team. It evaluates each task against its target due time (e.g. 14:00) and the live system clock, calculating real-time variance (Done On Time, Done Late, Overdue, or At Risk).',
    },
    {
      q: 'What triggers the "At Risk (<90m)" status on today\'s tasks?',
      a: 'When an incomplete task has a target due time occurring within the next 90 minutes from the current system time, TeamManager automatically elevates it with an orange "Due in Xm (At Risk)" badge to prevent missed operational deadlines.',
    },
    {
      q: 'How do I switch between the team-grouped view and unified timeline view?',
      a: 'On the Today\'s Plan vs Actual page, use the top-right view switcher buttons: "Group by Team" organises tasks by department with individual team progress bars, while "Unified Timeline" arranges all milestones chronologically from morning to evening.',
    },
    {
      q: 'How do I schedule annual leave or out of office?',
      a: 'Navigate to your Profile page (/profile) and scroll down to the "Annual Leave & Out of Office" card. Select your Leave From and Leave To dates, add an optional reason (e.g. Vacation, Medical Leave), and TeamManager will instantly check if you have any active tasks due during that period.',
    },
    {
      q: 'What happens to my tasks when I go on annual leave?',
      a: 'When scheduling leave, TeamManager automatically detects all incomplete tasks due within your leave window. You can select specific tasks (or click "Select All"), choose an eligible colleague from your team, and click "Save Leave & Reassign Selected Tasks" to transfer coverage immediately.',
    },
    {
      q: 'What is the Leave Conflict Warning and how does it work?',
      a: 'When creating, editing, or reassigning a task, if the chosen assignee is scheduled on annual leave during the task\'s due date, TeamManager displays an amber "Annual Leave Conflict Notice" banner showing their leave dates and reason, helping prevent unassigned deadline bottlenecks.',
    },
    {
      q: 'Can managers schedule leave on behalf of a team member?',
      a: 'Yes. Team Managers and Company Admins can open the Member Drill-Down view (/dashboard/member/[id]), see the member\'s current leave badge, and click "Set Member Leave" to schedule leave dates and bulk-reassign their conflicting workload.',
    },
    {
      q: 'Who can create and assign tasks?',
      a: 'Managers, Company Admins, and Super Admins can assign tasks to any team member across their organisation. Staff members can create tasks for themselves or their immediate team, depending on role permissions set by the administrator.',
    },
    {
      q: 'How does the Task Reassignment audit trail work?',
      a: 'Whenever a task is reassigned from one team member to another, TeamManager automatically records the previous assignee, new assignee, the user who triggered the reassignment, a timestamp, and an optional reason note in the task\'s Audit History tab.',
    },
    {
      q: 'How do Team Channels work?',
      a: 'The Channels section functions like a dedicated team Slack / Teams chat. Users automatically see channels for all teams they are members or managers of. You can discuss operations, @mention team members to send them notifications, and link tasks with interactive badges.',
    },
    {
      q: 'Why do I only see certain channels in the Channels tab?',
      a: 'Channels are strictly scoped to your team memberships. If you belong to two teams (e.g. Warehouse Ops and Logistics), only those two team channels appear in your sidebar. Non-members cannot view or post in teams they are not assigned to.',
    },
    {
      q: 'How do @mentions and #task links work in chat?',
      a: 'When typing in a channel, typing @ brings up a live autocomplete list of team members and tasks. You can also click the "@ Mention Member" or "# Link Task" buttons. Mentioning a member sends them an in-app notification with a direct link to the channel discussion.',
    },
    {
      q: 'Why can I only assign tasks to certain members?',
      a: 'When creating or reassigning a task, you select the Operations Team first. TeamManager dynamically filters the Assignee list to only members and managers of that team, preventing accidental task assignment across team boundaries.',
    },
    {
      q: 'Who can create teams and manage team membership?',
      a: 'Only Company Admins and Super Admins have permission to create, rename, or delete operations teams and designate team managers. Managers have access to add and remove team members from existing rosters, but cannot create or delete teams.',
    },
    {
      q: 'How does Company Admin user removal work?',
      a: 'Company Admins can permanently remove users from the Admin Users page. When a user is removed, TeamManager automatically clears subordinate reporting chains, unassigns manager roles, removes team memberships, and cleans up the company membership record.',
    },
    {
      q: 'How do recurring tasks work and can I edit their frequency?',
      a: 'When configuring a task with a recurrence rule (Daily Mon-Fri, Daily 7 Days, Weekly, Monthly), TeamManager automatically spawns future instances as prior instances are completed. You can edit the repeat frequency of any task at any time from the Task Details screen (click "Edit Details"). Changing the frequency on a task instance updates the entire recurring series so all future instances adopt the new schedule, and setting it to "None" stops future recurrences.',
    },
    {
      q: 'Why don\'t I see completed tasks in My Tasks or Team Tasks by default?',
      a: 'By default, both My Tasks and Team Tasks filter out completed tasks to keep your active queue clean and focused. In the filter toolbar, you can check the "Complete" status checkbox at any time to view finished tasks, or customise any combination of statuses (Not Started, In Progress, Support Required, Complete).',
    },
    {
      q: 'How does the "Due Today" timeframe and overdue items inclusion work?',
      a: 'Both My Tasks and Team Tasks default to the "Due Today" timeframe. In addition to tasks scheduled for the current date, this view automatically pulls in any incomplete overdue tasks from past dates so urgent pending items are never missed. Completed past tasks remain hidden unless you switch to "All Dates" or "Custom Range".',
    },
    {
      q: 'How do I filter tasks by a custom date range using the calendar picker?',
      a: 'In the Due Date section of the filter bar on My Tasks or Team Tasks, click "Custom Range". Two interactive calendar inputs ("From:" and "To:") will appear, allowing you to select exact start and end dates from the calendar to inspect tasks due within that specific window.',
    },
    {
      q: 'How does the Kanban Board view respond to status filters?',
      a: 'The Board view on both My Tasks and Team Tasks dynamically renders only the status columns you have checked in the filter toolbar. With completed tasks hidden by default, 3 columns appear (Not Started, In Progress, Support Required). Checking or unchecking status boxes dynamically adapts the grid layout across 1, 2, 3, or 4 columns.',
    },
    {
      q: 'How does the Operations Calendar scope switcher and timeline work?',
      a: 'The Operations Calendar defaults to "My Tasks" (showing your assigned workload) and your preferred team. You can toggle the top scope button to "Entire Team" to view all tasks across the selected department. Each calendar event calculates its duration backwards from the due date (start = due date - estimated duration), visually mapping the active working window leading up to your deadline.',
    },
    {
      q: 'How do I input and view task duration?',
      a: 'Task duration is configured and displayed in friendly minutes (e.g. 15m, 30m, 45m, 60m, 90m, 120m, or custom minute values). Across task cards, tables, drill-downs, and detail views, durations automatically format into clean readable units (such as 30m, 1h, or 1h 30m).',
    },
    {
      q: 'How do Display Density Modes (Comfortable vs Compact) work?',
      a: 'TeamManager supports two information density modes: Comfortable (the default, touch-friendly mode with spacious padding and py-3 to py-4 row heights) and Compact Mode (condensed padding, py-1.5 row heights, and scaled-down badges/avatars for maximising data on screen). You can toggle density in the top Header accessibility menu, Command Palette (⌘K), or in Profile & Settings (/profile).',
    },
    {
      q: 'What accessibility view modes are supported in TeamManager?',
      a: 'TeamManager provides 4 dedicated accessibility and sensory modes: (1) High Contrast Mode (WCAG 2.2 AAA compliant with >=7:1 contrast, solid 2px borders, pure blacks/whites, and transparent blur removal), (2) Dyslexia-Friendly Typography (applies the Atkinson Hyperlegible typeface with relaxed line spacing and generous character tracking), (3) Reduced Motion Mode (eliminates page transitions, modal slides, drawer animations, and background effects), and (4) Density Modes. Preferences persist across devices and are applied before first paint with zero flicker.',
    },
    {
      q: 'Does TeamManager remember my selected team across pages?',
      a: 'Yes. When you choose a team on the Team Overview or Operations Calendar page, TeamManager automatically saves your selection in browser storage, so your preferred team remains selected whenever you return.',
    },
    {
      q: 'How do I set a task\'s Due Time and Weekly Recurrence Day?',
      a: 'When creating a task via the "+ New Task" modal, you can specify both the Due Date and Due Time (which defaults conveniently to the closest future hour). If you select "Weekly" recurrence, a "Recur On Day" dropdown appears allowing you to specify a particular weekday (e.g., Every Monday, Every Wednesday) or recur on the same day as the Due Date.',
    },
    {
      q: 'How do Admins edit user roles and shift times?',
      a: 'Company Admins and Super Admins can navigate to Admin Tools > User Management (/admin/users) and click the "Edit" button next to any user. In the Edit User modal, admins can adjust user roles (Staff Member, Manager, Company Admin), shift start/end times, and weekly hours. Only admins can assign Company Admin privileges, and users cannot modify their own roles.',
    },
    {
      q: 'How does team scoping and management hierarchy work across tasks and teams?',
      a: 'TeamManager enforces a Manager-led Management Hierarchy cascade across operational views (/tasks, /team, and /calendar). If you manage a team, you automatically inherit visibility into the teams that your team members manage, cascading downward recursively. Regular team members only see their direct teams, while chat channels (/channels) remain strictly restricted to direct team memberships. On the Tasks page (/tasks), the employee filter lists colleagues alphabetically (A–Z) and dynamically scopes to the selected team, auto-resetting to "All Assignees" if you switch teams. When viewing "All Tasks", the task list is scoped to tasks belonging to teams in your management hierarchy plus any tasks assigned directly to you.',
    },
    {
      q: 'Can Managers change employee shift times?',
      a: 'Yes! Managers can update shift start/end times and weekly hours for their team members either directly from the Team Overview page (/team) by clicking "Edit Shift" on any member card, or from the Member Drill-Down view (/dashboard/member/[id]).',
    },
    {
      q: 'How does the Daily Capacity day-of-week breakdown work?',
      a: 'On the Team Overview page (/team), the Day of Week selector bar (All Week, Mon, Tue, Wed, Thu, Fri, Sat, Sun) allows you to inspect capacity by specific day. Tasks are strictly isolated to the selected calendar day within the active week window—tasks scheduled for future weeks or months never leak into the current week\'s daily capacity.',
    },
    {
      q: 'How do Confidential Tasks work and who can view or unmask them?',
      a: 'When creating or editing a task, authorised users can check "Mark as Confidential". The task name and notes will be masked as "Confidential Task" from colleagues who are not assigned to it. Who can view confidential tasks? The assigned colleague, task collaborators, the Manager of that specific team (task.team.managerId), Company Admins, and Super Admins. Who can mark tasks confidential? Users on the Confidential Tasks Whitelist, Managers, and Admins. What if an employee is assigned a confidential task? Even without whitelist permissions, the current assignee can unmark their own confidential task to make it visible to their team.',
    },
    {
      q: 'How does Task Reallocation and handing tasks back to the team pool work?',
      a: 'Users holding the Task Reallocation Whitelist permission, Managers of that team, and Company Admins can reassign tasks to any colleague within their visible teams. If a staff member without reallocation permission is unable to complete a task assigned to them, they can click "Return to Team Pool" on the Task Details page. This unassigns the task back to the team pool (leaving it unallocated) so their team manager can triage and reassign it, while preventing unauthorised lateral reassignment to other colleagues.',
    },
    {
      q: 'How do User Management and Privilege Whitelists work?',
      a: 'In Admin Tools > User Management (/admin/users), the directory lists all organisation members in strictly alphabetical order (A–Z). Adding new users uses a clean, fast onboarding form (Name, Google Email, Initial Role, Shift). Dedicated tabs at the top manage privilege cohorts: "Company Admins" (promotes users to administrator), "Confidential Tasks" (grants confidential task access), and "Task Reallocation" (authorises task transfers). Each tab features an "Add to Whitelist" or "Add Admin" button with an interactive search box to find and grant access to existing directory members with 1 click. Inherent privileges (held automatically by Managers and Admins) are clearly distinguished with "Inherited" badges, while explicitly granted staff members display "Direct Whitelist" badges and can be revoked with 1 click.',
    },
    {
      q: 'How does the Productivity Reporting Suite work?',
      a: 'Navigate to Reports (/reports) from the main menu. Managers and Admins can select any date range (Today, This Week, This Month, Last Month, or Custom) and filter by team or employee. Tab 1 displays task-led execution with start/completion times and red late badges, while Tab 2 displays a person summary comparing total tasks, on-time rates, and actual vs estimated duration. Click "Download Excel (.xlsx)" to export the two-tab spreadsheet.',
    },
    {
      q: 'Can individual staff members view their own productivity metrics?',
      a: 'Yes! When a staff member visits Reports (/reports) or clicks "View My Productivity" from their Profile page, the dashboard is automatically scoped to their personal performance history. Staff can select custom date ranges to see their total assigned tasks, on-time completion percentage, and download personal Excel summaries.',
    },
    {
      q: 'How does Workload Tracking calculate capacity?',
      a: 'The Workload Engine separates Weekly Allocated Hours from Total Backlog. Weekly capacity evaluates tasks scheduled within the current week window (plus recurring commitments projected for this week) against contracted weekly hours (hoursPerWeek). Long-term commitments due in future weeks are tracked as total backlog and do not falsely inflate current weekly utilisation. Workload bars reflect green (healthy capacity < 70%), amber (moderate load 70-95%), and red (overloaded > 95%).',
    },
    {
      q: 'How does the Lunch Time & Break Policy feature work?',
      a: 'Admins can configure standard organisation break times in Admin Tools > Company Settings (/admin/company), specifying the default break duration (e.g. 30m, 45m, 60m) and whether lunch breaks are paid or unpaid. Updating this syncs to all company members. Managers and Admins can also customise break durations for individual team members in the "Edit Shift" modal on the Team Overview or Member Drill-Down pages. Daily working capacity automatically subtracts the lunch break from shift duration (e.g., 09:00–17:00 with a 60m lunch yields 7.0h available task capacity), preventing over-allocation without adding rigid calendar blocks to daily schedules.',
    },
    {
      q: 'How do unallocated team tasks and the manager triage queue work?',
      a: 'When creating a task, you can check "Submit to Team (Leave unallocated for Team Manager to assign)". This submits the task directly to the chosen team without assigning an individual employee. TeamManager dispatches an immediate notification to the team manager, displays the pending item in the Team Overview alert banner, and provides a 1-click "Allocate" dropdown for the manager to review and assign to an eligible colleague.',
    },
    {
      q: 'How does workload capacity work for users in multiple teams?',
      a: 'When an employee belongs to more than one operations team, their capacity is calculated across all active tasks. On the Team Overview page (/team), member cards display their total allocated hours across the company alongside an exact breakdown of hours for this team versus other teams. In task lists and Kanban boards, tasks originating from other teams display an origin badge (e.g. [Fleet Maintenance]) so managers immediately recognise external commitments.',
    },
    {
      q: 'What happens when a task is moved to Support Required?',
      a: 'When an individual task\'s status transitions to "Support Required", TeamManager immediately triggers an automated escalation. An eye-catching Support Alert card is posted into the team\'s operational channel (/channels) with the task title, link, priority, assignee, due date, and reporting colleague. Concurrently, an in-app and email notification is dispatched directly to the Team Manager so blockers can be triaged without delay.',
    },
    {
      q: 'How do dependencies work with recurring tasks?',
      a: 'When recurring tasks are linked as dependencies, newly spawned instances automatically inherit the relationship. If recurring Task B depends on recurring Task A, each time a new instance of Task B spawns, it automatically links to the active instance of Task A. Thanks to TeamManager\'s bidirectional hook, regardless of whether Task A or Task B completes first, their newly spawned instances automatically locate and link to each other. In addition, if a recurring task depends on an incomplete one-off task, the blocker is preserved across new cycles until that one-off task is completed.',
    },
    {
      q: 'How does click-to-filter on member workload cards work on Team Overview?',
      a: 'On the Team Overview page (/team), the Member Workload & Daily Capacity section is positioned prominently at the top directly below the summary KPI cards. Clicking any member\'s workload card or avatar filters the Team Tasks section below to show only their assigned tasks and smoothly scrolls down to the list. The selected member is visually highlighted with an indigo focus ring and a "Viewing Tasks" badge. Clicking the member a second time or clicking the inline "✕ Clear filter" badge restores the full team list.',
    },
    {
      q: 'How do modern Kanban task cards prevent overflow and display metadata?',
      a: 'Kanban task cards use a clean layout designed to prevent horizontal overflow in narrow columns: the Priority badge and indicators (Blocked, Dependencies, Collaborators) sit in a top meta bar, freeing the Task Title to span full width below. The card footer displays both the Due Date and Due Time (e.g. 20 Aug 17:00), estimated duration, the assignee\'s Avatar (with a full-name tooltip on hover), and compact 1-click status advance and dropdown buttons. In addition, board columns enforce a minimum width (270px) with smooth horizontal scrolling on smaller viewports.',
    },
    {
      q: 'What is the difference between Tasks and Today\'s Plan vs. Actual?',
      a: 'Tasks (/tasks) provides the complete organisational backlog and flexible Kanban board across all calendar dates, supporting multi-assignee collaborative tasks, dependency linking, and custom date range filters. In contrast, Today\'s Plan vs. Actual (/tasks/today) is an operational execution tracker strictly focused on the current shift, featuring real-time countdowns, target due time cutoffs, plan vs. actual duration variance (Done On Time, Done Late), and immediate at-risk/overdue escalation.',
    },
    {
      q: 'How does the Company Operations Rollup work and why are some teams marked "Rollup Only"?',
      a: 'The Company Operations Rollup (accessible via "★ All Teams (Company Rollup)" in the team selector or /team?all=true) provides executive, organisation-wide visibility across all teams. It aggregates company-wide KPIs (total teams, active tasks, overdue counts, support requests, company capacity), team-level utilisation bars, member breakdowns, and quick status filters (All Teams, Has Overdue, Needs Support). The "View Team Board" action button allows users to jump directly into that specific team\'s operational board. However, if an administrator or manager has company-wide visibility into stats but is not a member or hierarchical manager of an individual team, "View Team Board" is locked and marked "Rollup Only" with a tooltip explaining access is restricted.',
    },
    {
      q: 'How do I use the Spotlight Command Palette (Cmd+K / Ctrl+K)?',
      a: 'Press ⌘K on macOS or Ctrl+K on Windows/Linux from anywhere in the application (or click the "⌘K Quick Search" button in the top header). The Command Palette allows instant search across quick actions (New Task, Toggle Theme, My Profile, Switch Company), direct navigation routes with role permissions, and entities (tasks and colleagues). Use ↑/↓ to highlight, Enter to execute or navigate, and Esc to dismiss.',
    },
    {
      q: 'How do I collapse the Sidebar to gain more widescreen workspace (Cmd+B)?',
      a: 'Press ⌘B on macOS or Ctrl+B on Windows/Linux (or click the rail collapse icon at the bottom of the sidebar). This smoothly collapses the navigation sidebar from 256px down to a compact 64px icon rail, giving you an extra ~192px of horizontal screen width for dense operational views such as the Kanban board, Today\'s Plan vs Actual, and Calendar.',
    },
    {
      q: 'Does TeamManager remember if I prefer List view or Board view?',
      a: 'Yes. On both My Tasks and Team Overview, TeamManager automatically saves your selected view mode (List vs. Board) in browser storage. Whenever you reload or return to the page, your preferred view is loaded automatically.',
    },
    {
      q: 'How do Faceted Filter Pills and Floating Bulk Actions work?',
      a: 'Filters now display as interactive Linear-style pill chips with active selection badges and 1-click clear (✕) buttons. You can press the / shortcut key to instantly focus the filter bar. When viewing task lists, selecting multiple task checkboxes summons a spring-animated Floating Batch Bar pinned to the bottom of the screen, allowing you to update status across all selected items with a single click.',
    },
    {
      q: 'How do mobile Bottom Action Sheets work on phones and tablets?',
      a: 'On mobile viewports (< 768px), dropdown selectors automatically transform from standard menus into touch-friendly iOS/Android-style Bottom Action Sheets. They feature 44px minimum touch targets, drag handles, and frosted backdrops, making single-handed mobile operation fast and preventing mis-clicks.',
    },
    {
      q: 'How does Widescreen & Ultrawide Display Mode work on monitors?',
      a: 'Operational views (Today\'s Plan vs Actual, Team Board, Tasks, and Calendar) automatically expand to full width to take advantage of high-resolution ultrawide and multi-monitor displays with dense 2xl grid layouts (up to 4 columns). You can also toggle between contained (max-w-7xl) and full-width canvas anytime using the Widescreen Toggle icon in the top header.',
    },
    {
      q: 'How do data tables adapt on mobile devices (< 640px)?',
      a: 'On viewports below 640px, dense data tables on Tasks, Reports, and Admin Users automatically convert into mobile-first card lists. Cards display full task badges, assignee details, progress meters, and bulk action checkboxes without horizontal table scrolling.',
    },
    {
      q: 'How do I edit Shift Hours and Lunch Break durations for staff?',
      a: 'Managers and Admins can open the dedicated Shift Editor Modal from the Member Drill-Down view (/member/[id]), Team Overview, or Admin Users. Adjust work start/end times and lunch minutes with live weekly capacity calculation and instant validation feedback.',
    },
    {
      q: 'How does the System Auto Dark/Light theme work?',
      a: 'In addition to manual Light and Dark options, TeamManager offers a "System" theme mode. When selected, the application automatically matches your operating system preference (prefers-color-scheme) and updates instantly whenever your system theme shifts between day and night.',
    },
    {
      q: 'How are task durations and team utilisation hours displayed?',
      a: 'TeamManager formats task durations in clear, human-friendly units (e.g. "20m", "1h", "1h 30m") across all Kanban cards, task drawers, and member lists, avoiding unreadable fractional hours like "0.333333333h". Team and person utilisation metrics are formatted to clean 1-decimal numbers (e.g. "27.5h / 40h (69%)"), with rich hover tooltips on capacity progress meters and badges showing full dual breakdowns (e.g. "Allocated: 27.3h (27h 20m) of 40h").',
    },
    {
      q: 'How does Configurable Skills and the Smart Assignee Suggester work?',
      a: 'Company Admins can configure company-wide skills and certifications in Admin Tools > Skills Management (/admin/skills). Staff members can have skills assigned to them in User Management (/admin/users) or directly via the "Skills" badge on the Team Overview page (/team). When creating or editing tasks, creators can tag required skills; TeamManager\'s Smart Assignee Suggester automatically ranks team members under "⭐ Recommended Candidates" based on 100% skill match, remaining weekly capacity, and leave availability.',
    },
  ];

  const GUIDE_TOPICS = [
    {
      id: 'create-task',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'How to Create a Task',
      description: 'Scoping, schedules, priorities, target due times, recurrence engine, and confidential task controls.',
      icon: PlusCircle,
    },
    {
      id: 'view-tasks',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'Viewing & Filtering Tasks',
      description: 'Switch between List and Kanban views, filter by team, status, priority, due date range, and quick search.',
      icon: Eye,
    },
    {
      id: 'assign-tasks',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'Assigning & Reassigning Tasks',
      description: 'Two-step member picker, Smart Assignee Suggester with skill matching, audit trail log, and unallocated triage queue.',
      icon: UserCheck,
    },
    {
      id: 'kanban-layout',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'Modern Kanban Card Layout & Overflow Prevention',
      description: 'Compact card design, multi-line title wrapping, tags, due date badges, and avatar chips.',
      icon: LayoutGrid,
    },
    {
      id: 'faceted-filters',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'Faceted Filter Pills & Keyboard Focus (/)',
      description: 'Fast faceted filtering with interactive pills, quick clear actions, and / hotkey to focus search.',
      icon: SlidersHorizontal,
    },
    {
      id: 'batch-dock',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: 'Floating Batch Dock & Bulk Triage',
      description: 'Select multiple tasks with checkboxes to bulk update statuses (Complete, In Progress, Support Required).',
      icon: Layers,
    },
    {
      id: 'tasks-vs-today',
      tabId: 'tasks' as const,
      tabLabel: 'Task Management Guide',
      title: "Tasks Backlog vs. Today's Plan",
      description: "Understand the operational distinction between backlog planning and today's execution monitoring.",
      icon: Clock,
    },
    {
      id: 'today-plan',
      tabId: 'today' as const,
      tabLabel: "Today's Plan vs Actual",
      title: "Today's Plan vs Actual Execution Tracker",
      description: 'Real-time timeline and tracker showing Done On Time, Done Late, Overdue, and live variance vs system clock.',
      icon: Clock,
    },
    {
      id: 'at-risk',
      tabId: 'today' as const,
      tabLabel: "Today's Plan vs Actual",
      title: 'At Risk (<90m) Early Deadlines',
      description: 'Automatic warning badges when incomplete tasks are within 90 minutes of target due time.',
      icon: AlertTriangle,
    },
    {
      id: 'overdue-rollover',
      tabId: 'today' as const,
      tabLabel: "Today's Plan vs Actual",
      title: 'Overdue Rollover & Next-Day Allocation',
      description: 'One-click banner to roll over uncompleted yesterday tasks into today with updated scheduling.',
      icon: RotateCw,
    },
    {
      id: 'leave-management',
      tabId: 'leave' as const,
      tabLabel: 'Annual Leave & Coverage',
      title: 'Annual Leave & Out of Office Management',
      description: 'Self-service holiday booking, manager approval workflows, and calendar synchronisation.',
      icon: Palmtree,
    },
    {
      id: 'bulk-reallocation',
      tabId: 'leave' as const,
      tabLabel: 'Annual Leave & Coverage',
      title: 'Bulk Task Reallocation',
      description: 'Reassign all pending tasks from a colleague on leave to available team members in one step.',
      icon: Users,
    },
    {
      id: 'leave-conflict',
      tabId: 'leave' as const,
      tabLabel: 'Annual Leave & Coverage',
      title: 'Real-Time Conflict Warning',
      description: 'Automated warnings and badges when assigning or scheduling tasks during booked annual leave.',
      icon: AlertCircle,
    },
    {
      id: 'team-channels',
      tabId: 'channels' as const,
      tabLabel: 'Team Channels & Chat',
      title: 'Team Channels & Real-Time Chat',
      description: 'Departmental chat channels, threaded messaging, file attachments, and message reactions.',
      icon: MessageSquare,
    },
    {
      id: 'admin-controls',
      tabId: 'admin' as const,
      tabLabel: 'Company Admin Controls',
      title: 'Company Admin Controls & Tenant Settings',
      description: 'Manage users, teams, company profile, branding, and organisation-wide security settings.',
      icon: Shield,
    },
    {
      id: 'skills-management',
      tabId: 'admin' as const,
      tabLabel: 'Company Admin Controls',
      title: 'Skills & Qualifications Management',
      description: 'Define company skill catalogue, assign qualifications to staff, and enable smart task recommendations.',
      icon: Award,
    },
    {
      id: 'shift-editor',
      tabId: 'admin' as const,
      tabLabel: 'Company Admin Controls',
      title: 'Dedicated Shift & Break Editor',
      description: 'Configure standard daily working hours and unpaid lunch break durations for accurate capacity calculation.',
      icon: Clock,
    },
    {
      id: 'workload-capacity',
      tabId: 'workload' as const,
      tabLabel: 'Workload & Capacity',
      title: 'Workload & Capacity Planning',
      description: 'Visual progress rings and capacity meters calculating remaining weekly availability minus lunch breaks.',
      icon: BarChart3,
    },
    {
      id: 'multi-team-workload',
      tabId: 'workload' as const,
      tabLabel: 'Workload & Capacity',
      title: 'Multi-Team Workload & Cross-Team Capacity',
      description: 'Accurate aggregation for cross-departmental staff active across multiple company teams.',
      icon: Users,
    },
    {
      id: 'company-rollup',
      tabId: 'workload' as const,
      tabLabel: 'Workload & Capacity',
      title: 'Company Operations Rollup & Cross-Team Visibility',
      description: 'Executive overview aggregating organisation-wide utilisation and team performance.',
      icon: Layers,
    },
    {
      id: 'productivity-reports',
      tabId: 'reports' as const,
      tabLabel: 'Productivity & Reports',
      title: 'Productivity & Operational Reports',
      description: 'Team completion velocity, workload distribution charts, and CSV/Excel export functionality.',
      icon: FileSpreadsheet,
    },
    {
      id: 'calendar-schedules',
      tabId: 'calendar' as const,
      tabLabel: 'Calendar & Schedules',
      title: 'Calendar & Schedules View',
      description: 'Visual monthly and weekly calendar board, synchronised due dates, and subscribeable iCal feeds.',
      icon: CalendarIcon,
    },
    {
      id: 'roles-permissions',
      tabId: 'roles' as const,
      tabLabel: 'Roles & Permissions',
      title: 'Roles & Permissions Matrix',
      description: 'Detailed permission breakdown across Super Admin, Company Admin, Team Manager, and Team Member roles.',
      icon: ShieldCheck,
    },
    {
      id: 'keyboard-shortcuts',
      tabId: 'shortcuts' as const,
      tabLabel: 'Shortcuts & Power Tools',
      title: 'Keyboard Shortcuts & Power Tools Guide',
      description: 'Spotlight Command Palette (⌘K), Sidebar Rail Toggle (⌘B), / Filter Focus, and Slide-Over Task Drawer.',
      icon: Sparkles,
    },
  ];

  const isSearching = searchQuery.trim().length > 0;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingGuides = isSearching
    ? GUIDE_TOPICS.filter(
        (g) =>
          g.title.toLowerCase().includes(normalizedQuery) ||
          g.description.toLowerCase().includes(normalizedQuery) ||
          g.tabLabel.toLowerCase().includes(normalizedQuery)
      )
    : [];

  const filteredFaqs = faqs.filter(
    (faq) =>
      faq.q.toLowerCase().includes(normalizedQuery) ||
      faq.a.toLowerCase().includes(normalizedQuery)
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-800 p-8 sm:p-10 text-white shadow-xl">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold text-indigo-100 mb-4 border border-white/15">
            <BookOpen className="w-3.5 h-3.5" />
            Knowledge Base & User Documentation
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            How can we help you today?
          </h1>
          <p className="mt-3 text-indigo-100 text-sm sm:text-base leading-relaxed">
            Learn how to create and assign tasks, manage annual leave and task reallocation, chat in team channels, track capacity, and configure organisation settings.
          </p>

          {/* Search Input */}
          <div className="mt-6 relative max-w-lg">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search guides, leave management, task workflows, FAQs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-10 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-400 text-sm font-medium shadow-md focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Decorative background shape */}
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
      </div>

      {/* Quick Topic Switcher Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'tasks', label: 'Task Management Guide', icon: CheckSquare },
          { id: 'today', label: "Today's Plan vs Actual", icon: Clock },
          { id: 'leave', label: 'Annual Leave & Coverage', icon: Palmtree },
          { id: 'channels', label: 'Team Channels & Chat', icon: MessageSquare },
          { id: 'admin', label: 'Company Admin Controls', icon: Shield },
          { id: 'workload', label: 'Workload & Capacity', icon: BarChart3 },
          { id: 'reports', label: 'Productivity & Reports', icon: FileSpreadsheet },
          { id: 'calendar', label: 'Calendar & Schedules', icon: CalendarIcon },
          { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
          { id: 'shortcuts', label: 'Shortcuts & Power Tools', icon: Sparkles },
          { id: 'faqs', label: 'Frequently Asked Questions', icon: HelpCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as any);
                if (searchQuery) setSearchQuery('');
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer ${
                isActive && !isSearching
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MAIN CONTENT / SEARCH RESULTS */}
      {isSearching ? (
        <div className="space-y-8 animate-in fade-in duration-200" data-testid="search-results-view">
          {/* Search Summary Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider mb-1">
                Search Results
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Results for &ldquo;{searchQuery}&rdquo;
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Found {matchingGuides.length} documentation {matchingGuides.length === 1 ? 'guide' : 'guides'} and {filteredFaqs.length} FAQ {filteredFaqs.length === 1 ? 'answer' : 'answers'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear Search
            </button>
          </div>

          {matchingGuides.length === 0 && filteredFaqs.length === 0 ? (
            <Card className="p-12 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <Search className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">No matching results</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  No matching questions or guides found for &ldquo;{searchQuery}&rdquo;. Try a different search term or browse the tabs above.
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setSearchQuery('')}>
                Clear search
              </Button>
            </Card>
          ) : (
            <>
              {/* Matching Guides */}
              {matchingGuides.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Documentation Guides ({matchingGuides.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {matchingGuides.map((guide) => {
                      const Icon = guide.icon || BookOpen;
                      return (
                        <div
                          key={guide.id}
                          className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs hover:border-indigo-500/50 hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900/50">
                                {guide.tabLabel}
                              </span>
                              <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {guide.title}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                              {guide.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab(guide.tabId);
                              setSearchQuery('');
                            }}
                            className="inline-flex items-center text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 pt-1 group cursor-pointer"
                          >
                            <span>Open guide section</span>
                            <ArrowRight className="w-3 h-3 ml-1 group-hover:translate-x-1 transition-transform" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Matching FAQs */}
              {filteredFaqs.length > 0 && (
                <div className="space-y-4 pt-2">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Matching Frequently Asked Questions ({filteredFaqs.length})
                    </h3>
                  </div>
                  <div className="space-y-3">
                    {filteredFaqs.map((faq, index) => {
                      const isExpanded = expandedFaq === index;
                      return (
                        <div
                          key={index}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden shadow-xs transition-all"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedFaq(isExpanded ? null : index)}
                            className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 font-bold text-sm text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                          >
                            <span>{faq.q}</span>
                            {isExpanded ? (
                              <ChevronDown className="w-5 h-5 text-indigo-500 shrink-0" />
                            ) : (
                              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                            )}
                          </button>
                          {isExpanded && (
                            <div className="p-4 sm:p-5 pt-0 text-xs sm:text-sm text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/60 mt-1 leading-relaxed bg-slate-50/50 dark:bg-slate-950/20">
                              {faq.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {/* 1. TASK MANAGEMENT GUIDE */}
      {activeTab === 'tasks' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <a
              href="#create-task"
              className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-indigo-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">1. Creating Tasks</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Scoping, schedules & times</p>
                </div>
              </div>
              <span className="inline-flex items-center text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-4 group-hover:translate-x-1 transition-transform">
                Read section <ArrowRight className="w-3 h-3 ml-1" />
              </span>
            </a>

            <a
              href="#view-tasks"
              className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-indigo-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">2. Viewing & Filtering</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pagination & search</p>
                </div>
              </div>
              <span className="inline-flex items-center text-xs font-semibold text-blue-600 dark:text-blue-400 mt-4 group-hover:translate-x-1 transition-transform">
                Read section <ArrowRight className="w-3 h-3 ml-1" />
              </span>
            </a>

            <a
              href="#assign-tasks"
              className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-indigo-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">3. Team Assignment</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Roster scoping & logs</p>
                </div>
              </div>
              <span className="inline-flex items-center text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 group-hover:translate-x-1 transition-transform">
                Read section <ArrowRight className="w-3 h-3 ml-1" />
              </span>
            </a>

            <a
              href="#confidential-tasks"
              className="group p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-amber-500/50 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">4. Confidential Tasks</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Privacy & scheduling</p>
                </div>
              </div>
              <span className="inline-flex items-center text-xs font-semibold text-amber-600 dark:text-amber-400 mt-4 group-hover:translate-x-1 transition-transform">
                Read section <ArrowRight className="w-3 h-3 ml-1" />
              </span>
            </a>
          </div>

          {/* Section 1: Creating a Task */}
          <Card id="create-task" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <PlusCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">How to Create a Task</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Follow these steps to create a new task and assign it to members within the target team.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                    Step 1
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Open Create Drawer / Modal</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Navigate to <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 underline font-medium">My Tasks</Link> or the <Link href="/dashboard" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Dashboard</Link> and click the <strong>&quot;+ New Task&quot;</strong> button, or press <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono text-[11px]">⌘K</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono text-[11px]">Ctrl+K</kbd> and select <em>New Task</em>. On desktop viewports, a slide-over drawer opens without blocking your underlying workflow.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                    Step 2
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Select Operations Team</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Choose the target <strong>Team</strong> first. TeamManager dynamically updates the <strong>Assignee</strong> dropdown to display only the members belonging to that team.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                    Step 3
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Set Priority, Schedule & Recurrence</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Choose a priority level (<span className="text-blue-600 font-semibold">Low</span>, <span className="text-amber-600 font-semibold">Medium</span>, <span className="text-orange-600 font-semibold">High</span>, or <span className="text-red-600 font-semibold">Urgent</span>), assign a <strong>Due Date & Time</strong> (defaults to the nearest future hour), configure <strong>Estimated Duration in Minutes</strong>, and optionally set <strong>Recurrence</strong> (with day-of-week selection for weekly tasks).
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                    Step 4
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Assign & Save (or Unallocated)</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Select the target <strong>Assignee</strong> from the team roster, or check <strong>Submit to Team (Unallocated Queue)</strong> to route the ticket to the Team Manager&apos;s triage queue for 1-click assignment.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Section 2: Viewing & Filtering */}
          <Card id="view-tasks" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                <Eye className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Viewing & Filtering Tasks</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Master task lists, filter controls, Kanban cards, and detail pages.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <ul className="space-y-3">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Tasks Backlog vs. Today&apos;s Plan:</strong> The <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Tasks</Link> page houses the complete organisation-wide task backlog and Kanban board across all dates, statuses, and custom date ranges. To focus exclusively on today&apos;s active shift commitments, real-time countdowns, and live duration variance, navigate to <Link href="/tasks/today" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Today&apos;s Plan vs. Actual</Link>.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Management Hierarchy & Team Scoping:</strong> On the <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Tasks</Link>, <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link>, and <Link href="/calendar" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Calendar</Link> pages, team selection reflects your management hierarchy: if you manage a team, you can view that team as well as any sub-teams managed by your team members recursively. The employee filter lists colleagues in alphabetical order (A–Z) scoped to the chosen team, auto-resetting to <em>All Assignees</em> on team switches. Task titles wrap naturally across lines to eliminate horizontal scrolling.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Configurable Pagination & Assignee Filter:</strong> On the <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Tasks</Link> page, customise items per page (10, 20, 30, or All) and navigate with intuitive page controls. Use the Assignee dropdown to filter tasks for yourself (<em>★ Assigned to Me</em>), specific employees, or view all organisation tasks.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Due Date Timeframe & Calendar Range Picker:</strong> Both <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 underline font-medium">My Tasks</Link> and <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Tasks</Link> default to displaying tasks <strong>Due Today</strong>. You can switch between <strong>Due Today</strong>, <strong>This Week</strong>, <strong>This Month</strong>, <strong>All Dates</strong>, or choose <strong>Custom Range</strong> to select exact <em>From</em> and <em>To</em> dates using the calendar date picker.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Default Status Filtering & Checkboxes:</strong> Completed tasks are hidden by default to keep active work focused. Use the multi-select status checkboxes (<strong>Not Started</strong>, <strong>In Progress</strong>, <strong>Support Required</strong>, and <strong>Complete</strong>) in the filter toolbar to toggle any status combination or click <em>Clear Filters</em> to reset.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Responsive Kanban Board Columns:</strong> When switching to the <strong>Board</strong> view on My Tasks or Team Tasks, the screen responsively displays only the columns corresponding to your active status checkboxes. As you check or uncheck statuses, the layout dynamically recalibrates across 1, 2, 3, or 4 columns.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Modern Kanban Card Layout & Overflow Prevention:</strong> On the Board view, task cards feature a top meta header housing the Priority badge and indicators (Blocked, Dependencies, Collaborators), allowing the task title to span full width below. Card footers show both the Due Date and Due Time (e.g. 20 Aug 17:00), estimated hours, and an assignee Avatar with full-name hover tooltip. Compact 1-click status progression buttons sit alongside, while Kanban columns enforce a 270px minimum width with horizontal scrolling on smaller viewports to prevent layout squishing.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Team View Click-to-Filter by Member:</strong> On the <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link> page, the Member Workload & Daily Capacity section is situated prominently at the top directly beneath the KPI cards. Clicking any member's workload card dynamically filters the Team Tasks list below to show only their work (with a focus ring and "Viewing Tasks" badge) and smoothly scrolls down to the tasks view. Clicking again or using the inline "✕ Clear filter" badge resets the view.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Faceted Filter Pills &amp; Keyboard Focus (/):</strong> Modern filter bars use interactive faceted filter pills with count badges and one-click clear buttons. Press the <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono text-[11px]">/</kbd> key anywhere on the page to instantly focus the filter search input.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Floating Batch Dock &amp; Bulk Triage:</strong> Selecting multiple task checkboxes summons a floating glassmorphic batch action dock at the bottom of the viewport. Update statuses, reassign teammates, or batch delete selected tasks in a single coordinated operation.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">List vs. Board View Persistence:</strong> Switching between <strong>List</strong> and <strong>Board</strong> view modes is automatically remembered in your local browser preferences. When you revisit My Tasks or Team Overview, your preferred layout is automatically restored.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Desktop Popovers &amp; Mobile Bottom Action Sheets:</strong> Dropdowns render as floating frosted-glass popovers with arrow-key navigation on desktop. On mobile devices (&lt; 768px), they adaptively transition to native-feeling bottom action sheets with 44px touch targets.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Quick Status Progression:</strong> You can update a task status directly from the task detail page, dashboard, or board view between <strong>NOT STARTED</strong>, <strong>IN PROGRESS</strong>, <strong>SUPPORT REQUIRED</strong>, and <strong>COMPLETE</strong>.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Contextual Back Navigation:</strong> Clicking the <strong>Back</strong> button or deleting a task from the task detail screen returns you directly to whichever screen you navigated from (Calendar, Team Overview, Today's Plan, or My Tasks) preserving your previous context.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Required Skills &amp; Smart Assignee Recommendations:</strong> When the Skills module is enabled, tasks can specify required skills. TeamManager&apos;s intelligent assignee selector automatically ranks candidates, grouping qualified teammates under <strong>&quot;⭐ Recommended Candidates&quot;</strong> based on 100% skill match, current weekly capacity, and leave availability.
                  </div>
                </li>
              </ul>
            </div>
          </Card>

          {/* Section 3: Assigning & Reassigning */}
          <Card id="assign-tasks" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Assigning & Reassigning Tasks</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Keep workload balanced and track assignment changes with automated audit logging.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3 text-amber-800 dark:text-amber-300">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed">
                  <strong>Team Scoping Rule:</strong> When assigning or reassigning tasks, you select the team first, and TeamManager restricts assignee options strictly to active members of that team.
                </p>
              </div>
            </div>
          </Card>

          {/* Section 4: Confidential Tasks & Privacy Protection */}
          <Card id="confidential-tasks" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Confidential Tasks & Privacy Protection</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Safeguard sensitive client, financial, or personnel tasks while maintaining accurate team scheduling.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      <UserCheck className="w-4 h-4" />
                    </span>
                    Assigned Employee View
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    The allocated team member has <strong>full visibility</strong> into the real task name, instructions, attached files, and discussion comments. The card displays a distinct <span className="text-amber-600 dark:text-amber-400 font-semibold">🔒 Confidential</span> badge.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                      <Lock className="w-4 h-4" />
                    </span>
                    Other Teammates View
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Other teammates see the title strictly masked as <strong>&quot;Confidential Task&quot;</strong>. Detailed descriptions, notes, comments, and file attachments are hidden and inaccessible. (The team&apos;s assigned Manager, Company Admins, and Super Admins retain full visibility).
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Why Due Dates & Durations Remain Visible to Everyone
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  To prevent double-booking and ensure accurate workload calculations across the company, <strong>operational metadata (Due Date, Due Time, Estimated Duration, Priority, and Status)</strong> remains active in team capacity meters, day-of-week breakdown charts, and calendars.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="p-3">Field / Attribute</th>
                      <th className="p-3">Assigned Employee</th>
                      <th className="p-3">Other Teammates (Non-Manager)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">Task Name / Title</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Real Task Name</td>
                      <td className="p-3 text-amber-600 dark:text-amber-400 font-medium">Masked (&quot;Confidential Task&quot;)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">Description & Details</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Full Instructions</td>
                      <td className="p-3 text-slate-400 dark:text-slate-500 italic">Hidden (null)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">Comments & Attachments</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Read & Write Access</td>
                      <td className="p-3 text-slate-400 dark:text-slate-500 italic">Blocked (403 / Hidden)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">Due Date, Time & Duration</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Visible</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Visible (Active for Capacity)</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">Workload & Daily Meters</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Included in Total Hours</td>
                      <td className="p-3 text-emerald-600 dark:text-emerald-400 font-medium">Included in Total Hours</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          {/* Section 5: Task Status Tracking & Notifications */}
          <Card id="status-tracking" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <Bell className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Task Status Tracking & Notifications</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Keep stakeholders automatically informed whenever a task&apos;s progress status changes.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      <Bell className="w-4 h-4" />
                    </span>
                    Automated In-App Alerts
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    When enabled, transitioning a task between <strong>Not Started</strong>, <strong>In Progress</strong>, <strong>Support Required</strong>, or <strong>Complete</strong> immediately delivers an in-app bell notification to the selected watcher.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    Self-Notification Suppression
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    To prevent unnecessary alert noise, if the person updating the status is the designated watcher themselves, TeamManager automatically suppresses the notification.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Section 6: Task Dependencies & Blocked Workflows */}
          <Card id="dependencies" className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Task Dependencies & Blocked Workflows</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Manage prerequisite order, prevent circular bottlenecks, and automate unblocking alerts.
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      <Lock className="w-4 h-4" />
                    </span>
                    2-Step Team & Task Picker
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Link prerequisites across any department in your organisation. Step 1 selects the owning team, and Step 2 loads only active incomplete tasks, automatically filtering out confidential tasks to ensure privacy.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                    <span className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                      <Bell className="w-4 h-4" />
                    </span>
                    Automated Unblocking Alerts
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    When the final prerequisite task is marked Complete, TeamManager automatically notifies the downstream task assignee that their work is unblocked and ready to start.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Cycle Detection & Directed Acyclic Graph (DAG) Protection
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  To prevent deadlock scenarios where tasks depend on each other indefinitely, TeamManager runs graph cycle validation. Direct loops (A depends on B, B depends on A) and multi-step transitive cycles (A → B → C → A) are detected and blocked before they can be saved.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-2">
                  <RotateCw className="w-4 h-4 text-indigo-500" />
                  Recurring Task Dependency Inheritance & Bidirectional Hooks
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  When recurring tasks have dependencies, subsequent instances automatically inherit them. If Task B depends on recurring Task A, each new instance of Task B connects to the active instance of Task A. With TeamManager&apos;s bidirectional hook, whether Task A or Task B is completed first, new occurrences automatically link to each other. In addition, any incomplete one-off prerequisite tasks carry forward until finished.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TODAY'S PLAN VS ACTUAL EXECUTION GUIDE */}
      {activeTab === 'today' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Overview Hero Card */}
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Today's Plan vs. Actual Task Tracker
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Real-time operational execution tracking comparing what should be done today against live clock cut-offs.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  Live Variance Tracking
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Evaluates target due times against completion timestamps to flag whether tasks finished on time or late (+Xm).
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                    <AlertCircle className="w-4 h-4" />
                  </span>
                  Overdue & At-Risk Escalation
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Missed deadlines are flagged red with elapsed time. Upcoming deadlines within 90 minutes trigger an orange &quot;At Risk&quot; countdown.
                </p>
              </div>
            </div>
          </Card>

          {/* Tasks Backlog vs Today's Plan Comparison */}
          <Card className="p-6 sm:p-8 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Tasks Backlog (/tasks) vs. Today&apos;s Plan &amp; Actual (/tasks/today)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Understanding the distinction between long-term backlog planning and active shift execution:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <Link href="/tasks" className="text-indigo-600 dark:text-indigo-400 hover:underline">
                    Tasks (/tasks)
                  </Link>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>The Complete Work Backlog &amp; Planning Board:</strong> Houses the complete company and member task backlog across all dates and statuses (Not Started, In Progress, Support Required, Complete). Offers flexible date range filtering (Due Today, This Week, This Month, All Dates, Custom Calendar Range), full Kanban columns, multi-assignee collaborative tasks, dependency linking, and bulk operations.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <Link href="/tasks/today" className="text-indigo-600 dark:text-indigo-400 hover:underline">
                    Today&apos;s Plan vs. Actual (/tasks/today)
                  </Link>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>Active Shift Execution &amp; Dispatch Console:</strong> Focused strictly on the active operational shift and today&apos;s execution. Evaluates real-time countdowns against target due time cutoffs, measures estimated vs actual duration variance (Done On Time, Done Late), and escalates time-critical items (&quot;At Risk&quot; under 90 minutes and &quot;Overdue&quot;).
                </p>
              </div>
            </div>
          </Card>

          {/* Variance Status Reference Table */}
          <Card className="p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Plan vs. Actual Status Indicators
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Visual badges displayed on each task card in the Today view:
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Status Indicator</th>
                    <th className="p-3">Condition</th>
                    <th className="p-3">Operational Meaning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-600 dark:text-slate-400">
                  <tr>
                    <td className="p-3 font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      Done (On Time / Ahead)
                    </td>
                    <td className="p-3">Completed before or at target due time</td>
                    <td className="p-3">Task delivered on plan; displays early variance (e.g. 15m ahead).</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      Done Late (+Xm)
                    </td>
                    <td className="p-3">Completed after target due time</td>
                    <td className="p-3">Task completed, but exceeded deadline by calculated minutes.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                      Overdue by Xh Ym
                    </td>
                    <td className="p-3">Incomplete and current clock &gt; target time</td>
                    <td className="p-3">Critical blocker: deadline has passed without completion.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                      Due in Xm (At Risk)
                    </td>
                    <td className="p-3">Incomplete with &le; 90 minutes remaining</td>
                    <td className="p-3">Approaching target cut-off; requires immediate attention.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                      Target Time (On Track)
                    </td>
                    <td className="p-3">Incomplete with &gt; 90 minutes remaining</td>
                    <td className="p-3">Scheduled for later in today&apos;s shift window.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {/* Views and Quick Actions */}
          <Card className="p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                1-Click Fast Actions & Multi-View Layouts
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Designed for high-throughput triage during fast-paced operational shifts:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  Group by Team View
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Separates tasks by operations team (e.g. Air Freight, Ocean Gate-In, Customs, Drayage) with live team progress bars and overdue counters.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Unified Chronological Timeline
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Flattens all departments into a single sequential timeline ordered by target hour, showing what comes next across the entire organisation.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 2. ANNUAL LEAVE & OUT OF OFFICE GUIDE */}
      {activeTab === 'leave' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                <Palmtree className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Annual Leave & Out of Office Management</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Schedule time away, automatically identify due task conflicts, and bulk reallocate work to teammates.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <CalendarCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Self-Service Leave
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Configure your leave dates and reason in <Link href="/profile" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Profile Settings</Link>. TeamManager immediately scans your workload for any tasks due while you are away.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <RotateCw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Bulk Task Reallocation
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Select conflicting tasks with multi-select checkboxes (or Select All), pick an eligible colleague from your team, and transfer coverage in a single click.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Real-Time Conflict Warning
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  If anyone assigns a task with a due date falling within an employee&apos;s scheduled leave, TeamManager displays an amber alert banner to prevent coverage gaps.
                </p>
              </div>
            </div>

            {/* Workflow walkthrough */}
            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                How to Book Leave & Arrange Work Coverage
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-xs">
                    Step 1
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Set Dates in Profile</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Open <Link href="/profile" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Profile</Link> and enter your <strong>Leave From</strong> and <strong>Leave To</strong> dates with an optional reason note.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-xs">
                    Step 2
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Review Due Tasks</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    TeamManager automatically displays all active tasks due during that timeframe with estimated hours and due dates.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-xs">
                    Step 3
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Select Teammate</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Choose which tasks to hand over, pick an eligible colleague from your team roster, and click <strong>Save Leave & Reassign Selected</strong>.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold text-xs">
                    Step 4
                  </span>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">Clear Upon Return</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    When you return from leave, click <strong>Clear Leave</strong> to reset your status and resume normal assignment eligibility.
                  </p>
                </div>
              </div>
            </div>

            {/* Manager info box */}
            <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 space-y-2 text-xs text-indigo-900 dark:text-indigo-300">
              <p className="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                <Users className="w-4 h-4" />
                Manager & Admin Controls
              </p>
              <p>
                Managers can view team member leave statuses directly on the <strong>Team Overview</strong> and <strong>Member Drill-Down</strong> pages. Clicking <strong>&quot;Set Member Leave&quot;</strong> allows managers to configure leave on behalf of a team member and reallocate their tasks to available teammates.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* 3. TEAM CHANNELS & CHAT GUIDE */}
      {activeTab === 'channels' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Team Channels & Slack-Style Chat</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Collaborate in real-time with team members, @mention colleagues, and link interactive tasks.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <Hash className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Membership Scoping
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  You automatically see the channels for all teams you are a member or manager of. If you belong to multiple teams, easily switch channels from the left sidebar.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <AtSign className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  @Mentions & Alerts
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Type <strong>@</strong> in the chat input or click <strong>&quot;@ Mention Member&quot;</strong> to mention a team member. They receive an instant notification linking to the discussion.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
                  <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  #Task Linking
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Type <strong>#</strong> or click <strong>&quot;# Link Task&quot;</strong> to mention a task. It renders as an interactive card with real-time status and a clickable link to task details.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 space-y-2 text-xs text-indigo-900 dark:text-indigo-300">
              <p className="font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                <Sparkles className="w-4 h-4" />
                Live Communication Tip
              </p>
              <p>
                Press <strong>Enter</strong> to instantly send your message or <strong>Shift + Enter</strong> to insert a new line. Messages automatically update in real-time across all team members.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* 3. COMPANY ADMIN CONTROLS GUIDE */}
      {activeTab === 'admin' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Company Administrator Controls</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Manage organisation users, team rosters, categories, workflows, and task records.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-700 dark:text-slate-300">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-red-500" />
                  Permanent User Removal
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Admins can permanently remove users from the organisation. TeamManager cleans up reporting chains, removes team memberships, and detaches active assignments.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-500" />
                  Team Roster & Management
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Company Admins can create, rename, or delete operations teams, assign team managers, and configure rosters. Managers can add or remove members from existing teams but cannot create, rename, or delete teams.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-500" />
                  Categories & Workflow Processes
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Define tags and standard operating procedures. Renaming or deleting categories safely updates associated tasks without data loss.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-500" />
                  Role Management & Shift Schedules
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Control who has access to your organisation domain, promote or adjust user roles (Staff, Manager, Company Admin) via the User Edit modal, and configure shift start/end times and weekly hours.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  Dedicated Shift &amp; Break Editor
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Admins and Managers can adjust shift start and end times and unpaid lunch break durations with the dedicated Shift Editor Modal. Automatically recalculates weekly contractual hours and provides instant validation feedback.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-500" />
                  Skills &amp; Qualifications Management
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Company Admins can configure organisation skills, licenses, and certifications under Admin Tools &gt; Skills Management (/admin/skills). View adoption across members and tasks, assign skills to teammates, and support skill-based smart task suggestions.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 4. WORKLOAD & CAPACITY GUIDE */}
      {activeTab === 'workload' && (
        <Card className="p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Workload & Capacity Management</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Understand how TeamManager computes real-time team bandwidth and prevents burnout.
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="leading-relaxed">
              The <strong>Workload Calculation Engine</strong> automatically aggregates the estimated hours of all active (non-completed) tasks for each team member.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20">
                <div className="text-emerald-700 dark:text-emerald-300 font-bold text-sm flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Healthy (&lt; 70%)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Team member has sufficient capacity to take on new tasks.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20">
                <div className="text-amber-700 dark:text-amber-300 font-bold text-sm flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Moderate (70% - 95%)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Optimal capacity. Monitor incoming deadlines closely.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20">
                <div className="text-red-700 dark:text-red-300 font-bold text-sm flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  Overallocated (&gt; 95%)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  High risk of delay or burnout. Consider reassigning lower-priority tasks.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Daily Capacity Drill-Down & Shift Management
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Use the <strong>Day of Week Selector</strong> (All Week, Mon, Tue, Wed, Thu, Fri, Sat, Sun) on the <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link> page to inspect each team member&apos;s daily capacity for any specific day. Tasks are strictly isolated to the selected calendar day within the active week window—tasks scheduled for future weeks or months will never leak into the current week&apos;s daily capacity. Managers and Admins can click <strong>Edit Shift</strong> on any member card or open the Member Drill-Down view to configure daily shift start/end times and weekly contracted hours.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Weekly Allocated Hours vs. Total Backlog
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                To guarantee reliable capacity planning and prevent false overload warnings, TeamManager distinguishes between active weekly workload and overall backlog:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 pl-2">
                <li>
                  <strong>Weekly Allocated Hours & Utilisation:</strong> Measures tasks due within the active week window (Monday through Sunday) plus recurring task instances committed for the week, compared against contracted weekly hours (<code>hoursPerWeek</code>).
                </li>
                <li>
                  <strong>Total Active Backlog:</strong> Aggregates all open, incomplete tasks across the entire calendar (including future weeks and months), giving visibility into long-term volume without skewing the weekly capacity meter.
                </li>
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Multi-Team Workload & Cross-Team Capacity
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                For employees participating in multiple operations teams, TeamManager calculates their complete cross-department workload. On the <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link> page, each member card displays their total allocated hours across the organisation with a precise breakdown of hours for this team versus external commitments. External tasks on the board and list views are flagged with distinct team origin tags to maintain full operational transparency.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Top-Positioned Workload & 1-Click Task Filtering
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                The Member Workload & Daily Capacity section is positioned prominently at the top of the <Link href="/team" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link> page directly beneath summary KPI metrics. Managers can click any member card to immediately filter the Team Tasks section below to show only their assigned tasks, accompanied by smooth auto-scrolling, an active indicator ring, and a 1-click &quot;✕ Clear filter&quot; badge.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Company Operations Rollup & Cross-Team Visibility
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Managers and administrators can access the high-level <strong>Company Operations Rollup</strong> by selecting <strong>★ All Teams (Company Rollup)</strong> in the team selector on the <Link href="/team?all=true" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Team Overview</Link> page (or navigating directly to <code>/team?all=true</code>).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1.5">
                  <h5 className="font-bold text-slate-900 dark:text-slate-100">Company-Wide KPIs & Status Filters</h5>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Provides top-level organisation visibility with real-time KPI cards: <strong>Total Teams</strong> (including total member count), <strong>Active Tasks</strong> (versus total tasks), <strong>Overdue Tasks</strong>, <strong>Support Required</strong>, and <strong>Company Utilisation &amp; Capacity</strong> (total allocated hours versus available hours). Use the quick search and status filter buttons (<strong>All Teams</strong>, <strong>Has Overdue</strong>, and <strong>Needs Support</strong>) to filter teams instantaneously.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1.5">
                  <h5 className="font-bold text-slate-900 dark:text-slate-100">Team-Level Utilisation Bars & Member Breakdowns</h5>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Each team card displays a color-coded utilisation progress bar (green under 80%, amber 80–100%, red over 100% capacity), assigned team manager details, and an expandable member breakdown showing individual member workload hours and weekly limits.
                  </p>
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <h5 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-500" />
                  &quot;View Team Board&quot; Action &amp; &quot;Rollup Only&quot; Access Restrictions
                </h5>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Each team card includes a <strong>&quot;View Team Board&quot;</strong> action button, allowing managers and admins to quickly jump to that specific team&apos;s operational board and active member tasks.
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  <strong>Access Protection &amp; &quot;Rollup Only&quot; Lock Badge:</strong> If an administrator or manager has company-wide visibility into high-level rollup statistics but is not a member or hierarchical manager of an individual team, the <strong>&quot;View Team Board&quot;</strong> button is locked and marked with a <strong>&quot;Rollup Only&quot;</strong> badge. Hovering displays the tooltip <em>&quot;Restricted: You do not have access to view this team&apos;s board&quot;</em>. This protects individual team boards from unauthorised access while still providing executive-level capacity oversight.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-500" />
                Human-Friendly Duration &amp; Utilisation Hours Reporting
              </h4>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                To keep operational boards readable at a glance, TeamManager converts raw decimal durations into clean, human-readable time units. Tasks taking 20 minutes are cleanly displayed as <strong>20m</strong> rather than confusing fractional numbers (such as <code>0.333333333h</code>).
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 pl-2">
                <li>
                  <strong>Clean 1-Decimal Utilisation:</strong> Weekly capacity meters and summary cards round to clean single decimals (e.g., <strong>27.5h / 40h (69%)</strong>), preventing floating-point inaccuracies.
                </li>
                <li>
                  <strong>Rich Dual Tooltips:</strong> Hovering over any capacity progress bar or metric badge reveals a full dual breakdown (e.g. <em>Allocated: 27.3h (27h 20m) of 40h</em>), providing both decimal precision and clock-time clarity.
                </li>
              </ul>
            </div>
          </div>
        </Card>
      )}

      {/* PRODUCTIVITY & REPORTING SUITE */}
      {activeTab === 'reports' && (
        <Card className="p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Productivity Reporting Suite & Excel Exports</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Track task execution timelines, evaluate on-time delivery rates, and download multi-tab spreadsheets.
              </p>
            </div>
          </div>

          <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                    <User className="w-4 h-4" />
                  </span>
                  My Productivity (Individual Staff)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Staff members visiting <Link href="/reports" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Reports</Link> or clicking <strong>&quot;View My Productivity&quot;</strong> from their Profile automatically see their personal metrics: total tasks assigned, on-time completion percentage, and duration logs.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400">
                    <Users className="w-4 h-4" />
                  </span>
                  Team Reporting Suite (Managers & Admins)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Managers and Admins can filter by specific teams or individual members across the organisation to analyse execution bottlenecks and team bandwidth.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Dual Interactive Tabs & Excel Structure</h3>
              <ul className="list-disc list-inside space-y-2 pl-2 text-xs sm:text-sm">
                <li>
                  <strong>Tab 1: Task Led Productivity:</strong> Live table showing every task with start timestamp (from the moment it was moved to In Progress), completion timestamp, target due date and time, estimated vs. actual hours, and color-coded performance flags (<span className="text-emerald-600 dark:text-emerald-400 font-semibold">On Time</span> or <span className="text-red-600 dark:text-red-400 font-semibold">LATE (+Xm)</span>).
                </li>
                <li>
                  <strong>Tab 2: Person Summary:</strong> Summary table per employee aggregating total tasks assigned, completed on time, completed late, still open, on-time delivery rate (%), and allocated vs. actual logged time.
                </li>
                <li>
                  <strong>2-Tab Excel (.xlsx) Download:</strong> Clicking <strong>&quot;Download Excel (.xlsx)&quot;</strong> generates a standard two-tab spreadsheet formatted with both sheets for executive reporting.
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 text-indigo-900 dark:text-indigo-200 space-y-1 text-xs">
              <strong>Date Range Filter Controls:</strong>
              <p className="leading-relaxed">
                Use the preset buttons (<strong>Today</strong>, <strong>This Week</strong>, <strong>This Month</strong>, <strong>Last 30 Days</strong>, <strong>Last Month</strong>) or switch to <strong>Custom</strong> to choose exact From and To dates.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* 5. CALENDAR & SCHEDULES GUIDE */}
      {activeTab === 'calendar' && (
        <Card className="p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <CalendarIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Operations Calendar & Scheduling Views</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Visualising task timelines, active working windows, and team shift schedules.
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <p>
              The <Link href="/calendar" className="text-indigo-600 dark:text-indigo-400 underline font-medium">Operations Calendar</Link> offers interactive Month, Week, and Day views powered by FullCalendar with built-in scope toggles and persistent team filtering.
            </p>
            <ul className="list-disc list-inside space-y-2 pl-2 text-xs sm:text-sm">
              <li><strong>Personal vs. Team Scope:</strong> Defaults to <strong>My Tasks</strong> showing your assigned workload. Use the header toggle (<em>[ 👤 My Tasks | 👥 Entire Team ]</em>) to view all tasks scheduled across the selected team.</li>
              <li><strong>Working Window Timeline:</strong> Task blocks automatically calculate duration backwards from the due date (<em>Start Time = Due Date - Duration</em>, <em>End Time = Due Date</em>), providing a clear visual representation of the active working window leading up to your deadline.</li>
              <li><strong>Persistent Team Selection:</strong> Choosing a team in the header dropdown automatically saves your preference in browser storage and syncs with the Team Overview page.</li>
              <li><strong>Interactive Event Click:</strong> Click any event on the calendar to open the full task overview. Returning from the task overview takes you right back to your calendar.</li>
            </ul>
          </div>
        </Card>
      )}

      {/* 6. ROLES & PERMISSIONS */}
      {activeTab === 'roles' && (
        <Card className="p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Roles & Access Hierarchy</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Learn what each role can access and perform in TeamManager.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 uppercase font-bold">
                <tr>
                  <th className="p-3">Role</th>
                  <th className="p-3">Tasks</th>
                  <th className="p-3">Team Channels</th>
                  <th className="p-3">Workload & Capacity</th>
                  <th className="p-3">Admin Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <td className="p-3 font-bold text-slate-900 dark:text-white">Staff Member</td>
                  <td className="p-3">Create & manage assigned tasks</td>
                  <td className="p-3">Participate in joined team channels</td>
                  <td className="p-3">Personal schedule view</td>
                  <td className="p-3 text-slate-400">None</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold text-slate-900 dark:text-white">Manager</td>
                  <td className="p-3">Assign & balance across managed teams</td>
                  <td className="p-3">Manage & chat in assigned team channels</td>
                  <td className="p-3">Full managed teams workload</td>
                  <td className="p-3">Team member management, categories, processes & operations</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold text-slate-900 dark:text-white">Company Admin</td>
                  <td className="p-3">Full task lifecycle control</td>
                  <td className="p-3">Full company channels oversight</td>
                  <td className="p-3">All organisation teams</td>
                  <td className="p-3">Users, teams, whitelists & settings</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold text-slate-900 dark:text-white">Super Admin</td>
                  <td className="p-3">Global task control</td>
                  <td className="p-3">Global channels oversight</td>
                  <td className="p-3">Global cross-company view</td>
                  <td className="p-3">Multi-tenant company management</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 7. SHORTCUTS & POWER TOOLS */}
      {activeTab === 'shortcuts' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Hero Overview Card */}
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Keyboard Shortcuts &amp; Power Tools Guide
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Accelerate your workflow with keyboard navigation, spotlight search, slide-over triage, and touch-optimised controls.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Command className="w-4 h-4" />
                  </span>
                  Instant Spotlight Search
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Launch commands, jump to any page or team, search tasks and team members, or toggle dark/light theme instantly without leaving your keyboard.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100 text-sm">
                  <span className="p-1.5 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                    <Layers className="w-4 h-4" />
                  </span>
                  High-Throughput Batch Triage
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Multi-select tasks to reveal the floating action dock. Reassign teammates, adjust deadlines, or progress statuses across multiple items simultaneously.
                </p>
              </div>
            </div>
          </Card>

          {/* Keyboard Shortcuts Reference Table */}
          <Card className="p-6 sm:p-8 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Command className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Global Keyboard Shortcuts
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Available everywhere across TeamManager for quick navigation and interaction:
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Shortcut</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Scope &amp; Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-600 dark:text-slate-400">
                  <tr>
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                      <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">⌘K</kbd> / <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">Ctrl+K</kbd>
                    </td>
                    <td className="p-3 font-medium text-indigo-600 dark:text-indigo-400">Command Palette</td>
                    <td className="p-3">Opens spotlight quick launcher to search pages, create tasks, and switch themes.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                      <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">⌘B</kbd> / <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">Ctrl+B</kbd>
                    </td>
                    <td className="p-3 font-medium text-indigo-600 dark:text-indigo-400">Toggle Sidebar Rail</td>
                    <td className="p-3">Collapses sidebar into a 64px icon rail to maximise horizontal workspace for Kanban boards.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                      <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">/</kbd>
                    </td>
                    <td className="p-3 font-medium text-indigo-600 dark:text-indigo-400">Focus Filter Search</td>
                    <td className="p-3">Instantly focuses search input in active faceted filter bars on Tasks, Team, and Calendar.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                      <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">Esc</kbd>
                    </td>
                    <td className="p-3 font-medium text-slate-700 dark:text-slate-300">Dismiss Overlay</td>
                    <td className="p-3">Closes any open drawer, modal, command palette, or dropdown popover.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                      <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">↑</kbd> <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">↓</kbd> / <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs shadow-xs">Enter</kbd>
                    </td>
                    <td className="p-3 font-medium text-slate-700 dark:text-slate-300">Select &amp; Confirm</td>
                    <td className="p-3">Navigate items in the command palette, faceted filters, and dropdown pickers without a mouse.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {/* Feature Showcase Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                  <Command className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Spotlight Command Palette (⌘K)</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Triggered via <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono text-[11px]">⌘K</kbd> or the header search button. Filter actions by typing, view permission-scoped destinations, jump to team dashboards, or toggle theme in one keystroke.
              </p>
            </Card>

            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Faceted Filters &amp; View Persistence</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Filter tasks dynamically with Linear-inspired faceted filter pills. Your view selection (<strong>List</strong> vs. <strong>Board</strong>) is saved automatically to browser storage, persisting across page refreshes.
              </p>
            </Card>

            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                  <Layers className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Slide-Over Task Drawer</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Creating and editing tasks on desktop now uses an elegant slide-over drawer from the right screen edge. You can reference underlying list items and dashboard context without full-screen modal obstruction.
              </p>
            </Card>

            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Mobile Bottom Action Sheets</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                On smartphones and tablets (&lt; 768px), form dropdowns convert into iOS/Android native-style bottom action sheets with 44px tap targets, frosted backdrops, and drag handles for comfortable thumb reach.
              </p>
            </Card>

            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                  <Maximize2 className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Widescreen &amp; Ultrawide Canvas</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Click the maximise toggle in the top header to expand operational dashboards into full-width ultrawide views. Grids scale smoothly to 4 columns on 2xl displays for multi-monitor command centres.
              </p>
            </Card>

            <Card className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100">Mobile-First Data Table Cards</h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                On viewports under 640px, rigid data tables on Tasks, Reports, and Admin Users convert into mobile-first card lists with complete touch controls, status chips, and batch triage checkboxes.
              </p>
            </Card>
          </div>
        </div>
      )}

      {/* 8. FAQS */}
      {activeTab === 'faqs' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {filteredFaqs.length === 0 ? (
            <Card className="p-8 text-center text-slate-400">
              No matching questions found for &quot;{searchQuery}&quot;. Try a different search term.
            </Card>
          ) : (
            filteredFaqs.map((faq, index) => {
              const isExpanded = expandedFaq === index;
              return (
                <div
                  key={index}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden shadow-xs transition-all"
                >
                  <button
                    onClick={() => setExpandedFaq(isExpanded ? null : index)}
                    className="w-full p-5 text-left flex items-center justify-between gap-4 font-bold text-sm text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isExpanded ? (
                      <ChevronDown className="w-5 h-5 text-indigo-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isExpanded && (
                    <div className="p-5 pt-0 text-xs sm:text-sm text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/60 mt-1 leading-relaxed bg-slate-50/50 dark:bg-slate-950/20">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
