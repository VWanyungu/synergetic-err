// Email clients ignore external CSS and CSS variables, so the app's design tokens (globals.css) are inlined as hex values.
const BRAND = '#005b23';
const INK = '#111111';
const MUTED = '#5f5e5a';
const LINE = '#eaeaea';
const SUBTLE = '#f7f6f3';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const passwordResetEmail = (resetUrl: string, logoUrl: string): string => `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:${SUBTLE};font-family:${FONT};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${SUBTLE};padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;">
        <tr><td style="padding:28px 32px 20px;border-bottom:1px solid ${LINE};">
          <img src="${logoUrl}" alt="Synergetic" width="106" height="45" style="display:block;border:0;margin-bottom:12px;">
          <div style="font-size:18px;font-weight:600;color:${BRAND};">Enterprise Risk Register</div>
        </td></tr>
        <tr><td style="padding:28px 32px;color:${INK};font-size:15px;line-height:1.6;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:${INK};">Reset your password</h1>
          <p style="margin:0 0 24px;color:${MUTED};">We received a request to reset the password for your account. Use the button below to choose a new one. This link is valid for 15 minutes.</p>
          <a href="${resetUrl}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">Reset password</a>
          <p style="margin:24px 0 0;font-size:13px;color:${MUTED};">Button not working? Paste this link into your browser:<br><a href="${resetUrl}" style="color:${BRAND};word-break:break-all;">${resetUrl}</a></p>
        </td></tr>
        <tr><td style="padding:16px 32px;border-top:1px solid ${LINE};font-size:12px;color:${MUTED};">
          If you didn't ask for this, you can ignore this email and your password will stay the same.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
