// Sends the password-reset link through Brevo. Without a Brevo key (local development) the link
// is printed to the server log.
import type { Config } from "../config.js";

export type SendResetMail = (to: string, link: string) => Promise<void>;

export const resetMailer =
  (config: Config): SendResetMail =>
  async (to, link) => {
    if (!config.BREVO_API_KEY || !config.MAIL_FROM) {
      console.log(`Password reset link for ${to}: ${link}`);
      return;
    }
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": config.BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        sender: { email: config.MAIL_FROM, name: "Ticket Alerts" },
        to: [{ email: to }],
        subject: "Reset your Ticket Alerts password",
        textContent: `Set a new password here. The link works once, for 30 minutes.\n\n${link}\n\nIf you did not ask for this, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Brevo answered HTTP ${res.status}`);
  };
