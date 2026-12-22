import { config } from "../config.js";
import { logger } from "../logger.js";

export function isEmailConfigured(): boolean {
  return Boolean(config.RESEND_API_KEY?.trim());
}

export async function sendPasswordResetOtpEmail(toEmail: string, otp: string): Promise<void> {
  const apiKey = config.RESEND_API_KEY?.trim();
  if (!apiKey) {
    if (config.NODE_ENV !== "production") {
      logger.info({ otp, toEmail }, "Email provider not configured (dev mode): password reset OTP generated");
      return;
    }
    throw new Error("EMAIL_NOT_CONFIGURED");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to: [toEmail],
      subject: "Your Twiggy Genie password reset code",
      text: `Your Twiggy Genie verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; background: #FDFBF7; border-radius: 16px; color: #242A26;">
          <h2 style="margin: 0 0 8px; font-size: 20px;">Reset your Twiggy Genie password</h2>
          <p style="margin: 0 0 20px; font-size: 14px; color: #4A524C;">Enter this 6-digit code to create a new password. It expires in 10 minutes.</p>
          <div style="background: #FFFFFF; border: 1px solid #E5E0D6; border-radius: 12px; padding: 16px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 8px; color: #46664B;">${otp}</div>
          <p style="margin: 20px 0 0; font-size: 12px; color: #6E7670;">If you didn't request this, you can safely ignore this email.</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    logger.error({ status: res.status, body: errText.slice(0, 300) }, "Failed to send OTP email via Resend");
    throw new Error("EMAIL_SEND_FAILED");
  }
}
