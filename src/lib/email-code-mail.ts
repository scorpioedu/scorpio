import { requireEnvGroup } from "@/lib/env";

/** Colours match functions/src/templates/theme.ts (the app's dark theme, as hex for email clients). */
function html(code: string) {
  return `<!doctype html><html><body style="margin:0;background:#141518;padding:32px 16px;font-family:Figtree,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:440px;margin:0 auto;background:#1a1b1e;border:1px solid #35343a;border-radius:16px;padding:32px">
<img src="https://scorpioedu.org/email/logo-dark.png" alt="Scorpio" height="28" style="display:block;margin-bottom:24px">
<h1 style="margin:0 0 8px;color:#f0f0f0;font-size:22px">Your sign-up code</h1>
<p style="margin:0 0 20px;color:#c9c9cf;font-size:15px;line-height:1.5">Enter this code in Scorpio to finish creating your account. It expires in 10 minutes.</p>
<div style="background:#2a2836;border-radius:12px;padding:16px;text-align:center;color:#c5b7ff;font-size:34px;font-weight:700;letter-spacing:8px">${code}</div>
<p style="margin:20px 0 0;color:#a0a0a0;font-size:13px;line-height:1.5">If you didn't try to sign up, ignore this email. No account is created without the code.</p>
</div></body></html>`;
}

export async function sendCodeEmail(to: string, code: string) {
  // Against the Auth emulator nothing is mailed, even with a real key in the environment.
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    console.log(`[email-code] emulator: code for ${to} is ${code}`);
    return;
  }
  const { RESEND_API_KEY } = requireEnvGroup("email");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Scorpio <hello@scorpioedu.org>",
      to,
      subject: `${code} is your Scorpio code`,
      html: html(code),
      text: `Your Scorpio sign-up code is ${code}. It expires in 10 minutes. If you didn't try to sign up, ignore this email.`,
      tags: [{ name: "type", value: "signup_code" }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  // The status only: Resend's error body can repeat the recipient address.
  if (!response.ok) throw new Error(`Resend rejected the code email (${response.status})`);
}
