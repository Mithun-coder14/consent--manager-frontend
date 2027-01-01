// Transactional email through Resend (https://resend.com). Off until RESEND_API_KEY is set.

export const APP_URL = (process.env.APP_URL || 'https://smarantic.com').replace(/\/$/, '')
const FROM = process.env.MAIL_FROM || 'Smarantic <notifications@smarantic.com>'

export const mailEnabled = () => !!process.env.RESEND_API_KEY

const escape = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// One simple, readable layout for every email
export function layout({ heading, lines, button, footnote }) {
  return `<!doctype html><html><body style="margin:0;background:#f6f4ef;font-family:-apple-system,Segoe UI,Inter,Arial,sans-serif;color:#16181d">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #e3dfd5;border-radius:14px">
      <tr><td style="padding:28px 28px 8px;font-family:Georgia,serif;font-size:20px;font-weight:600;color:#0f6e56">Smarantic</td></tr>
      <tr><td style="padding:8px 28px 0;font-family:Georgia,serif;font-size:24px;line-height:1.25;font-weight:600">${escape(heading)}</td></tr>
      ${lines.map(l => `<tr><td style="padding:12px 28px 0;font-size:15px;line-height:1.55;color:#3d424d">${escape(l)}</td></tr>`).join('')}
      ${button ? `<tr><td style="padding:24px 28px 4px"><a href="${escape(button.url)}" style="display:inline-block;background:#0f6e56;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 22px;border-radius:10px">${escape(button.label)}</a></td></tr>` : ''}
      <tr><td style="padding:20px 28px 28px;font-size:12.5px;line-height:1.5;color:#686e7b">${escape(footnote || 'You are receiving this because someone shared an agreement with you on Smarantic.')}</td></tr>
    </table>
  </td></tr></table></body></html>`
}

export async function sendMail({ to, subject, html, replyTo }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Email failed (${response.status}): ${detail.slice(0, 200)}`)
  }
}
