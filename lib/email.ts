import { siteUrl } from "@/lib/supabase/config";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendGuideMatchEmail(input: {
  to: string;
  guideName: string;
  questionTitle: string;
  questionSlug: string;
  campusName: string | null;
  topicName: string;
  reason: string;
  isFollowup?: boolean;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || !input.to) return false;

  const from = (process.env.EMAIL_FROM || "CampusRelay <noreply@mail.campusrelay.online>").trim();
  const baseOrigin = siteUrl.replace(/\/+$/, "");
  const questionUrl = `${baseOrigin}/q/${encodeURIComponent(input.questionSlug)}`;
  const settingsUrl = `${baseOrigin}/settings`;

  const subject = input.isFollowup
    ? `Reminder: A student still needs help — ${input.questionTitle}`
    : input.campusName
      ? `New match (${input.campusName}): ${input.questionTitle}`
      : `New question match: ${input.questionTitle}`;

  const heading = input.isFollowup
    ? "A student is still waiting for an answer"
    : "A student could use your guidance";

  const intro = input.isFollowup
    ? `Hi ${input.guideName}, this question was matched to you earlier and still has no answers yet.`
    : `Hi ${input.guideName}, we matched a new question to you on CampusRelay.`;

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f5f7f3;font-family:Arial,sans-serif;color:#182521;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e1e8e3;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="background:#103d35;padding:20px 24px;color:#ffffff;">
          <strong style="font-size:18px;letter-spacing:-0.03em;">campusrelay<span style="color:#d9f99d;">.</span></strong>
          <p style="margin:8px 0 0;font-size:13px;color:#d9f99d;font-weight:600;">${escapeHtml(heading)}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">${escapeHtml(intro)}</p>
          <div style="background:#f5f7f3;border:1px solid #e1e8e3;border-radius:10px;padding:16px;margin-bottom:16px;">
            <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#465b52;text-transform:uppercase;letter-spacing:0.04em;">
              ${escapeHtml(input.topicName)}${input.campusName ? ` · ${escapeHtml(input.campusName)}` : ""}
            </p>
            <h2 style="margin:0 0 8px;font-size:18px;line-height:1.3;color:#103d35;">${escapeHtml(input.questionTitle)}</h2>
            <p style="margin:0;font-size:13px;color:#465b52;">${escapeHtml(input.reason)}</p>
          </div>
          <a href="${escapeHtml(questionUrl)}" style="display:inline-block;background:#d9f99d;color:#103d35;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:9px;">
            Read &amp; answer question
          </a>
          <p style="margin:20px 0 0;font-size:12px;color:#65746e;line-height:1.5;">
            Fast, reliable answers help incoming students settle in and earn reputation XP.
            Manage your Guide availability or email notifications anytime in <a href="${escapeHtml(settingsUrl)}" style="color:#103d35;">Settings</a>.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    intro,
    "",
    `${input.topicName}${input.campusName ? ` · ${input.campusName}` : ""}`,
    input.questionTitle,
    input.reason,
    "",
    `Answer here: ${questionUrl}`,
    `Manage notification settings: ${settingsUrl}`,
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to: input.to, subject, html, text }),
      signal: AbortSignal.timeout(7000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
