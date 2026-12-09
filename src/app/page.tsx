import type { Metadata } from 'next';
import GoogleSignInButton from '@/components/landing/GoogleSignInButton';
import CompanyEnquiryForm from '@/components/landing/CompanyEnquiryForm';

export const metadata: Metadata = {
  title: 'TeamManager: shift task tracking for logistics and warehouse teams',
  description:
    'See which jobs are done, late or at risk before the shift ends. Task tracking built around cut-off times, shift hours and leave cover.',
};

const todayStatuses = [
  { dot: 'bg-emerald-500', label: 'Done', detail: 'Finished at or before its due time, with how early it was.' },
  { dot: 'bg-amber-500', label: 'Done late', detail: 'Finished, and shows how many minutes past the due time.' },
  { dot: 'bg-orange-500', label: 'At risk', detail: 'Not finished and due within the next 90 minutes.' },
  { dot: 'bg-red-500', label: 'Overdue', detail: 'Past its due time and still open, with how long it has been.' },
  { dot: 'bg-slate-400', label: 'On track', detail: 'Due later in the shift, more than 90 minutes away.' },
];

const loadBands = [
  { bar: 'bg-emerald-500', width: 'w-[55%]', label: 'Under 70%', detail: 'Room to take more on' },
  { bar: 'bg-amber-500', width: 'w-[82%]', label: '70 to 95%', detail: 'Getting full' },
  { bar: 'bg-red-500', width: 'w-full', label: 'Over 95%', detail: 'Overloaded, move something' },
];

export default function LandingPage() {
  return (
    // The landing page is always light. The root layout may add a `dark` class
    // for in-app users, so this page avoids `dark:` variants on purpose.
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight">TeamManager</span>
          </a>

          <nav className="flex items-center gap-2 sm:gap-6">
            <a href="#how-it-works" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 sm:inline">
              How it works
            </a>
            <a href="#contact" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 sm:inline">
              Contact & Access
            </a>
            <GoogleSignInButton />
          </nav>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
              For logistics and warehouse teams
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Know what&apos;s done, what&apos;s late and what&apos;s at risk before the shift ends.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
              Every task in TeamManager has an owner, a due time and an estimate of how long it takes. That&apos;s
              enough to tell a leader which jobs are running behind, which ones are about to, and who still has
              time left on their shift to pick them up.
            </p>

            <div className="mt-10 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <GoogleSignInButton size="lg" text="Sign in with SSO" />
              <a
                href="#contact"
                className="text-base font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500"
              >
                Ask about using it at your company
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Sign-in works for approved work emails via Google, Microsoft, or GitHub SSO. Your company admin adds you.
            </p>
          </div>
        </section>

        <div id="how-it-works" className="mx-auto max-w-6xl space-y-24 px-4 py-24 sm:px-6">
          {/* 1. Today's plan vs actual */}
          <section className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Today&apos;s plan against what actually happened</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">
                The Today screen lists everything due today across every team and checks each task against the clock.
                If the 14:00 dispatch check gets done at 14:20, it says so. If it&apos;s 13:30 and nobody has
                started it, it turns orange.
              </p>
              <p className="mt-4 leading-relaxed text-slate-600">
                You can view it grouped by team, with a progress bar for each one, or as a single timeline running
                from the start of the day to the end.
              </p>
            </div>
            <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200">
              {todayStatuses.map((s) => (
                <li key={s.label} className="flex items-start gap-4 p-4">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${s.dot}`} aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{s.label}</p>
                    <p className="text-sm text-slate-600">{s.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 2. Shift-based capacity */}
          <section className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="lg:order-2">
              <h2 className="text-3xl font-bold tracking-tight">Workload measured in shift hours</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">
                A 09:00 to 17:00 shift with an hour for lunch is seven hours of work, and that&apos;s how
                TeamManager counts it. Each person&apos;s shift times, weekly hours and break length are set by
                their manager, and every task&apos;s estimate is taken off what they have left.
              </p>
              <p className="mt-4 leading-relaxed text-slate-600">
                If someone works across two teams, their hours are added up across both, and each manager can see
                how much of the day the other team has already booked.
              </p>
            </div>
            <div className="space-y-5 rounded-2xl border border-slate-200 p-6 lg:order-1">
              {loadBands.map((b) => (
                <div key={b.label}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold">{b.label}</span>
                    <span className="text-slate-500">{b.detail}</span>
                  </div>
                  <div className="mt-2 h-2.5 rounded-full bg-slate-100">
                    <div className={`h-2.5 rounded-full ${b.bar} ${b.width}`} />
                  </div>
                </div>
              ))}
              <p className="pt-2 text-sm text-slate-500">
                Only work due this week counts towards this week. Jobs due later sit in a separate backlog figure.
              </p>
            </div>
          </section>

          {/* 3. Leave cover */}
          <section className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Leave cover sorted when the leave is booked</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">
                When someone books time off, TeamManager lists the open tasks due while they&apos;re away. They
                choose which ones to hand over and who on their team takes them, all on the same screen.
              </p>
              <p className="mt-4 leading-relaxed text-slate-600">
                Managers can book leave for someone else and move their work in the same way. And if you try to give
                a task to someone who&apos;ll be off on its due date, you get a warning before you save it.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-900">Every reassignment is logged</p>
              <p className="mt-2">
                The task&apos;s history records who had it, who has it now, who moved it, when, and the reason if one
                was given. When someone asks why a job changed hands last Tuesday, the answer is already there.
              </p>
            </div>
          </section>

          {/* Everything else */}
          <section className="border-t border-slate-200 pt-16">
            <h2 className="text-xl font-bold tracking-tight">Also included</h2>
            <p className="mt-3 max-w-3xl leading-relaxed text-slate-600">
              A chat channel for each team, with @mentions and links to tasks. Tasks that wait on other tasks, even
              in other teams. Recurring tasks on daily, weekly or monthly schedules. Confidential tasks where only the
              assignee sees the details. An automatic alert to the team manager when someone marks a task as needing
              support. Productivity reports you can download as Excel files.
            </p>
          </section>
        </div>

        {/* Access / contact */}
        <section id="contact" className="border-t border-slate-200 bg-slate-50">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-start">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Already on a team?</h2>
              <p className="mt-3 leading-relaxed text-slate-600">
                Sign in with your approved work email using Google, Microsoft, or GitHub SSO.
              </p>
              <GoogleSignInButton size="lg" text="Sign in to your account" className="mt-6" />

              <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                <h3 className="font-semibold text-slate-900">How access works</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  If your organisation already uses TeamManager, an administrator or manager adds your work email address to your team.
                  You can then sign in instantly with your approved work Google, Microsoft, or GitHub account.
                </p>
              </div>
            </div>

            <div>
              <CompanyEnquiryForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:justify-between sm:px-6">
          <span>TeamManager</span>
          <a href="#contact" className="hover:text-slate-700">
            Contact & Enquiries
          </a>
        </div>
      </footer>
    </div>
  );
}
