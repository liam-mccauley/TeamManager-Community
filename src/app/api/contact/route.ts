import { NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const { name, email, company, message, honeypot } = body;

    // Silent rejection for spam bots filling honeypot field
    if (honeypot) {
      return NextResponse.json({ success: true, message: 'Enquiry received.' });
    }

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return NextResponse.json({ error: 'Please provide a valid name (at least 2 characters).' }, { status: 400 });
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: 'Please provide a valid work email address.' }, { status: 400 });
    }

    if (!company || typeof company !== 'string' || company.trim().length < 2) {
      return NextResponse.json({ error: 'Please provide your company or organisation name.' }, { status: 400 });
    }

    if (!message || typeof message !== 'string' || message.trim().length < 5) {
      return NextResponse.json({ error: 'Please provide a brief message explaining your enquiry.' }, { status: 400 });
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedCompany = company.trim();
    const trimmedMessage = message.trim();

    const recipient = process.env.CONTACT_ENQUIRY_EMAIL || process.env.ADMIN_EMAIL;
    if (!recipient) {
      console.warn('[Contact API] Warning: Neither CONTACT_ENQUIRY_EMAIL nor ADMIN_EMAIL is configured.');
      return NextResponse.json({ error: 'Contact email is not configured.' }, { status: 503 });
    }
    const subject = `[TeamManager Enquiry] ${trimmedName} from ${trimmedCompany}`;

    const textContent = [
      `New Company Enquiry received from TeamManager landing page:`,
      ``,
      `Name: ${trimmedName}`,
      `Work Email: ${trimmedEmail}`,
      `Company / Organisation: ${trimmedCompany}`,
      `Submitted: ${new Date().toUTCString()}`,
      ``,
      `Message:`,
      trimmedMessage,
    ].join('\n');

    const htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
        <div style="background-color: #4f46e5; padding: 20px 24px; border-radius: 8px 8px 0 0; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 700;">New TeamManager Company Enquiry</h2>
        </div>
        <div style="padding: 24px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 8px 8px; background-color: #ffffff;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr>
              <td style="padding: 8px 0; font-weight: 600; width: 140px; color: #64748b;">Full Name:</td>
              <td style="padding: 8px 0; color: #0f172a; font-weight: 500;">${trimmedName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 600; color: #64748b;">Work Email:</td>
              <td style="padding: 8px 0;"><a href="mailto:${trimmedEmail}" style="color: #4f46e5; text-decoration: underline;">${trimmedEmail}</a></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 600; color: #64748b;">Company:</td>
              <td style="padding: 8px 0; color: #0f172a; font-weight: 500;">${trimmedCompany}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 600; color: #64748b;">Date & Time:</td>
              <td style="padding: 8px 0; color: #64748b; font-size: 13px;">${new Date().toUTCString()}</td>
            </tr>
          </table>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-top: 16px;">
            <p style="margin: 0 0 8px 0; font-weight: 600; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b;">Enquiry Details / Message:</p>
            <p style="margin: 0; color: #334155; white-space: pre-wrap; font-size: 14px;">${trimmedMessage.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
          </div>
        </div>
      </div>
    `;

    const dispatched = await sendEmail({
      to: recipient,
      subject,
      text: textContent,
      html: htmlContent,
    });

    if (!dispatched) {
      console.warn(`[Contact API] Warning: sendEmail returned false for enquiry from ${trimmedEmail}`);
    }

    return NextResponse.json({
      success: true,
      message: "Thank you for reaching out! We'll get back to you shortly.",
    });
  } catch (err: any) {
    console.error('[Contact API Error]:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred while sending your enquiry. Please try again later.' },
      { status: 500 }
    );
  }
}
