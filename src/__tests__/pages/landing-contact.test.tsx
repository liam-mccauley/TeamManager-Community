import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LandingPage from '@/app/page';
import CompanyEnquiryForm from '@/components/landing/CompanyEnquiryForm';

describe('Landing Page & Company Enquiry Form', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  describe('Landing Page privacy and structure', () => {
    it('does not expose the raw admin email address anywhere in the document', () => {
      const { container } = render(<LandingPage />);
      expect(container.innerHTML).not.toContain('admin@example.com');
      expect(screen.queryByText(/admin@example\.com/i)).not.toBeInTheDocument();
    });

    it('renders hero link anchoring to #contact instead of mailto', () => {
      render(<LandingPage />);
      const askLink = screen.getByRole('link', { name: /Ask about using it at your company/i });
      expect(askLink).toHaveAttribute('href', '#contact');
      expect(askLink.getAttribute('href')).not.toContain('mailto:');
    });

    it('renders contact section with CompanyEnquiryForm', () => {
      render(<LandingPage />);
      expect(screen.getByTestId('company-enquiry-form')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Ask about using it at your company/i })).toBeInTheDocument();
    });
  });

  describe('CompanyEnquiryForm interactions', () => {
    it('validates required fields before submitting', async () => {
      render(<CompanyEnquiryForm />);

      const submitButton = screen.getByRole('button', { name: /Send Enquiry/i });
      fireEvent.click(submitButton);

      // Name validation
      expect(await screen.findByText(/Please enter your full name/i)).toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();

      // Enter name, next should be email
      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alex Morgan' } });
      fireEvent.click(submitButton);
      expect(await screen.findByText(/Please enter a valid work email/i)).toBeInTheDocument();

      // Enter invalid email
      fireEvent.change(screen.getByLabelText(/Work Email/i), { target: { value: 'not-an-email' } });
      fireEvent.click(submitButton);
      expect(await screen.findByText(/Please enter a valid work email/i)).toBeInTheDocument();

      // Enter valid email, next should be company
      fireEvent.change(screen.getByLabelText(/Work Email/i), { target: { value: 'alex@acmelogistics.com' } });
      fireEvent.click(submitButton);
      expect(await screen.findByText(/Please enter your company or organisation/i)).toBeInTheDocument();

      // Enter company, next should be message
      fireEvent.change(screen.getByLabelText(/Company \/ Organisation/i), { target: { value: 'Acme Logistics' } });
      fireEvent.click(submitButton);
      expect(await screen.findByText(/Please provide a brief message/i)).toBeInTheDocument();
    });

    it('successfully submits enquiry and renders confirmation state', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, message: "Thank you for reaching out! We'll get back to you shortly." }),
      });

      render(<CompanyEnquiryForm />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alex Morgan' } });
      fireEvent.change(screen.getByLabelText(/Work Email/i), { target: { value: 'alex@acmelogistics.com' } });
      fireEvent.change(screen.getByLabelText(/Company \/ Organisation/i), { target: { value: 'Acme Logistics' } });
      fireEvent.change(screen.getByLabelText(/How can we help\? \/ Message/i), {
        target: { value: 'We run two 8-hour warehouse shifts and want task tracking.' },
      });

      const submitButton = screen.getByRole('button', { name: /Send Enquiry/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/contact',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({
              name: 'Alex Morgan',
              email: 'alex@acmelogistics.com',
              company: 'Acme Logistics',
              message: 'We run two 8-hour warehouse shifts and want task tracking.',
              honeypot: '',
            }),
          })
        );
      });

      expect(await screen.findByTestId('enquiry-success-state')).toBeInTheDocument();
      expect(screen.getByText(/Enquiry Sent!/i)).toBeInTheDocument();
      expect(screen.getByText(/Acme Logistics/i)).toBeInTheDocument();
      expect(screen.getByText(/alex@acmelogistics.com/i)).toBeInTheDocument();
    });

    it('displays error banner if API returns an error', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'Service temporarily unavailable. Please try again later.' }),
      });

      render(<CompanyEnquiryForm />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alex Morgan' } });
      fireEvent.change(screen.getByLabelText(/Work Email/i), { target: { value: 'alex@acmelogistics.com' } });
      fireEvent.change(screen.getByLabelText(/Company \/ Organisation/i), { target: { value: 'Acme Logistics' } });
      fireEvent.change(screen.getByLabelText(/How can we help\? \/ Message/i), {
        target: { value: 'Enquiry details here' },
      });

      const submitButton = screen.getByRole('button', { name: /Send Enquiry/i });
      fireEvent.click(submitButton);

      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Service temporarily unavailable/i)).toBeInTheDocument();
    });
  });
});
