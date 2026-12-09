'use client';

import React, { useState } from 'react';
import { Send, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export default function CompanyEnquiryForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid work email address.');
      return;
    }
    if (!company.trim()) {
      setErrorMessage('Please enter your company or organisation name.');
      return;
    }
    if (!message.trim() || message.trim().length < 5) {
      setErrorMessage('Please provide a brief message about your team or enquiry.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          message: message.trim(),
          honeypot,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit enquiry. Please try again.');
      }

      setIsSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Something went wrong. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div
        data-testid="enquiry-success-state"
        className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 sm:p-8 text-center space-y-3"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-bold text-slate-900">Enquiry Sent!</h3>
        <p className="text-sm leading-relaxed text-slate-600 max-w-md mx-auto">
          Thank you, <strong className="text-slate-900">{name}</strong>. Your enquiry for{' '}
          <strong className="text-slate-900">{company}</strong> has been received. Our team will review your details and get in touch at{' '}
          <strong className="text-slate-900">{email}</strong> shortly.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => {
              setIsSuccess(false);
              setName('');
              setEmail('');
              setCompany('');
              setMessage('');
              setHoneypot('');
            }}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline underline-offset-4 cursor-pointer"
          >
            Send another message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="company-enquiry-form"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      noValidate
    >
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-xl font-bold tracking-tight text-slate-900">Ask about using it at your company</h3>
        <p className="mt-1 text-xs text-slate-500">
          Tell us about your logistics or warehouse operations and we&apos;ll be in touch to arrange access.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          data-testid="enquiry-error-banner"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 font-medium"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Honeypot field for anti-bot scraping */}
      <div aria-hidden="true" style={{ display: 'none' }}>
        <label htmlFor="enquiry-honeypot">Leave this field blank</label>
        <input
          id="enquiry-honeypot"
          type="text"
          name="honeypot"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="enquiry-name" className="block text-xs font-semibold text-slate-700">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            id="enquiry-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Smith"
            disabled={isSubmitting}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="enquiry-email" className="block text-xs font-semibold text-slate-700">
            Work Email <span className="text-red-500">*</span>
          </label>
          <input
            id="enquiry-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@company.com"
            disabled={isSubmitting}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:opacity-60"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="enquiry-company" className="block text-xs font-semibold text-slate-700">
          Company / Organisation <span className="text-red-500">*</span>
        </label>
        <input
          id="enquiry-company"
          type="text"
          required
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Acme Logistics Ltd"
          disabled={isSubmitting}
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:opacity-60"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="enquiry-message" className="block text-xs font-semibold text-slate-700">
          How can we help? / Message <span className="text-red-500">*</span>
        </label>
        <textarea
          id="enquiry-message"
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your team size, shifts, or what you'd like to achieve..."
          disabled={isSubmitting}
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:opacity-60"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-70 cursor-pointer"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Sending Enquiry...</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send Enquiry</span>
          </>
        )}
      </button>

      <p className="text-center text-xxs text-slate-400">
        We respect your privacy. No spam, ever.
      </p>
    </form>
  );
}
