'use client';

import { signIn } from 'next-auth/react';

export default function LoginPage() {
  const handleSignIn = (provider: 'google' | 'microsoft-entra-id' | 'github') => {
    signIn(provider, { redirectTo: '/dashboard' });
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-radial from-slate-900 via-slate-950 to-black px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/50 p-8 shadow-2xl backdrop-blur-xl transition-all duration-300 hover:border-slate-700/80">
        <div className="flex flex-col items-center space-y-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-500 shadow-lg shadow-indigo-500/20">
            <svg
              className="h-6 w-6 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
            TeamManager
          </h1>
          <p className="text-sm text-slate-400">
            Operations task scheduling & team workload manager.
          </p>
        </div>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            onClick={() => handleSignIn('google')}
            className="group relative flex w-full justify-center items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm font-semibold text-slate-200 shadow-sm transition-all duration-200 hover:bg-slate-900 hover:border-slate-700 hover:text-white hover:scale-[1.01] active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
          >
            {/* Google Logo */}
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M5.266 9.765A7.077 7.077 0 0 1 12 4.909c1.69 0 3.218.6 4.418 1.582l3.51-3.51C17.755 1.054 15.01 0 12 0 7.34 0 3.327 2.682 1.386 6.586l3.88 3.18Z"
              />
              <path
                fill="#4285F4"
                d="M23.727 12.273c0-.818-.073-1.609-.209-2.373H12v4.5h6.6a5.64 5.64 0 0 1-2.45 3.7l3.81 2.95c2.23-2.06 3.767-5.09 3.767-8.777Z"
              />
              <path
                fill="#FBBC05"
                d="M5.266 14.235 1.386 17.41A11.961 11.961 0 0 1 0 12c0-1.95.467-3.79 1.386-5.414l3.88 3.18a7.07 7.07 0 0 0 0 4.47Z"
              />
              <path
                fill="#34A853"
                d="M16.168 18.286A7.012 7.012 0 0 1 12 19.091c-3.11 0-5.8-2.018-6.734-4.856L1.386 17.41C3.327 21.318 7.34 24 12 24c3.08 0 5.69-.99 7.57-2.73l-3.402-2.984Z"
              />
            </svg>
            Sign in with Google
          </button>

          <button
            type="button"
            onClick={() => handleSignIn('microsoft-entra-id')}
            className="group relative flex w-full justify-center items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm font-semibold text-slate-200 shadow-sm transition-all duration-200 hover:bg-slate-900 hover:border-slate-700 hover:text-white hover:scale-[1.01] active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
          >
            {/* Microsoft Logo */}
            <svg className="h-5 w-5" viewBox="0 0 21 21" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
            Sign in with Microsoft
          </button>

          <button
            type="button"
            onClick={() => handleSignIn('github')}
            className="group relative flex w-full justify-center items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm font-semibold text-slate-200 shadow-sm transition-all duration-200 hover:bg-slate-900 hover:border-slate-700 hover:text-white hover:scale-[1.01] active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
          >
            {/* GitHub Logo */}
            <svg className="h-5 w-5 fill-current text-white" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            Sign in with GitHub
          </button>
        </div>

        <div className="mt-8 border-t border-slate-800/80 pt-6 text-center">
          <p className="text-xs text-slate-500">
            Access restricted to authorised organisation emails.
          </p>
        </div>
      </div>
    </main>
  );
}
