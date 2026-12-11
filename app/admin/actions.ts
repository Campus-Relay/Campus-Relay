"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/access";
import { badgeLabels } from "@/lib/badges";
import { resourceCategories } from "@/lib/resources";
import { directory } from "@/lib/data";
import { generateUniversityReport } from "@/lib/university-reports";
import { notifyExistingQuestionMatchesByEmail, processSubmittedAnswer, processSubmittedComment, processSubmittedQuestion } from "@/lib/moderation-pipeline";
import starterDiscussions from "@/content/starter-discussions.json";

type State = { error?: string; success?: string };
const reason = z.string().trim().min(5).max(2000);
const id = z.uuid();
const field = (form: FormData, key: string) => String(form.get(key) ?? "");
export async function retryModeration(item: "question" | "answer" | "comment", target: string): Promise<State> {
  const { db } = await requireAdmin();
  if (!id.safeParse(target).success) return { error: "Invalid submission." };
  if (item === "question") {
    const { data } = await db.from("questions").select("slug,title,body,primary_topic").eq("id", target).eq("moderation_status", "pending").maybeSingle();
    return saveRetriedDecision(data && await processSubmittedQuestion({ ...data, topic: data.primary_topic }));
  }
  if (item === "answer") {
    const [answer, sources] = await Promise.all([
      db.from("answers").select("id,body,answer_type").eq("id", target).eq("moderation_status", "pending").maybeSingle(),
      db.from("answer_sources").select("url").eq("answer_id", target),
    ]);
    if (sources.error) return { error: "Couldn’t read the answer’s sources." };
    return saveRetriedDecision(answer.data && await processSubmittedAnswer({
      id: target, body: answer.data.body, answerType: answer.data.answer_type, sources: sources.data.map(({ url }) => url),
    }));
  }
  if (item !== "comment") return { error: "Invalid submission." };
  const { data } = await db.from("comments").select("body").eq("id", target).eq("moderation_status", "pending").maybeSingle();
  return saveRetriedDecision(data && await processSubmittedComment({ id: target, body: data.body }));
}

function saveRetriedDecision(result: { status: string } | null): State {
  if (!result) return { error: "This submission is no longer available for review." };
  if (result.status === "pending") return { success: "Still in the review queue. Check AI health or make a manual decision." };
  return finish(null, result.status === "approved" ? "AI check approved this submission." : "AI check rejected this submission.");
}
export async function publishStarterDiscussions(): Promise<State> {
  const { db } = await requireAdmin();
  const { data, error } = await db.rpc("relay_admin_publish_starters", { entries: starterDiscussions });
  return finish(error, data ? "Published " + data + " starter discussions." : "The starter collection is already present.");
}

export async function saveFounderNote(_: State, form: FormData): Promise<State> {
  const { db } = await requireAdmin();
  const title = z.string().trim().min(5).max(100).safeParse(field(form, "title"));
  const body = z.string().trim().min(20).max(2000).safeParse(field(form, "body"));
  if (!title.success || !body.success) return { error: "Check the title and message lengths." };
  const { error } = await db.rpc("relay_admin_founder_note", { title_value: title.data, body_value: body.data });
  return finish(error, "Welcome message updated.");
}
function finish(error: { message: string } | null, success: string): State {
  if (error) {
    const safe = /^(Content unavailable|Approve the parent|Account unavailable|You cannot change your own access|This user has not created a profile|Directory entry unavailable|Check the title)/;
    return { error: safe.test(error.message) ? error.message : "Couldn’t save the change. Check the fields and try again." };
  }
  revalidatePath("/", "layout");
  return { success };
}

export async function reviewContent(_: State, form: FormData): Promise<State> {
  const { db } = await requireAdmin();
  const target = id.safeParse(field(form, "target"));
  const item = field(form, "item");
  const decision = field(form, "decision");
  const note = reason.safeParse(field(form, "reason"));
  const title = field(form, "title").trim();
  const body = field(form, "body").trim();
  const minimum = item === "question" ? 30 : item === "answer" ? 20 : 3;
  const maximum = item === "question" ? 5000 : item === "answer" ? 7000 : 2000;
  if (!target.success || !note.success || !["question", "answer", "comment"].includes(item) ||
    !["edit", "approved", "rejected"].includes(decision) || body.length < minimum || body.length > maximum ||
    (item === "question" && (title.length < 12 || title.length > 150))) return { error: "Check the content lengths and enter an audit reason of at least five characters." };
  const { error } = await db.rpc("relay_admin_content", { target: target.data, item, decision, title_value: item === "question" ? title : null, body_value: body, reason_value: note.data });
  if (!error && item === "question" && decision === "approved") {
    await notifyExistingQuestionMatchesByEmail(target.data);
  }
  return finish(error, decision === "approved" ? "Content approved." : decision === "rejected" ? "Content rejected." : "Edits saved.");
}

export async function manageAccount(_: State, form: FormData): Promise<State> {
  const { db } = await requireAdmin();
  const target = id.safeParse(field(form, "target"));
  const note = reason.safeParse(field(form, "reason"));
  const operation = field(form, "operation");
  const value = field(form, "value");
  if (!target.success || !note.success || !["role", "suspend", "restore", "grant_badge", "revoke_badge"].includes(operation)
    || (operation === "role" && !["user", "guide", "admin"].includes(value))
    || ((operation === "grant_badge" || operation === "revoke_badge") && !Object.hasOwn(badgeLabels, value))) {
    return { error: "Select a valid account action and provide an audit reason." };
  }
  const { error } = await db.rpc("relay_admin_user", { target: target.data, operation, value_text: value, reason_value: note.data });
  return finish(error, "Account updated.");
}

export async function deleteAccount(_: State, form: FormData): Promise<State> {
  const { db } = await requireAdmin();
  const target = id.safeParse(field(form, "target"));
  const note = reason.safeParse(field(form, "reason"));
  const confirmation = field(form, "confirmation").trim();
  if (!target.success || !note.success || confirmation !== target.data) return { error: "Type the exact account ID and provide an audit reason." };
  const { error } = await db.rpc("relay_admin_delete_user", { target: target.data, confirmation, reason_value: note.data });
  return finish(error, "Account deleted.");
}

export async function manageDirectory(_: State, form: FormData): Promise<State> {
  const { db } = await requireAdmin();
  const item = field(form, "item");
  const operation = field(form, "operation");
  const key = field(form, "slug").trim().toLowerCase();
  const name = field(form, "name").trim();
  const detail = field(form, "detail").trim();
  const url = field(form, "url").trim();
  const body = field(form, "body").trim();
  const link = URL.parse(url);
  if (!["university", "resource", "article"].includes(item) || !["save", "archive", "restore"].includes(operation)
    || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key) || key.length > 80) return { error: "Enter a valid slug and action." };
  if (operation === "save" && (name.length < (item === "article" ? 5 : 2) || name.length > 150
    || (item !== "article" && (!link || link.protocol !== "https:" || link.username || link.password || url.length > 2048 || detail.length < 2 || detail.length > 200))
    || (item === "article" && (body.length < 20 || body.length > 12000))
    || (item === "resource" && (body.length < 3 || body.length > 2000)))) return { error: "Check the title, text, and HTTPS link." };
  if (item === "resource" && operation === "save") {
    const category = resourceCategories.find(({ id }) => id === field(form, "category"))?.id;
    if (!category) return { error: "Select a resource category." };
    const { error } = await db.rpc("relay_admin_save_resource", {
      key_value: key, name_value: name, provider_value: detail, url_value: url, description_value: body, category_value: category,
    });
    return finish(error, "Resource updated.");
  }
  const { error } = await db.rpc("relay_admin_directory", { item, key_value: key, operation, name_value: name, detail_value: detail, url_value: url, body_value: body });
  return finish(error, "Directory updated.");
}

export async function refreshUniversityReport(slug: string): Promise<State> {
  await requireAdmin();
  const university = (await directory()).find((entry) => entry.slug === slug);
  if (!university) return { error: "University unavailable." };
  const result = await generateUniversityReport(university, true);
  if (result === "unavailable") return { error: "Campus evidence or the server AI connection is unavailable." };
  if (result === "busy") return { success: "A report refresh is already in progress." };
  if (result === "failed") return { error: "Couldn’t refresh the report. Check AI health and try again." };
  revalidatePath("/universities");
  revalidatePath("/universities/" + slug);
  return finish(null, "Campus report refreshed.");
}
