import { cache } from "react";
import { database, session } from "@/lib/supabase/server";
import { topics, universities, resources, statuses } from "@/lib/catalog";
import { extraResources, type OfficialResource } from "@/lib/resources";

export type Status = keyof typeof statuses;
export type Question = {
  id: string; slug: string; title: string; body: string; status: Status; author_id: string | null;
  primary_topic: string; university_id: string | null; answer_count: number; helpful_count: number;
  accepted_answer_id: string | null; created_at: string; updated_at: string; editorial: boolean;
  anonymous: boolean; expires_at: string | null;
};
export type Profile = { id: string; username: string; display_name: string; bio: string; university_id: string | null; profile_badges?: { badge: string }[] };
export type Answer = {
  id: string; question_id: string; body: string; author_id: string | null; created_at: string; updated_at: string;
  answer_type: "personal_experience" | "general_information" | "policy_claim"; helpful_count: number; editorial: boolean;
};
export type University = { id: string | null; slug: string; name: string; location: string; website: string; short: string; tone: string };
export type Filters = { query?: string; topic?: string; university?: string | null; status?: Status; sort?: string; page?: number };
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const questionFields = "id,slug,title,body,status,author_id,primary_topic,university_id,answer_count,helpful_count,accepted_answer_id,created_at,updated_at,editorial,anonymous,expires_at";
export const answerFields = "id,question_id,body,author_id,created_at,updated_at,answer_type,helpful_count,editorial";

export const directory = cache(async (): Promise<University[]> => {
  const db = await database();
  if (!db) return universities.map((entry) => ({ ...entry, id: null }));
  const { data, error } = await db.from("universities").select("id,slug,name,location,website").is("archived_at", null).order("name").limit(100);
  if (error) throw new Error("Could not load universities");
  return data.map((entry) => {
    const brand = universities.find((item) => item.slug === entry.slug);
    return { ...entry, short: brand?.short ?? entry.name.slice(0, 2), tone: brand?.tone ?? "sage" };
  });
});

export const topicDirectory = cache(async () => {
  const db = await database();
  if (!db) return topics.map(({ slug, name }) => ({ slug, name }));
  const { data, error } = await db.from("topics").select("slug,name").order("name").limit(30);
  if (error) throw new Error("Could not load topics");
  return data;
});

export const officialResources = cache(async (): Promise<OfficialResource[]> => {
  const db = await database();
  if (!db) return [...resources.map((entry) => ({ ...entry, category: "visas" as const })), ...extraResources];
  const { data, error } = await db.from("official_resources").select("slug,provider,name,description,url,category,checked_on").is("archived_at", null).not("checked_on", "is", null).order("name").limit(100);
  if (error) throw new Error("Could not load official resources");
  return data;
});

export async function searchQuestions(filters: Filters = {}) {
  const db = await database();
  if (!db) return { items: [] as Question[], unavailable: true };
  const { data, error } = await db.rpc("relay_search", {
    query_value: filters.query?.trim().slice(0, 150) || null,
    topic_value: filters.topic || null, university_value: filters.university || null,
    status_value: filters.status || null, sort_value: filters.sort || "newest", page_value: filters.page || 0,
  });
  return { items: (data ?? []) as Question[], unavailable: Boolean(error) };
}

export const ownProfile = cache(async () => {
  const member = await session();
  if (!member) return null;
  const { data } = await member.db.from("profiles").select("id,username,display_name,bio,university_id").eq("id", member.id).maybeSingle();
  return data as Profile | null;
});

export async function getQuestion(slug: string) {
  const db = await database();
  if (!db || slug.length > 105) return null;
  const { data, error } = await db.from("questions").select(questionFields).eq("slug", slug).eq("moderation_status", "approved")
    .is("hidden_at", null).is("deleted_at", null).or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Could not load the question");
  return data as Question | null;
}

export function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export function readPage(value: string | string[] | undefined) {
  return Math.max(0, Math.min(1000, Math.floor(Number(one(value))) || 0));
}
