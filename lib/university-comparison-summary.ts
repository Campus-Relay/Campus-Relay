import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { aiConfigured, callDeepSeekJson } from "@/lib/ai";
import { campusEvidence } from "@/lib/campus-evidence";

const comparison = z.object({
  sentences: z.tuple([
    z.string().trim().min(25).max(250),
    z.string().trim().min(25).max(250),
    z.string().trim().min(25).max(250),
  ]),
});

const cachedSummary = unstable_cache(async (slugs: string[]) => {
  const facts = slugs.map((slug) => {
    const { overview, courses, campusLife } = campusEvidence[slug]!;
    return { campus: slug, overview, courses, campusLife };
  });
  const result = await callDeepSeekJson(
    'Compare the supplied campuses for a prospective student using only the supplied facts. Return JSON in this format: {"sentences":["One sentence about academic differences.","One sentence about location or campus life.","One practical sentence about what to check before choosing."]}. Use campus names from the evidence. Avoid rankings, costs, numbers, invented claims and links.',
    JSON.stringify(facts),
    comparison,
    4500,
    360,
  );
  return result.ok && result.data.sentences.every((sentence) => !/\d|[<>]|https?:/i.test(sentence))
    ? result.data.sentences : null;
}, ["campus-comparison-insight-v1"], { revalidate: 604800 });

export async function universityComparisonSummary(slugs: string[]) {
  if (!aiConfigured() || slugs.length < 2 || slugs.length > 3 || !slugs.every((slug) => Object.hasOwn(campusEvidence, slug))) return null;
  return cachedSummary([...slugs].sort()).catch(() => null);
}
