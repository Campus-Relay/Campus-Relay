import { after } from "next/server";
import { aiConfigured, moderateWithAI, selectGuidesWithAI, type CandidateGuide } from "@/lib/ai";
import { topics } from "@/lib/catalog";
import { sendGuideMatchEmail } from "@/lib/email";
import { serviceDatabase } from "@/lib/supabase/service";

type MatchPayload = {
  slots: number;
  question?: {
    id: string;
    slug: string;
    title: string;
    body: string;
    primary_topic: string;
    university_name: string | null;
    language: string | null;
  };
  candidates: CandidateGuide[];
};

function topicLabel(slug: string) {
  return topics.find((item) => item.slug === slug)?.name ?? slug;
}

const warned = new Set<string>();
function warnOnce(message: string) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}

/** Explains in one line why automated publishing is off, for the server logs. */
function warnIfUnavailable(adminDb: unknown) {
  if (!process.env.DEEPSEEK_API_KEY?.trim()) {
    warnOnce("AI moderation is off: set DEEPSEEK_API_KEY in the deployment environment.");
  }
  if (!adminDb) {
    warnOnce("AI moderation is off: set SUPABASE_SERVICE_ROLE_KEY in the deployment environment.");
  }
}

export async function matchAndNotifyGuides(
  questionId: string,
  options: { slots?: number; allowEscalation?: boolean } = {},
) {
  const adminDb = serviceDatabase();
  if (!adminDb) return { notified: 0, emailsSent: 0 };

  const slots = options.slots ?? 3;
  const allowEscalation = Boolean(options.allowEscalation);
  const { data, error } = await adminDb.rpc("relay_system_match_candidates", {
    target: questionId,
    max_slots: slots,
    allow_escalation: allowEscalation,
  });

  const payload = data as MatchPayload | null;
  if (error) warnOnce(`Guide candidate lookup failed (${error.code || "database"}).`);
  if (error || !payload || !payload.question || !payload.slots || !payload.candidates?.length) {
    return { notified: 0, emailsSent: 0 };
  }

  // Rank in the app too, so a slow or unavailable AI call still picks the best fit.
  const { selectedIds, reason } = await selectGuidesWithAI({
    question: payload.question,
    candidates: payload.candidates,
    slots: payload.slots,
  });
  if (!selectedIds.length) return { notified: 0, emailsSent: 0 };

  const notifiedResult = await adminDb.rpc("relay_system_notify_guides", {
    target: questionId,
    guide_ids: selectedIds,
    notice_kind: "matched_question",
    allow_escalation: allowEscalation,
  });
  if (notifiedResult.error || !Array.isArray(notifiedResult.data)) {
    if (notifiedResult.error) warnOnce(`Guide notification failed (${notifiedResult.error.code || "database"}).`);
    return { notified: 0, emailsSent: 0 };
  }

  const recipients = notifiedResult.data as Array<{
    user_id: string;
    email: string;
    display_name: string;
  }>;

  const emailResults = await Promise.all(
    recipients.map((recipient) =>
      sendGuideMatchEmail({
        to: recipient.email,
        guideName: recipient.display_name,
        questionTitle: payload.question!.title,
        questionSlug: payload.question!.slug,
        campusName: payload.question!.university_name,
        topicName: topicLabel(payload.question!.primary_topic),
        reason,
      }),
    ),
  );

  return {
    notified: recipients.length,
    emailsSent: emailResults.filter(Boolean).length,
  };
}

export async function notifyExistingQuestionMatchesByEmail(questionId: string) {
  const adminDb = serviceDatabase();
  if (!adminDb || !process.env.RESEND_API_KEY?.trim()) return 0;

  const { data: question } = await adminDb
    .from("questions")
    .select("id,slug,title,primary_topic,university_id")
    .eq("id", questionId)
    .maybeSingle();
  if (!question) return 0;

  const [{ data: uni }, { data: recentNotices }] = await Promise.all([
    question.university_id
      ? adminDb.from("universities").select("name").eq("id", question.university_id).maybeSingle()
      : Promise.resolve({ data: null }),
    adminDb
      .from("notifications")
      .select("recipient_id")
      .eq("question_id", questionId)
      .eq("kind", "matched_question")
      .gte("created_at", new Date(Date.now() - 60_000).toISOString()),
  ]);

  const ids = (recentNotices ?? []).map((row) => row.recipient_id as string);
  if (!ids.length) return 0;

  const { data: profiles } = await adminDb
    .from("profiles")
    .select("id,display_name")
    .in("id", ids);
  const nameById = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]));

  let sentCount = 0;
  for (const id of ids) {
    const { data: userRes } = await adminDb.auth.admin.getUserById(id);
    const email = userRes?.user?.email;
    if (!email) continue;
    const ok = await sendGuideMatchEmail({
      to: email,
      guideName: nameById.get(id) ?? "Guide",
      questionTitle: question.title,
      questionSlug: question.slug,
      campusName: uni?.name ?? null,
      topicName: topicLabel(question.primary_topic),
      reason: "Matched based on your university, topic expertise, and guide track record.",
    });
    if (ok) sentCount += 1;
  }
  return sentCount;
}

export async function processSubmittedQuestion(input: {
  slug: string;
  title: string;
  body: string;
  topic: string;
}): Promise<{ status: "approved" | "rejected" | "pending"; reason?: string }> {
  const adminDb = serviceDatabase();
  warnIfUnavailable(adminDb);
  if (!adminDb || !aiConfigured()) {
    return { status: "pending" };
  }

  const { data: question } = await adminDb
    .from("questions")
    .select("id")
    .eq("slug", input.slug)
    .maybeSingle();
  if (!question?.id) return { status: "pending" };

  const verdict = await moderateWithAI({
    item: "question",
    title: input.title,
    body: input.body,
    topic: topicLabel(input.topic),
  });

  if (!verdict || verdict.decision === "pending") {
    return { status: "pending" };
  }

  const applied = await adminDb.rpc("relay_system_apply_verdict", {
    target: question.id,
    item: "question",
    decision: verdict.decision,
    reason_value: `[AI Auto-Moderation] ${verdict.reason}`,
    content: { title: input.title.trim(), body: input.body.trim() },
  });

  if (applied.error || !applied.data) {
    if (applied.error) warnOnce(`Question moderation write failed (${applied.error.code || "database"}).`);
    return { status: "pending" };
  }

  if (verdict.decision === "approved") {
    after(async () => {
      await matchAndNotifyGuides(question.id);
    });
  }

  return { status: verdict.decision, reason: verdict.reason };
}

export async function processSubmittedAnswer(input: {
  id: string;
  questionTitle?: string;
  body: string;
  answerType: string;
  sources: string[];
}): Promise<{ status: "approved" | "rejected" | "pending"; reason?: string }> {
  const adminDb = serviceDatabase();
  warnIfUnavailable(adminDb);
  if (!adminDb || !aiConfigured()) return { status: "pending" };

  const verdict = await moderateWithAI({
    item: "answer",
    title: input.questionTitle,
    body: input.body,
    answerType: input.answerType,
    sources: input.sources,
  });

  if (!verdict || verdict.decision === "pending") {
    return { status: "pending" };
  }

  const applied = await adminDb.rpc("relay_system_apply_verdict", {
    target: input.id,
    item: "answer",
    decision: verdict.decision,
    reason_value: `[AI Auto-Moderation] ${verdict.reason}`,
    content: { body: input.body.trim(), answer_type: input.answerType, sources: input.sources },
  });

  if (applied.error) warnOnce(`Answer moderation write failed (${applied.error.code || "database"}).`);
  if (applied.error || !applied.data) return { status: "pending" };
  return { status: verdict.decision, reason: verdict.reason };
}

export async function processSubmittedComment(input: {
  id: string;
  body: string;
}): Promise<{ status: "approved" | "rejected" | "pending"; reason?: string }> {
  const adminDb = serviceDatabase();
  warnIfUnavailable(adminDb);
  if (!adminDb || !aiConfigured()) return { status: "pending" };

  const verdict = await moderateWithAI({
    item: "comment",
    body: input.body,
  });

  if (!verdict || verdict.decision === "pending") {
    return { status: "pending" };
  }

  const applied = await adminDb.rpc("relay_system_apply_verdict", {
    target: input.id,
    item: "comment",
    decision: verdict.decision,
    reason_value: `[AI Auto-Moderation] ${verdict.reason}`,
    content: { body: input.body.trim() },
  });

  if (applied.error) warnOnce(`Comment moderation write failed (${applied.error.code || "database"}).`);
  if (applied.error || !applied.data) return { status: "pending" };
  return { status: verdict.decision, reason: verdict.reason };
}

export async function runGuideFollowupSweep() {
  const adminDb = serviceDatabase();
  if (!adminDb) return { ok: false as const, reminders: 0, escalations: 0, emailsSent: 0 };

  const { data, error } = await adminDb.rpc("relay_system_pending_followups");
  if (error || !Array.isArray(data)) {
    return { ok: false as const, reminders: 0, escalations: 0, emailsSent: 0 };
  }

  let reminders = 0;
  let escalations = 0;
  let emailsSent = 0;

  for (const row of data as Array<{
    question_id: string;
    slug: string;
    title: string;
    primary_topic: string;
    university_name: string | null;
    needs_escalation: boolean;
    remind_guides: Array<{ user_id: string; display_name: string }>;
  }>) {
    const guideIds = (row.remind_guides ?? []).map((g) => g.user_id);
    if (guideIds.length > 0) {
      const notified = await adminDb.rpc("relay_system_notify_guides", {
        target: row.question_id,
        guide_ids: guideIds,
        notice_kind: "match_followup",
        allow_escalation: false,
      });
      if (!notified.error && Array.isArray(notified.data)) {
        const recipients = notified.data as Array<{ user_id: string; email: string; display_name: string }>;
        reminders += recipients.length;
        const sent = await Promise.all(
          recipients.map((recipient) =>
            sendGuideMatchEmail({
              to: recipient.email,
              guideName: recipient.display_name,
              questionTitle: row.title,
              questionSlug: row.slug,
              campusName: row.university_name,
              topicName: topicLabel(row.primary_topic),
              reason: "This question still has no answers yet and your experience would really help.",
              isFollowup: true,
            }),
          ),
        );
        emailsSent += sent.filter(Boolean).length;
      }
    }

    if (row.needs_escalation) {
      const escalated = await matchAndNotifyGuides(row.question_id, {
        slots: 2,
        allowEscalation: true,
      });
      escalations += escalated.notified;
      emailsSent += escalated.emailsSent;
    }
  }

  return { ok: true as const, reminders, escalations, emailsSent };
}
