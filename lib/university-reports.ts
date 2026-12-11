import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { aiConfigured, callDeepSeekJson } from "@/lib/ai";
import { campusEvidence } from "@/lib/campus-evidence";
import type { University } from "@/lib/data";
import { database } from "@/lib/supabase/server";
import { serviceDatabase } from "@/lib/supabase/service";

const narrative = z.object({
  admissions: z.string().trim().min(35).max(460),
  courses: z.string().trim().min(35).max(460),
  campusLife: z.string().trim().min(35).max(460),
});
const generatedText = z.string().trim().min(16).max(1200);
const generation = z.object({
  overview: generatedText,
  admissions: generatedText,
  courses: generatedText,
  campus_life: generatedText,
});
type Report = z.infer<typeof narrative>;
type CacheEntry = { overview: string | null; report: Report | null; updatedAt: string | null };

export const universityReports = cache(async () => {
  const db = await database();
  const entries = new Map<string, CacheEntry>();
  if (!db) return entries;
  const { data, error } = await db.from("university_ai_reports").select("university_id,overview,report,updated_at").limit(200);
  if (error) return null;
  for (const row of data) {
    const parsed = narrative.safeParse(row.report);
    entries.set(row.university_id, {
      overview: parsed.success ? row.overview : null,
      report: parsed.success ? parsed.data : null,
      updatedAt: parsed.success ? row.updated_at : null,
    });
  }
  return entries;
});

export function canGenerateUniversityReport(slug: string) {
  return Object.hasOwn(campusEvidence, slug) && aiConfigured() && Boolean(serviceDatabase());
}

export async function generateUniversityReport(university: University, refresh: boolean) {
  const evidence = Object.hasOwn(campusEvidence, university.slug) ? campusEvidence[university.slug] : undefined;
  const db = serviceDatabase();
  if (!university.id || !evidence || !db || !aiConfigured()) return "unavailable";
  const { data: token, error } = await db.rpc("relay_claim_university_report", { target: university.id, refresh });
  if (error) {
    console.warn("Could not claim university report generation.", error.code);
    return "failed";
  }
  if (!token) return "busy";

  const result = await callDeepSeekJson(
    [
      "Write a concise campus guide for international students in Malaysia using only the editorial evidence in the input.",
      'Return a JSON object in exactly this format: {"overview":"Two short sentences here.","admissions":"A short admissions paragraph here.","courses":"A short course summary here.","campus_life":"A short campus life paragraph here."}',
      "Replace the example values with plain text. Each value must be a string. Keep the overview between forty and two hundred and forty characters and each paragraph between forty and three hundred characters.",
      "Do not invent courses, rankings, dates, costs, facilities, admissions rules or student testimonials. Omit digits, calendar dates, links and cost quotes. The application displays those details separately.",
    ].join(" "),
    JSON.stringify({
      university: university.name, location: university.location, overview: evidence.overview,
      admissions: evidence.admissions, courses: evidence.courses, campusLife: evidence.campusLife,
    }),
    generation,
    22000,
    800,
  );
  const safeText = (text: string, min: number, max: number) =>
    text.length >= min && text.length <= max && !/\d|https?:|[<>]/i.test(text);
  if (!result.ok || !safeText(result.data.overview, 35, 320)) {
    await db.rpc("relay_finish_university_report", { target: university.id, token, overview_value: null, report_value: null });
    console.warn("University report generation could not use the provider result.", result.ok ? "Invalid claims or formatting" : result.error);
    return "failed";
  }
  const { overview, admissions, courses, campus_life: campusLife } = result.data;
  const report = {
    admissions: safeText(admissions, 35, 460) ? admissions : evidence.admissions,
    courses: safeText(courses, 35, 460) ? courses : evidence.courses.join(" · "),
    campusLife: safeText(campusLife, 35, 460) ? campusLife : evidence.campusLife,
  };
  const saved = await db.rpc("relay_finish_university_report", { target: university.id, token, overview_value: overview, report_value: report });
  if (saved.error || saved.data !== true) {
    await db.rpc("relay_finish_university_report", { target: university.id, token, overview_value: null, report_value: null });
    return "failed";
  }
  return "saved";
}

export function queueUniversityReports(universities: University[], reports: Map<string, CacheEntry> | null) {
  if (!reports || !aiConfigured() || !serviceDatabase()) return;
  const missing = universities.filter(({ id, slug }) => id && !reports.has(id) && Object.hasOwn(campusEvidence, slug));
  if (!missing.length) return;
  after(async () => {
    await Promise.allSettled(missing.map((university) => generateUniversityReport(university, false)));
  });
}
