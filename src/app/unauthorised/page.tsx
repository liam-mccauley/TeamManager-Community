'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

function UnauthorisedContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const isConfigError = error === 'Configuration';
  const isNetworkOrDb = error === 'Verification' || isConfigError;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-radial from-slate-900 via-slate-950 to-black px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-red-950 bg-slate-900/50 p-8 shadow-2xl backdrop-blur-xl transition-all duration-300 hover:border-red-900/50">
        <div className="flex flex-col items-center space-y-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-950/60 border border-red-900/30 text-red-500 shadow-lg shadow-red-950/20">
            <svg
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-red-200 via-red-300 to-red-500 bg-clip-text text-transparent">
            {isNetworkOrDb ? 'Connection Error' : 'Access Denied'}
          </h1>
          <p className="text-sm text-slate-400">
            {isConfigError
              ? 'Unable to connect to Google OAuth or database services.'
              : 'Your Google account is not whitelisted.'}
          </p>
        </div>

        <div className="mt-6 space-y-4 border-t border-slate-800/80 pt-6 text-center">
          <p className="text-xs leading-relaxed text-slate-400">
            {isConfigError
              ? 'The server was unable to contact the external authentication or database host. Please check network connectivity and try again.'
              : 'To access TeamManager, your email address must be explicitly authorised. Please contact your administrator to request access for your email.'}
          </p>

          <div className="pt-4">
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl bg-slate-950 border border-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-300 transition-all duration-200 hover:bg-slate-900 hover:text-white hover:border-slate-700"
            >
              Return to Login
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function UnauthorisedPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <UnauthorisedContent />
    </Suspense>
  );
}
