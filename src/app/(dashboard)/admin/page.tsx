'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Users, Shield, Layers, Building2, Activity, ArrowRight, Award } from 'lucide-react';
import { api } from '@/lib/api';

export default function AdminDashboardPage() {
  const [skillsEnabled, setSkillsEnabled] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/api/users/me').catch(() => null),
      api.get('/api/company').catch(() => null),
    ]).then(([me, company]) => {
      if (company && company.skillsEnabled !== undefined) {
        setSkillsEnabled(Boolean(company.skillsEnabled));
      } else if (me && me.skillsEnabled !== undefined) {
        setSkillsEnabled(Boolean(me.skillsEnabled));
      } else {
        setSkillsEnabled(false);
      }
    });
  }, []);

  const sections = [
    {
      title: 'Team Operations Overview',
      description: 'Top-level status of tasks, completion rates, and user workloads per team.',
      href: '/team?all=true',
      icon: Activity,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
    {
      title: 'Company Logo & Settings',
      description: 'Upload custom company logo and manage organisation profile.',
      href: '/admin/company',
      icon: Building2,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10',
    },
    {
      title: 'User Management',
      description: 'Whitelist Google emails, assign roles, shift times, and working hours.',
      href: '/admin/users',
      icon: Users,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10',
    },
    ...(skillsEnabled
      ? [
          {
            title: 'Skills & Qualifications',
            description: 'Define company skills, certifications, and manage staff competencies for task suggestions.',
            href: '/admin/skills',
            icon: Award,
            color: 'text-blue-400',
            bg: 'bg-blue-500/10',
          },
        ]
      : []),
    {
      title: 'Team Rosters & Managers',
      description: 'Create operations teams, assign managers, and manage team membership.',
      href: '/admin/teams',
      icon: Shield,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10',
    },
    {
      title: 'Categories & Processes',
      description: 'Configure task categories and workflow process tags.',
      href: '/admin/categories',
      icon: Layers,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-purple-600 dark:text-purple-400" />
          System Administration
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Configure users, teams, workflows, and access controls</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {sections.map((sec) => (
          <Link
            key={sec.href}
            href={sec.href}
            className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs transition-all duration-200 hover:scale-[1.01] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/80 shadow-xs"
          >
            <div className="flex items-start justify-between">
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${sec.bg} ${sec.color}`}>
                <sec.icon className="h-6 w-6" />
              </div>
              <ArrowRight className="h-5 w-5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {sec.title}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{sec.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
