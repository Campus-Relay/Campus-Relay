"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { createHash } from "node:crypto";
import { z } from "zod";
import { requireAdmin, requireMember, destination } from "@/lib/access";
import { database } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { authSchema, profileSchema, questionSchema, answerSchema } from "@/lib/validation";
import { reportReasons } from "@/lib/catalog";
import { authPath, pendingEmailCookie } from "@/lib/auth-flow";
import {
  processSubmittedAnswer,
  processSubmittedComment,
  processSubmittedQuestion,
} from "@/lib/moderation-pipeline";

type ActionState = { error?: string; success?: string };
type MutationResult = { error: { code?: string; message: string } | null };
const value = (form: FormData, key: string) => {
  const entry = form.get(key);
  return typeof entry === "string" ? entry : "";
};
const values = (form: FormData, key: string) => form.getAll(key).filter((entry): entry is string => typeof entry === "string");
const check = (form: FormData, key: string) => value(form, key) === "on";
const uuid = z.uuid();
const safeErrors = /^(Rate limit reached|Sign in to continue|Verify your email|This account is restricted|Finish setting up|Provide|Select valid|Question unavailable|Answer unavailable|Only the question author|Choose|You cannot vote|Moderator access required|Content unavailable|This account cannot be restricted|This anonymous question)/;

function result(response: MutationResult, success: string): ActionState {
  if (!response.error) return { success };
  if (response.error.code === "23505") return { error: "That username is already taken." };
  return { error: safeErrors.test(response.error.message) ? response.error.message : "CampusRelay couldn’t save that change. Check your inputs and try again." };
}

export async function authenticate(_: ActionState, form: FormData): Promise<ActionState> {
  const register = value(form, "mode") === "register";
  const details = (register ? authSchema : authSchema.extend({ password: z.string().min(1).max(128) }))
    .safeParse({ email: value(form, "email").trim(), password: value(form, "password") });
  if (!details.success) return { error: register ? "Enter a valid email address and a password of 8–128 characters." : "Enter your email address and password." };
  const db = await database();
  if (!db) return { error: "Sign-in is currently unavailable." };
  const next = destination(value(form, "next"));
  const guide = value(form, "guide") === "1";
  const emailCookie = await cookies();
  const origin = await siteOrigin();
  const rememberEmail = () => emailCookie.set(pendingEmailCookie, details.data.email, {
    httpOnly: true, secure: origin.startsWith("https://"), sameSite: "lax", path: "/", maxAge: 60 * 60,
  });
  if (register) {
    const callback = new URL(authPath("/auth/confirm", next, guide, { intent: "signup" }), origin);
    const { data, error } = await db.auth.signUp({
      ...details.data, options: { emailRedirectTo: callback.href },
    });
    if (error) return { error: error.status === 429 ? "Too many attempts. Please try again later." : "Registration is currently unavailable. Please try again." };
    if (!data.session) {
      rememberEmail();
      redirect(authPath("/auth/check-email", next, guide));
    }
  } else {
    const { error } = await db.auth.signInWithPassword(details.data);
    if (error?.code === "email_not_confirmed") {
      rememberEmail();
      redirect(authPath("/auth/check-email", next, guide, { notice: "unverified" }));
    }
    if (error) return { error: error.status === 429 ? "Too many attempts. Please try again in a moment." : "Sign-in failed. Check your email and password and try again." };
  }
  const suspended = await db.rpc("relay_account_suspended");
  if (suspended.error || suspended.data) {
    await db.auth.signOut({ scope: "local" });
    if (suspended.error) return { error: "Couldn’t verify your account access. Try again shortly." };
    redirect("/auth/restricted");
  }
  emailCookie.delete(pendingEmailCookie);
  revalidatePath("/", "layout");
  redirect(authPath("/onboarding", next, guide));
}

export async function signOut() {
  const db = await database();
  await db?.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function readFounderNote() {
  const { db } = await requireMember("/notifications");
  const { error } = await db.rpc("relay_read_founder_note");
  if (error) throw new Error("Could not mark the welcome as read");
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
}

export async function saveProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const from = value(form, "from") === "settings" ? "/settings" : "/onboarding";
  const { db } = await requireMember(from, false);
  const checked = profileSchema.safeParse({
    name: value(form, "name"), username: value(form, "username"), bio: value(form, "bio"),
    university: value(form, "university") || null, mode: value(form, "mode"), interests: values(form, "interests"),
    expertise: values(form, "expertise"), language: value(form, "language"),
  });
  if (!checked.success) return { error: checked.error.issues[0].message };
  const data = checked.data;
  const response = result(await db.rpc("relay_save_profile", {
    name_value: data.name, username_value: data.username, bio_value: data.bio, university_value: data.university,
    account_mode: data.mode, interests_value: data.interests, expertise_value: data.expertise,
    available_value: check(form, "available"), notify_value: check(form, "notify"), language_value: data.language,
  }), "Your profile has been saved.");
  if (!response.error) {
    revalidatePath("/", "layout");
    if (from === "/onboarding") redirect(destination(value(form, "next")));
  }
  return response;
}

export async function askQuestion(_: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireMember("/ask");
  const checked = questionSchema.safeParse({
    title: value(form, "title"), body: value(form, "body"), topic: value(form, "topic"),
    university: value(form, "university") || null, extra: values(form, "extra"), language: value(form, "language"),
  });
  if (!checked.success) return { error: checked.error.issues[0].message };
  const data = checked.data;
  const mutation = await db.rpc("relay_create_question", {
    title_value: data.title, body_value: data.body, topic_value: data.topic, university_value: data.university,
    extra_topics: data.extra, language_value: data.language,
  });
  if (mutation.error) return result(mutation, "");
  const slug = String(mutation.data);
  const moderation = await processSubmittedQuestion({
    slug,
    title: data.title,
    body: data.body,
    topic: data.topic,
  });
  revalidatePath("/");
  revalidatePath("/board");
  if (moderation.status === "approved") {
    revalidatePath("/q/" + slug);
    redirect("/q/" + slug + "?posted=approved");
  }
  if (moderation.status === "rejected") {
    redirect("/dashboard?submitted=rejected");
  }
  redirect("/dashboard?submitted=question");
}

export async function askAnonymousQuestion(_: ActionState, form: FormData): Promise<ActionState> {
  const checked = questionSchema.safeParse({
    title: value(form, "title"), body: value(form, "body"), topic: value(form, "topic"),
    university: value(form, "university") || null, extra: values(form, "extra"), language: value(form, "language"),
  });
  if (!checked.success) return { error: checked.error.issues[0].message };
  const db = await database();
  if (!db) return { error: "Posting is currently unavailable." };
  const request = await headers();
  const visitor = (request.get("x-forwarded-for") ?? request.get("x-real-ip") ?? "unknown").split(",")[0].trim();
  const fingerprint = createHash("sha256").update(visitor + "|" + (request.get("user-agent") ?? "")).digest("hex");
  const data = checked.data;
  const mutation = await db.rpc("relay_create_anonymous_question", {
    title_value: data.title, body_value: data.body, topic_value: data.topic, university_value: data.university,
    extra_topics: data.extra, language_value: data.language, fingerprint_value: fingerprint,
  });
  if (mutation.error) return result(mutation, "");
  const slug = String(mutation.data);
  const moderation = await processSubmittedQuestion({
    slug,
    title: data.title,
    body: data.body,
    topic: data.topic,
  });
  revalidatePath("/");
  revalidatePath("/board");
  if (moderation.status === "rejected") {
    return { error: "Your question was not published automatically. Please remove any spam or sensitive personal details and check our guidelines." };
  }
  if (moderation.status === "pending") {
    return { success: "Question submitted for review. It will appear on the board if approved." };
  }
  redirect("/q/" + slug + "?posted=anonymous");
}

export async function editQuestion(q: { id: string; slug: string }, _: ActionState, form: FormData): Promise<ActionState> {
  const path = "/q/" + q.slug;
  const { db } = await requireMember(path);
  const checked = questionSchema.pick({ title: true, body: true }).safeParse({ title: value(form, "title"), body: value(form, "body") });
  if (!checked.success) return { error: checked.error.issues[0].message };
  const response = result(await db.rpc("relay_edit_question", { target: q.id, title_value: checked.data.title, body_value: checked.data.body }), "Question updated.");
  if (!response.error) revalidatePath(path);
  if (!response.error) redirect("/dashboard?submitted=edit");
  return response;
}

export async function saveAnswer(q: { id: string; slug: string }, answer: string | null, _: ActionState, form: FormData): Promise<ActionState> {
  const path = "/q/" + q.slug;
  const { db } = await requireMember(path);
  const checked = answerSchema.safeParse({
    body: value(form, "body"), kind: value(form, "kind"),
    sources: value(form, "sources").split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
  });
  if (!checked.success) return { error: checked.error.issues[0].message };
  const mutation = await db.rpc("relay_save_answer", {
    target: q.id, edit_id: answer, body_value: checked.data.body, type_value: checked.data.kind, source_urls: checked.data.sources,
  });
  if (mutation.error) return result(mutation, "");

  const moderation = mutation.data
    ? await processSubmittedAnswer({
        id: String(mutation.data),
        body: checked.data.body,
        answerType: checked.data.kind,
        sources: checked.data.sources,
      })
    : { status: "pending" as const };

  revalidatePath(path);
  revalidatePath("/board");
  if (moderation.status === "approved") {
    return { success: answer ? "Answer updated and published." : "Answer published to the discussion!" };
  }
  if (moderation.status === "rejected") {
    return { error: "Your answer was not approved automatically. Please review our guidelines and remove any spam or personal info." };
  }
  return { success: answer ? "Edit submitted for moderation." : "Answer submitted for moderation." };
}

export async function submitComment(question: { id: string; slug: string }, answer: string | null, _: ActionState, form: FormData): Promise<ActionState> {
  const path = "/q/" + question.slug;
  const { db } = await requireMember(path);
  const body = value(form, "body").trim();
  if (body.length < 3 || body.length > 2000) return { error: "Comments must be 3 to 2,000 characters." };
  const mutation = await db.rpc("relay_submit_comment", { target: question.id, answer_value: answer, body_value: body });
  if (mutation.error) return result(mutation, "");

  const moderation = mutation.data
    ? await processSubmittedComment({ id: String(mutation.data), body })
    : { status: "pending" as const };

  if (moderation.status === "approved") {
    revalidatePath(path);
    return { success: "Comment published." };
  }
  if (moderation.status === "rejected") {
    return { error: "Your comment was not approved automatically. Please keep replies respectful and on-topic." };
  }
  return { success: "Comment submitted for moderation." };
}

type QuestionCommand = { id: string; slug: string; answer?: string | null } & (
  { type: "vote" | "bookmark"; enabled: boolean } | { type: "accept" | "report" }
);
export async function questionAction(command: QuestionCommand, _: ActionState, form: FormData): Promise<ActionState> {
  const path = "/q/" + command.slug;
  const { db } = await requireMember(path);
  const target = command.id;
  const answer_value = command.answer ?? null;
  if (!uuid.safeParse(target).success || (answer_value && !uuid.safeParse(answer_value).success)) return { error: "This contribution is unavailable." };
  let response: ActionState;
  switch (command.type) {
    case "vote": response = result(await db.rpc("relay_vote", { target, answer_value, enabled: command.enabled }), command.enabled ? "Helpful vote added." : "Helpful vote removed."); break;
    case "bookmark": response = result(await db.rpc("relay_bookmark", { target, enabled: command.enabled }), command.enabled ? "Question saved." : "Question removed from saved."); break;
    case "accept": response = result(await db.rpc("relay_accept", { target, answer_value }), answer_value ? "Answer accepted." : "Acceptance removed."); break;
    case "report": {
      const reason = value(form, "reason");
      const details = value(form, "details").trim();
      if (!Object.hasOwn(reportReasons, reason) || details.length > 1000) return { error: "Select a valid reason and keep the details within 1,000 characters." };
      response = result(await db.rpc("relay_report", { target, answer_value, reason_value: reason, details_value: details }), "Report sent to the moderators.");
      break;
    }
  }
  if (!response.error) {
    revalidatePath(path);
    if (command.type === "bookmark") revalidatePath("/saved");
  }
  return response;
}

export async function readNotification(id: string | null) {
  const { db } = await requireMember("/notifications");
  const response = await db.rpc("relay_read_notification", { target: id });
  if (response.error) throw new Error("Notification update failed");
  revalidatePath("/notifications");
}

export async function requestDeletion(_: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireMember("/settings");
  if (!check(form, "confirm")) return { error: "Confirm that you want to request deletion." };
  const response = result(await db.rpc("relay_request_deletion"), "Your deletion request has been recorded.");
  if (!response.error) revalidatePath("/settings");
  return response;
}

export async function moderate(_: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const target = value(form, "target");
  const operation = value(form, "operation");
  const reason = value(form, "reason").trim();
  if (!uuid.safeParse(target).success || reason.length < 5 || reason.length > 2000) return { error: "Enter a valid content ID and a reason of 5–2,000 characters." };
  let response: ActionState;
  if (operation === "verified" || operation === "needs_changes") {
    const due = value(form, "due");
    if (!z.iso.date().safeParse(due).success) return { error: "Enter a review due date." };
    response = result(await db.rpc("relay_review", { target, result_value: operation, reason_value: reason, due_value: due + "T23:59:59+08:00" }), "Review recorded.");
  } else {
    if (!["hide", "restore", "resolve", "restrict", "unrestrict"].includes(operation)) return { error: "Choose a moderation action." };
    response = result(await db.rpc("relay_moderate", { target, operation, reason_value: reason }), "Moderation action recorded.");
  }
  if (!response.error) revalidatePath("/", "layout");
  return response;
}
