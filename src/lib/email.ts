import nodemailer from 'nodemailer';

interface SendEmailParams {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail({ to, subject, text, html }: SendEmailParams) {
  const isEnabled = process.env.EMAIL_ENABLED === 'true';

  // Keep email opt-in so local dev and CI never accidentally dispatch real mail.
  if (!isEnabled) {
    console.log(`[Email Dispatch Mocked] To: ${to} | Subject: ${subject}`);
    return true;
  }

  const host = process.env.SMTP_HOST || 'localhost';
  const port = parseInt(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.EMAIL_FROM || 'no-reply@teammanager.internal';

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      // Port 465 uses implicit TLS; 587/25 upgrade via STARTTLS.
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });

    await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html: html || text.replace(/\n/g, '<br>'),
    });

    return true;
  } catch (error) {
    console.error('Nodemailer SMTP delivery error:', error);
    // Graceful fallback: do not throw to prevent API crash
    return false;
  }
}
