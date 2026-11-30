import nodemailer from 'nodemailer';
import 'dotenv/config';

const transporter = nodemailer.createTransport({
  host: 'smtp.usesendy.com',
  port: 465,
  secure: true,
  auth: {
    user: 'apikey',
    pass: process.env.USESEND_API_KEY,
  },
});

export interface MailInput {
  to: string;
  subject: string;
  html: string;
}

export interface MailResult {
  status: 'success' | 'error';
  data: nodemailer.SentMessageInfo | null;
  message: string;
}

export const sendPasswordResetMail = async (mail: MailInput): Promise<MailResult> => {
  // The relay rejects a blank From with an unhelpful 554, so fail with the real cause.
  if (!process.env.MAIL_FROM?.trim()) throw new Error('MAIL_FROM is not set');

  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
  });

  if (info.accepted.length === 0) {
    return { status: 'error', data: null, message: 'Failed to send email' };
  }

  return { status: 'success', data: info, message: 'Email sent successfully' };
};
