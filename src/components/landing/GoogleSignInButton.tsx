'use client';

import Link from 'next/link';

interface GoogleSignInButtonProps {
  size?: 'md' | 'lg';
  className?: string;
  text?: string;
  href?: string;
}

export default function GoogleSignInButton({
  size = 'md',
  className = '',
  text = 'Sign in',
  href = '/login',
}: GoogleSignInButtonProps) {
  const sizeClasses = size === 'lg' ? 'px-6 py-3.5 text-base gap-2.5' : 'px-4 py-2 text-sm gap-2';

  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center rounded-xl bg-indigo-600 font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${sizeClasses} ${className}`}
    >
      <span>{text}</span>
      <svg
        className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  );
}

export { GoogleSignInButton as SignInButton };

