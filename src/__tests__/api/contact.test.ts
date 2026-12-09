import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '@/app/api/contact/route';
import { sendEmail } from '@/lib/email';

vi.mock('@/lib/email', () => ({
  sendEmail: vi.fn().mockResolvedValue(true),
}));

describe('Contact API Endpoint (POST /api/contact)', () => {
  const originalEnquiryEmail = process.env.CONTACT_ENQUIRY_EMAIL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONTACT_ENQUIRY_EMAIL = 'enquiries@example.com';
  });

  afterEach(() => {
    if (originalEnquiryEmail === undefined) {
      delete process.env.CONTACT_ENQUIRY_EMAIL;
    } else {
      process.env.CONTACT_ENQUIRY_EMAIL = originalEnquiryEmail;
    }
  });

  it('successfully accepts valid enquiry and dispatches email to admin', async () => {
    const payload = {
      name: 'Sarah Connor',
      email: 'sarah@cyberdyne-logistics.com',
      company: 'Cyberdyne Logistics',
      message: 'We are expanding our fleet to 50 drivers and need shift task tracking.',
    };

    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.message).toContain('Thank you for reaching out');

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'enquiries@example.com',
        subject: '[TeamManager Enquiry] Sarah Connor from Cyberdyne Logistics',
        text: expect.stringContaining('Sarah Connor'),
        html: expect.stringContaining('Cyberdyne Logistics'),
      })
    );
  });

  it('silently ignores spam bots filling the honeypot field without dispatching email', async () => {
    const spamPayload = {
      name: 'Bot Spammer',
      email: 'bot@spam.com',
      company: 'Spam Co',
      message: 'Cheap SEO services',
      honeypot: 'http://spam-link.ru',
    };

    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(spamPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);

    // Email should NOT have been sent
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rejects submissions with missing or short names', async () => {
    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A',
        email: 'valid@example.com',
        company: 'Valid Corp',
        message: 'Valid message for enquiry',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/valid name/i);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rejects submissions with invalid email format', async () => {
    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Valid Name',
        email: 'not-an-email',
        company: 'Valid Corp',
        message: 'Valid message for enquiry',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/valid work email/i);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rejects submissions with missing company name', async () => {
    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Valid Name',
        email: 'valid@example.com',
        company: '',
        message: 'Valid message for enquiry',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/company or organisation name/i);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('rejects submissions with missing or too short message', async () => {
    const req = new Request('http://localhost:3000/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Valid Name',
        email: 'valid@example.com',
        company: 'Valid Corp',
        message: 'Hey',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/brief message/i);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
