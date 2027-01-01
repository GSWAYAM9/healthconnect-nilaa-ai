import "server-only";
import { query } from "./db";

/**
 * Email and WhatsApp delivery. Both are optional and switch on when their keys are set:
 *  - Email via Resend: RESEND_API_KEY, EMAIL_FROM (e.g. "HealthConnect <no-reply@nilaaai.com>", domain verified in Resend)
 *  - WhatsApp via Meta WhatsApp Cloud API: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE (an approved
 *    template with one body parameter), WHATSAPP_TEMPLATE_LANG (default en)
 * Every attempt is logged in outbound_messages.
 */
async function log(userId: string | null, channel: string, subject: string, status: string, error?: string) {
  await query(`INSERT INTO outbound_messages (user_id, channel, subject, status, error) VALUES ($1,$2,$3,$4,$5)`, [userId, channel, subject.slice(0, 200), status, error?.slice(0, 300) ?? null]).catch(() => {});
}

export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const whatsappEnabled = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE);

const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendEmail(to: string, subject: string, text: string, userId: string | null = null, link?: string | null): Promise<boolean> {
  if (!emailEnabled()) return false;
  const site = process.env.BETTER_AUTH_URL ?? "";
  const url = link ? (link.startsWith("http") ? link : `${site}${link}`) : site;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#021d3a">
    <p style="font-size:20px;font-weight:800;letter-spacing:1px">HEALTH<span style="color:#0f766e">CONNECT</span></p>
    <h2 style="font-size:18px">${escapeHtml(subject)}</h2><p style="white-space:pre-line;line-height:1.5">${escapeHtml(text)}</p>
    ${url ? `<p><a href="${escapeHtml(url)}" style="background:#0d9488;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">Open HealthConnect</a></p>` : ""}
    <p style="font-size:12px;color:#6b7280">You can turn off email notifications in your HealthConnect profile settings.</p></div>`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text: `${text}\n\n${url}`, html }),
    });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    await log(userId, "email", subject, "sent");
    return true;
  } catch (e) {
    await log(userId, "email", subject, "failed", (e as Error).message);
    return false;
  }
}

/** Sends the approved WhatsApp template with the message as its single parameter. Phone must include the country code. */
export async function sendWhatsApp(phone: string, message: string, userId: string | null = null): Promise<boolean> {
  if (!whatsappEnabled()) return false;
  const to = phone.replace(/[^\d]/g, "");
  if (to.length < 10) { await log(userId, "whatsapp", message, "skipped", "no valid phone"); return false; }
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: to.length === 10 ? `91${to}` : to, type: "template",
        template: { name: process.env.WHATSAPP_TEMPLATE, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" }, components: [{ type: "body", parameters: [{ type: "text", text: message.slice(0, 900) }] }] },
      }),
    });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    await log(userId, "whatsapp", message, "sent");
    return true;
  } catch (e) {
    await log(userId, "whatsapp", message, "failed", (e as Error).message);
    return false;
  }
}
