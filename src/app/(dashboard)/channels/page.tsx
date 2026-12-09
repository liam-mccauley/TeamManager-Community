'use client';

import React, { useState, useEffect, useRef } from 'react';
import { api } from '@/lib/api';
import Button from '@/components/ui/Button';
import Avatar from '@/components/ui/Avatar';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Card from '@/components/ui/Card';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import Link from 'next/link';
import {
  Hash,
  Send,
  AtSign,
  CheckSquare,
  Users,
  Crown,
  Trash2,
  ExternalLink,
  MessageSquare,
  Sparkles,
  Info,
  Clock,
  ChevronLeft,
  Search,
  X,
  AlertTriangle,
} from 'lucide-react';

interface TeamMember {
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    profileImage?: string | null;
  };
}

interface Team {
  id: string;
  name: string;
  managerId?: string | null;
  manager?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  members: TeamMember[];
}

interface Message {
  id: string;
  teamId: string;
  userId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    profileImage?: string | null;
  };
}

interface TaskSummary {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string;
  estimatedHours: number;
}

export default function ChannelsPage() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [teamTasks, setTeamTasks] = useState<TaskSummary[]>([]);
  
  const [isLoadingTeams, setIsLoadingTeams] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [messageContent, setMessageContent] = useState('');
  
  // Mention Autocomplete & Helper State
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [taskPickerSearch, setTaskPickerSearch] = useState('');
  const [taskPickerStatuses, setTaskPickerStatuses] = useState<string[]>([
    'NOT_STARTED',
    'IN_PROGRESS',
    'SUPPORT_REQUIRED',
  ]);
  const [mentionQuery, setMentionQuery] = useState('');
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteCoords, setAutocompleteCoords] = useState<{ top: number; left: number } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load current user and their accessible teams (member-scoped)
  useEffect(() => {
    const init = async () => {
      setIsLoadingTeams(true);
      try {
        const [me, tList] = await Promise.all([
          api.get('/api/users/me'),
          api.get('/api/teams?memberOnly=true'),
        ]);
        setCurrentUser(me);
        const accessibleTeams = tList || [];
        setTeams(accessibleTeams);

        // Check if there is a teamId in URL search params
        const urlParams = new URLSearchParams(window.location.search);
        const initialTeamId = urlParams.get('teamId');

        if (initialTeamId) {
          const matched = accessibleTeams.find((t: Team) => t.id === initialTeamId);
          if (matched) {
            setSelectedTeam(matched);
          } else if (accessibleTeams.length > 0) {
            setSelectedTeam(accessibleTeams[0]);
          }
        } else if (accessibleTeams.length > 0) {
          setSelectedTeam(accessibleTeams[0]);
        }
      } catch (err) {
        console.error('Failed to initialise channels:', err);
      } finally {
        setIsLoadingTeams(false);
      }
    };

    init();
  }, []);

  // Fetch messages and tasks when selected team changes
  const fetchMessages = async (teamId: string, isInitial = false) => {
    if (isInitial) setIsLoadingMessages(true);
    try {
      const data = await api.get(`/api/teams/${teamId}/messages`);
      setMessages(data || []);
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    } finally {
      if (isInitial) setIsLoadingMessages(false);
    }
  };

  const fetchTeamTasks = async (teamId: string) => {
    try {
      const allTasks = await api.get('/api/tasks');
      if (Array.isArray(allTasks)) {
        const filtered = allTasks.filter((t: any) => t.teamId === teamId);
        setTeamTasks(filtered);
      }
    } catch (err) {
      console.error('Failed to fetch team tasks:', err);
    }
  };

  useEffect(() => {
    if (!selectedTeam) return;

    fetchMessages(selectedTeam.id, true);
    fetchTeamTasks(selectedTeam.id);

    // Poll messages every 3.5 seconds
    const interval = setInterval(() => {
      fetchMessages(selectedTeam.id, false);
    }, 3500);

    return () => clearInterval(interval);
  }, [selectedTeam?.id]);

  // Scroll to bottom when messages update
  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length]);

  // Handle Input Change and Auto-Complete detection
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMessageContent(value);

    // Detect if cursor is right after an "@" or "#"
    const cursor = e.target.selectionStart;
    const textBeforeCursor = value.slice(0, cursor);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    const lastHashIndex = textBeforeCursor.lastIndexOf('#');

    if (lastAtIndex !== -1 && lastAtIndex === cursor - 1) {
      setMentionQuery('');
      setShowAutocomplete(true);
    } else if (lastAtIndex !== -1 && cursor > lastAtIndex && !textBeforeCursor.slice(lastAtIndex).includes(' ')) {
      setMentionQuery(textBeforeCursor.slice(lastAtIndex + 1));
      setShowAutocomplete(true);
    } else if (lastHashIndex !== -1 && lastHashIndex === cursor - 1) {
      setMentionQuery('');
      setShowTaskPicker(true);
    } else {
      setShowAutocomplete(false);
    }
  };

  // Insert user mention
  const insertUserMention = (user: { id: string; name: string }) => {
    const mentionTag = `@[User:${user.name}](${user.id}) `;
    
    // Replace the trailing @query with mention tag
    if (inputRef.current) {
      const cursor = inputRef.current.selectionStart;
      const textBefore = messageContent.slice(0, cursor);
      const textAfter = messageContent.slice(cursor);
      const lastAtIndex = textBefore.lastIndexOf('@');

      if (lastAtIndex !== -1) {
        const newContent = textBefore.slice(0, lastAtIndex) + mentionTag + textAfter;
        setMessageContent(newContent);
      } else {
        setMessageContent((prev) => prev + (prev.endsWith(' ') || !prev ? '' : ' ') + mentionTag);
      }
    } else {
      setMessageContent((prev) => prev + (prev.endsWith(' ') || !prev ? '' : ' ') + mentionTag);
    }

    setShowAutocomplete(false);
    setShowMemberPicker(false);
    inputRef.current?.focus();
  };

  // Insert task mention
  const insertTaskMention = (task: { id: string; title: string }) => {
    const taskTag = `#[Task:${task.title}](${task.id}) `;
    
    if (inputRef.current) {
      const cursor = inputRef.current.selectionStart;
      const textBefore = messageContent.slice(0, cursor);
      const textAfter = messageContent.slice(cursor);
      const lastHashIndex = textBefore.lastIndexOf('#');
      const lastAtIndex = textBefore.lastIndexOf('@');

      const replaceIndex = lastHashIndex !== -1 && lastHashIndex > lastAtIndex ? lastHashIndex : lastAtIndex;

      if (replaceIndex !== -1) {
        const newContent = textBefore.slice(0, replaceIndex) + taskTag + textAfter;
        setMessageContent(newContent);
      } else {
        setMessageContent((prev) => prev + (prev.endsWith(' ') || !prev ? '' : ' ') + taskTag);
      }
    } else {
      setMessageContent((prev) => prev + (prev.endsWith(' ') || !prev ? '' : ' ') + taskTag);
    }

    setShowTaskPicker(false);
    setShowAutocomplete(false);
    inputRef.current?.focus();
  };

  // Send message handler
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageContent.trim() || !selectedTeam || isSending) return;

    setIsSending(true);
    try {
      const payload = {
        content: messageContent.trim(),
      };

      const newMsg = await api.post(`/api/teams/${selectedTeam.id}/messages`, payload);
      if (newMsg) {
        setMessages((prev) => [...prev, newMsg]);
        setMessageContent('');
      }
    } catch (err: any) {
      console.error('Failed to send message:', err);
      alert(err.message || 'Failed to send message');
    } finally {
      setIsSending(false);
      setShowAutocomplete(false);
      inputRef.current?.focus();
    }
  };

  // Delete message handler
  const handleDeleteMessage = async (messageId: string) => {
    if (!selectedTeam) return;
    try {
      await api.delete(`/api/teams/${selectedTeam.id}/messages/${messageId}`);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err: any) {
      console.error('Failed to delete message:', err);
    }
  };

  // Format message text with clickable mentions and task pills
  const renderMessageContent = (content: string) => {
    // Replace markdown tags: @[User:Name](userId) and #[Task:Title](taskId)
    const parts = [];
    const combinedRegex = /(@\[(?:User:)?([^\]]+)\]\(([^)]+)\)|#\[(?:Task:)?([^\]]+)\]\(([^)]+)\)|@([A-Za-z0-9_.\s]+))/g;

    let lastIndex = 0;
    let match;

    while ((match = combinedRegex.exec(content)) !== null) {
      // Text before the match
      if (match.index > lastIndex) {
        parts.push(content.substring(lastIndex, match.index));
      }

      if (match[1]?.startsWith('@[')) {
        // User mention: match[2] is Name, match[3] is userId
        const userName = match[2];
        parts.push(
          <span
            key={match.index}
            className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/80 dark:bg-indigo-900/40 border border-indigo-300/60 dark:border-indigo-500/30 rounded-md px-1.5 py-0.5 text-xs align-middle"
          >
            <AtSign className="h-3 w-3" />
            {userName}
          </span>
        );
      } else if (match[1]?.startsWith('#[')) {
        // Task mention: match[4] is Title, match[5] is taskId
        const taskTitle = match[4];
        const taskId = match[5];
        const matchedTask = teamTasks.find((t) => t.id === taskId);

        parts.push(
          <Link
            key={match.index}
            href={`/tasks/${taskId}`}
            className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-0.5 text-xs transition-colors my-0.5 align-middle shadow-2xs"
          >
            <CheckSquare className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{taskTitle}</span>
            {matchedTask && (
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                ({matchedTask.status.replace(/_/g, ' ')})
              </span>
            )}
            <ExternalLink className="h-2.5 w-2.5 opacity-60 ml-0.5" />
          </Link>
        );
      } else if (match[6]) {
        // Simple @Name
        const name = match[6].trim();
        parts.push(
          <span
            key={match.index}
            className="inline-flex items-center gap-0.5 font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100/80 dark:bg-indigo-900/40 border border-indigo-300/60 dark:border-indigo-500/30 rounded px-1 text-xs"
          >
            @{name}
          </span>
        );
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      parts.push(content.substring(lastIndex));
    }

    return parts;
  };

  // Filtered members for autocomplete
  const teamMembers = selectedTeam?.members?.map((m) => m.user) || [];
  const filteredMembers = teamMembers.filter((u) =>
    u.name.toLowerCase().includes(mentionQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  const filteredTasks = teamTasks.filter((t) =>
    t.title.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  return (
    <div className="flex h-[calc(100vh-6.5rem)] md:h-[calc(100vh-8rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-sm">
      {/* 1. Left Channels Sidebar (Teams user is a member of) - Full width on mobile when no team is selected */}
      <div className={`w-full md:w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex-col shrink-0 ${selectedTeam ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MessageSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Team Channels
            </h2>
            <p className="text-xxs text-slate-500 dark:text-slate-400">Teams you belong to</p>
          </div>
          <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-xxs font-bold text-slate-700 dark:text-slate-300">
            {teams.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {isLoadingTeams ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner size="sm" />
            </div>
          ) : teams.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 dark:text-slate-500 space-y-2">
              <Users className="h-6 w-6 mx-auto text-slate-300 dark:text-slate-700" />
              <p>You are not a member of any team channels yet.</p>
              <p className="text-xxs">Ask your Manager to add you to a team roster.</p>
            </div>
          ) : (
            teams.map((t) => {
              const isSelected = selectedTeam?.id === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeam(t)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Hash className={`h-4 w-4 shrink-0 ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`} />
                    <span className="truncate">{t.name}</span>
                  </span>
                  {t.managerId === currentUser?.id && (
                    <span
                      title="You manage this team"
                      className={`shrink-0 ml-1.5 p-0.5 rounded ${
                        isSelected ? 'bg-indigo-500 text-amber-300' : 'text-amber-500'
                      }`}
                    >
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* User Status Bar in Bottom Left */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <Avatar name={currentUser?.name || 'User'} size="sm" />
          <div className="truncate">
            <p className="font-bold text-slate-900 dark:text-slate-200 truncate leading-tight">
              {currentUser?.name}
            </p>
            <p className="text-xxs text-slate-400 dark:text-slate-500 truncate">{currentUser?.role}</p>
          </div>
        </div>
      </div>

      {/* 2. Main Chat Room - Full width on mobile when team is selected */}
      <div className={`flex-1 flex-col bg-white dark:bg-slate-950 overflow-hidden ${!selectedTeam ? 'hidden md:flex' : 'flex'}`}>
        {!selectedTeam ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 dark:text-slate-600 space-y-3">
            <MessageSquare className="h-12 w-12 text-slate-300 dark:text-slate-700" />
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">No Channel Selected</h3>
            <p className="text-xs max-w-sm">Select a team channel from the list to start communicating and collaborating with your team.</p>
          </div>
        ) : (
          <>
            {/* Channel Top Header */}
            <div className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between shrink-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xs">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Mobile Back Button to Channels List */}
                <button
                  onClick={() => setSelectedTeam(null)}
                  className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  title="Back to Channels list"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50 shrink-0 hidden sm:block">
                  <Hash className="h-5 w-5" />
                </div>
                <div className="min-w-0 truncate">
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2 truncate">
                    <span className="truncate">{selectedTeam.name}</span>
                    {selectedTeam.manager && (
                      <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-normal text-amber-600 dark:text-amber-400/90 ml-1 shrink-0">
                        <Crown className="h-3 w-3" />
                        <span className="hidden sm:inline">Manager: </span>{selectedTeam.manager.name}
                      </span>
                    )}
                  </h1>
                  <p className="text-xxs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 sm:gap-2">
                    <span>{selectedTeam.members?.length || 0} members</span>
                    <span>•</span>
                    <span>{teamTasks.length} tasks</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/team`}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Team Workload</span>
                </Link>
              </div>
            </div>

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {isLoadingMessages ? (
                <div className="flex justify-center py-20">
                  <LoadingSpinner size="md" />
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-16 space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Welcome to #{selectedTeam.name}!
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    This is the dedicated channel for the <strong>{selectedTeam.name}</strong> team. 
                    Type <strong>@</strong> to mention a team member or <strong>#</strong> to link a task!
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const isAuthor = m.userId === currentUser?.id;
                  const isManagerOrAdmin =
                    currentUser?.role === 'SUPER_ADMIN' ||
                    currentUser?.role === 'COMPANY_ADMIN' ||
                    selectedTeam.managerId === currentUser?.id;

                  const isSupportAlert = m.content.startsWith('[SUPPORT_ALERT:');

                  if (isSupportAlert) {
                    // Supports pipe format: [SUPPORT_ALERT:taskId|priority|title|assignee|due|actor]
                    // And backwards-compatible colon format: [SUPPORT_ALERT:taskId:priority]
                    const pipeMatch = m.content.match(/^\[SUPPORT_ALERT:([^|]+)\|([^|]+)\|([^|]+)\|([^|]+)\|([^|]+)\|([^\]]+)\]/);
                    const colonMatch = !pipeMatch ? m.content.match(/^\[SUPPORT_ALERT:([^:]+):([^\]]+)\]\s*([\s\S]*)$/) : null;

                    let taskId = '';
                    let priority = 'HIGH';
                    let taskTitle = '';
                    let assigneeName = 'Unassigned';
                    let dueDate = '';
                    let flaggedBy = m.user?.name || 'Team Member';

                    if (pipeMatch) {
                      taskId = pipeMatch[1];
                      priority = pipeMatch[2];
                      taskTitle = pipeMatch[3];
                      assigneeName = pipeMatch[4];
                      dueDate = pipeMatch[5];
                      flaggedBy = pipeMatch[6];
                    } else if (colonMatch) {
                      taskId = colonMatch[1];
                      priority = colonMatch[2];
                      // Extract title and details from colon format text if present
                      const body = colonMatch[3];
                      const titleMatch = body.match(/Task \*\*"([^"]+)"\*\*/);
                      if (titleMatch) taskTitle = titleMatch[1];
                      const assigneeMatch = body.match(/• \*\*Assignee:\*\*\s*([^\n]+)/);
                      if (assigneeMatch) assigneeName = assigneeMatch[1].trim();
                      const dueMatch = body.match(/• \*\*Due Date:\*\*\s*([^\n]+)/);
                      if (dueMatch) dueDate = dueMatch[1].trim();
                      const flaggedMatch = body.match(/• \*\*Flagged By:\*\*\s*([^\n]+)/);
                      if (flaggedMatch) flaggedBy = flaggedMatch[1].trim();
                    }

                    return (
                      <div
                        key={m.id}
                        className="group relative rounded-2xl border border-red-200 dark:border-red-900/50 bg-gradient-to-br from-red-50/80 via-white to-amber-50/40 dark:from-red-950/20 dark:via-slate-900 dark:to-amber-950/10 p-5 shadow-xs transition-all my-2"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 shrink-0 shadow-2xs">
                              <AlertTriangle className="h-5 w-5" />
                            </div>

                            <div className="space-y-2 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 rounded-md bg-red-600 text-white px-2 py-0.5 text-xxs font-extrabold tracking-wide uppercase shadow-2xs">
                                  Support Required
                                </span>
                                <span className={`rounded-md px-2 py-0.5 text-xxs font-bold uppercase tracking-wider ${
                                  priority === 'URGENT'
                                    ? 'bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300'
                                    : priority === 'HIGH'
                                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                }`}>
                                  {priority} Priority
                                </span>
                                <span className="text-xxs text-slate-400 dark:text-slate-500">
                                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>

                              <div>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                                  {taskTitle || 'Task Needs Immediate Assistance'}
                                </h4>
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                                  Assistance has been requested by <strong className="font-semibold text-slate-800 dark:text-slate-200">{flaggedBy}</strong>.
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
                                <span className="flex items-center gap-1">
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">Assignee:</span> {assigneeName}
                                </span>
                                {dueDate && (
                                  <span className="flex items-center gap-1">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">Due:</span> {dueDate}
                                  </span>
                                )}
                              </div>

                              {taskId && (
                                <div className="pt-2">
                                  <Link
                                    href={`/tasks/${taskId}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs transition-colors"
                                  >
                                    <CheckSquare className="h-3.5 w-3.5" />
                                    <span>View & Resolve Task</span>
                                  </Link>
                                </div>
                              )}
                            </div>
                          </div>

                          {(isAuthor || isManagerOrAdmin) && (
                            <button
                              onClick={() => handleDeleteMessage(m.id)}
                              className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-all shrink-0"
                              title="Delete alert message"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className="group flex items-start gap-3.5 rounded-xl p-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40"
                    >
                      <Avatar name={m.user?.name || 'User'} size="md" />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {m.user?.name}
                          </span>
                          {m.user?.role && (
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                              {m.user.role}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <div className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed break-words whitespace-pre-wrap">
                          {renderMessageContent(m.content)}
                        </div>
                      </div>

                      {(isAuthor || isManagerOrAdmin) && (
                        <button
                          onClick={() => handleDeleteMessage(m.id)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-all shrink-0"
                          title="Delete message"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Mention Autocomplete Popup */}
            {showAutocomplete && (
              <div className="mx-6 mb-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 max-h-48 overflow-y-auto space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                  Mention Team Member or Task
                </p>
                {filteredMembers.length === 0 && filteredTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 px-2 py-1">No matching members or tasks</p>
                ) : (
                  <>
                    {filteredMembers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => insertUserMention(u)}
                        className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-800 dark:text-slate-200 transition-colors"
                      >
                        <Avatar name={u.name} size="sm" />
                        <span className="font-bold">{u.name}</span>
                        <span className="text-[10px] text-slate-400">({u.email})</span>
                      </button>
                    ))}
                    {filteredTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => insertTaskMention(t)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-800 dark:text-slate-200 transition-colors"
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-indigo-500" />
                        <span className="font-bold truncate">{t.title}</span>
                        <span className="text-[10px] text-slate-400">({t.status})</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Helper Action Buttons Row */}
            <div className="px-6 py-1.5 border-t border-slate-100 dark:border-slate-800/60 flex items-center gap-2 text-xs">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowMemberPicker(!showMemberPicker);
                    setShowTaskPicker(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 transition-colors text-xs font-semibold"
                >
                  <AtSign className="h-3.5 w-3.5 text-indigo-500" />
                  Mention Member
                </button>

                {showMemberPicker && (
                  <div className="absolute bottom-full mb-2 left-0 w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-2 max-h-48 overflow-y-auto space-y-1 z-30">
                    <p className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Team Members</p>
                    {teamMembers.map((u) => (
                      <button
                        key={u.id}
                        onClick={() => insertUserMention(u)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-800 dark:text-slate-200"
                      >
                        <Avatar name={u.name} size="sm" />
                        <span className="font-semibold truncate">{u.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowTaskPicker(!showTaskPicker);
                    setShowMemberPicker(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 transition-colors text-xs font-semibold"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-indigo-500" />
                  Link Task
                </button>

                {showTaskPicker && (
                  <div className="absolute bottom-full mb-2 left-0 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-3 z-30 space-y-2.5">
                    {/* Header and Counts */}
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Link Task ({teamTasks.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowTaskPicker(false)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Search Bar */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={taskPickerSearch}
                        onChange={(e) => setTaskPickerSearch(e.target.value)}
                        placeholder="Search tasks..."
                        className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 transition-colors"
                      />
                      {taskPickerSearch && (
                        <button
                          type="button"
                          onClick={() => setTaskPickerSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Status Selector Chips */}
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        { key: 'NOT_STARTED', label: 'Not Started' },
                        { key: 'IN_PROGRESS', label: 'In Progress' },
                        { key: 'SUPPORT_REQUIRED', label: 'Support Required' },
                        { key: 'COMPLETE', label: 'Complete' },
                      ].map((st) => {
                        const isSelected = taskPickerStatuses.includes(st.key);
                        return (
                          <button
                            key={st.key}
                            type="button"
                            aria-label={`Filter by ${st.label}`}
                            onClick={() => {
                              setTaskPickerStatuses((prev) =>
                                prev.includes(st.key)
                                  ? prev.filter((k) => k !== st.key)
                                  : [...prev, st.key]
                              );
                            }}
                            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border transition-all ${
                              isSelected
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-xs'
                                : 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 hover:text-slate-700 dark:hover:text-slate-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Filtered Task List */}
                    <div className="max-h-52 overflow-y-auto space-y-1 divide-y divide-slate-100 dark:divide-slate-800/60 pr-0.5">
                      {teamTasks.filter((t) => {
                        if (taskPickerStatuses.length > 0 && !taskPickerStatuses.includes(t.status)) return false;
                        if (!taskPickerSearch.trim()) return true;
                        return t.title.toLowerCase().includes(taskPickerSearch.trim().toLowerCase());
                      }).length === 0 ? (
                        <p className="text-xs text-slate-400 dark:text-slate-500 px-2 py-3 text-center italic">
                          No matching tasks found.
                        </p>
                      ) : (
                        teamTasks
                          .filter((t) => {
                            if (taskPickerStatuses.length > 0 && !taskPickerStatuses.includes(t.status)) return false;
                            if (!taskPickerSearch.trim()) return true;
                            return t.title.toLowerCase().includes(taskPickerSearch.trim().toLowerCase());
                          })
                          .map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => insertTaskMention(t)}
                              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-800 dark:text-slate-200 transition-colors"
                            >
                              <span className="font-semibold truncate">{t.title}</span>
                              <StatusBadge status={t.status} className="shrink-0 text-[10px] scale-90 origin-right" />
                            </button>
                          ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Message Input Box */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <form onSubmit={handleSendMessage} className="flex items-end gap-3">
                <div className="flex-1 relative rounded-xl border border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
                  <textarea
                    ref={inputRef}
                    value={messageContent}
                    onChange={handleInputChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={`Message #${selectedTeam.name}... (Type @ to mention, # to link task)`}
                    rows={2}
                    className="w-full bg-transparent px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={!messageContent.trim() || isSending}
                  isLoading={isSending}
                  className="h-10 px-4 shrink-0"
                >
                  <Send className="h-4 w-4 mr-1" />
                  Send
                </Button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
