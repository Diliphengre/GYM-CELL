import tls from 'node:tls';

// --- Email code sending (Admin PIN change) ---
// Whichever key sir adds in Vercel settings works, no code change:
// RESEND_API_KEY (Resend), BREVO_API_KEY (Brevo), or Gmail SMTP with
// GMAIL_USER + GMAIL_APP_PASSWORD. No key = honest error, never a fake
// "mail sent".
export const PIN_CODE_TO = 'heydiliphengre@gmail.com';
const resendKey = () => process.env.RESEND_API_KEY || process.env.RESEND_API_KEYS || '';
export function emailProvider() {
  if (resendKey()) return 'resend';
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return 'gmail';
  return '';
}
function sendGmailSmtp(subject, text, to = PIN_CODE_TO) {
  return new Promise(resolve => {
    const user = process.env.GMAIL_USER, pass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
    const sock = tls.connect(465, 'smtp.gmail.com', { servername: 'smtp.gmail.com' });
    let buf = '', step = 0, done = false;
    const finish = ok => { if (!done) { done = true; try { sock.end(); } catch {} resolve(ok); } };
    sock.setTimeout(15000, () => finish(false));
    sock.on('error', () => finish(false));
    const lines = [
      'EHLO gym-cell-gmc-barmer.vercel.app',
      'AUTH LOGIN',
      Buffer.from(user).toString('base64'),
      Buffer.from(pass).toString('base64'),
      'MAIL FROM:<' + user + '>',
      'RCPT TO:<' + to + '>',
      'DATA',
      'From: GYM CELL <' + user + '>\r\nTo: <' + to + '>\r\nSubject: ' + subject +
        '\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n' + text + '\r\n.',
      'QUIT'
    ];
    const expect = [220, 250, 334, 334, 235, 250, 250, 354, 250, 221];
    sock.on('data', d => {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, idx); buf = buf.slice(idx + 2);
        if (/^\d{3}-/.test(line)) continue; // multiline reply
        const code = parseInt(line.slice(0, 3), 10);
        if (code !== expect[step]) return finish(false);
        if (step >= lines.length) return finish(true);
        sock.write(lines[step++] + '\r\n');
      }
    });
  });
}
// Mail look (Dilip, 2026-12-30): sender name "GYM CELL", app icon big
// at the top inside the mail. The inbox profile photo/avatar next to
// the sender name is NOT set by mail code — Gmail shows it from the
// sender domain (BIMI with own domain + DMARC + verified mark
// certificate) or the sender account profile; onboarding@resend.dev
// is Resend's domain, so its avatar cannot be changed from here.
const EMAIL_ICON = 'https://gym-cell-gmc-barmer.vercel.app/icon-512.png';
function emailHtml(heading, bodyHtml) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;background:#14090d;padding:28px 16px">'
    + '<div style="max-width:480px;margin:0 auto;background:#211016;border:1px solid #7a1020;border-radius:20px;padding:28px 24px;text-align:center;color:#ffffff">'
    + '<img src="' + EMAIL_ICON + '" width="110" height="110" alt="GYM CELL" style="border-radius:50%;display:block;margin:0 auto 14px">'
    + '<div style="font-size:26px;font-weight:900;letter-spacing:1px">GYM CELL</div>'
    + '<div style="font-size:13px;color:#ffd97a;margin:4px 0 18px">Government Medical College, Barmer</div>'
    + '<div style="font-size:17px;font-weight:700;margin-bottom:12px">' + heading + '</div>'
    + bodyHtml
    + '<div style="font-size:12px;color:#c9a7ad;margin-top:22px">TRAIN STRONG \u2022 STAY CONSISTENT</div>'
    + '</div></div>';
}
async function sendEmail(subject, text, html, to = PIN_CODE_TO) {
  // Header-injection guard: subjects/recipients are internal constants
  // today, but never let a CR/LF reach an SMTP/API header if that changes.
  subject = String(subject || '').replace(/[\r\n]+/g, ' ').slice(0, 200);
  to = String(to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false };
  const provider = emailProvider();
  try {
    if (provider === 'resend') {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + resendKey(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'GYM CELL <onboarding@resend.dev>', to: [to], subject, text, html })
      });
      if (!r.ok) { const t = await r.text().catch(() => ''); console.error('Resend email failed', r.status, t.slice(0, 300)); return { ok: false, status: r.status, detail: t.slice(0, 300) }; }
      return { ok: true };
    }
    if (provider === 'brevo') {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: { name: 'GYM CELL', email: process.env.EMAIL_FROM || PIN_CODE_TO }, to: [{ email: to }], subject, textContent: text, htmlContent: html })
      });
      if (!r.ok) { const t = await r.text().catch(() => ''); console.error('Brevo email failed', r.status, t.slice(0, 300)); return { ok: false, status: r.status, detail: t.slice(0, 300) }; }
      return { ok: true };
    }
    if (provider === 'gmail') return { ok: await sendGmailSmtp(subject, text, to) };
  } catch (e) { console.error('Email send error', e && e.message); return { ok: false, detail: String(e && e.message || '') }; }
  return { ok: false };
}
export async function sendPinCodeEmail(code) {
  code = String(code || '').replace(/\D/g, '').slice(0, 6);
  const subject = 'GYM CELL Admin PIN change code';
  const text = 'Your GYM CELL Admin PIN change code is ' + code + '. It is valid for 10 minutes. If you did not ask for this, ignore this email.';
  const html = emailHtml('Admin PIN change code',
    '<div style="font-size:15px;color:#f3d9dd">Your code is</div>'
    + '<div style="font-size:38px;font-weight:900;letter-spacing:8px;color:#ffd97a;margin:10px 0">' + code + '</div>'
    + '<div style="font-size:14px;color:#f3d9dd">Valid for 10 minutes. If you did not ask for this, ignore this email.</div>');
  return sendEmail(subject, text, html);
}
export async function sendPinForgotEmail(code) {
  code = String(code || '').replace(/\D/g, '').slice(0, 6);
  const subject = 'GYM CELL Admin PIN reset code';
  const text = 'You asked to reset your GYM CELL Admin PIN because the PIN was forgotten. Your reset code is ' + code + '. It is valid for 10 minutes and can be used only once. If you did not ask for this, ignore this email — your PIN will not change.';
  const html = emailHtml('Admin PIN reset code',
    '<div style="font-size:15px;color:#f3d9dd">You asked to reset your Admin PIN.<br>Your code is</div>'
    + '<div style="font-size:38px;font-weight:900;letter-spacing:8px;color:#ffd97a;margin:10px 0">' + code + '</div>'
    + '<div style="font-size:14px;color:#f3d9dd">Valid for 10 minutes, one use only.<br>If you did not ask for this, ignore this email — your PIN will not change.</div>');
  return sendEmail(subject, text, html);
}
export async function sendTestEmail() {
  const subject = 'GYM CELL email test';
  const text = 'This is a test email from the GYM CELL app. Email code for Admin PIN change is working. Your PIN has not changed.';
  const html = emailHtml('Email is working \u2705',
    '<div style="font-size:15px;color:#f3d9dd">This is a test email from the GYM CELL app.<br>Email code for Admin PIN change is working.<br>Your PIN has not changed.</div>');
  return sendEmail(subject, text, html);
}

