import { afterEach, describe, expect, it, vi } from "vitest";
import {
  aiConfigured,
  diagnoseAI,
  moderateWithAI,
  rankGuides,
  selectGuidesWithAI,
  type CandidateGuide,
} from "../../lib/ai";

const sampleCandidates: CandidateGuide[] = [
  {
    user_id: "10000000-0000-4000-8000-000000000001",
    display_name: "Guide One",
    bio: "Helping incoming INTI students with housing and EMGS.",
    university_name: "INTI International University",
    expertise_topics: ["Housing", "Visas & immigration"],
    topic_helpful: 12,
    accepted_count: 4,
    verified_count: 1,
    rejected_count: 0,
    avg_reply_hours: 3.5,
    followup_rate: 90,
    badges: ["senior_guide"],
    sql_score: 78,
  },
  {
    user_id: "10000000-0000-4000-8000-000000000002",
    display_name: "Guide Two",
    bio: "Campus life and clubs.",
    university_name: "INTI International University",
    expertise_topics: ["Campus life"],
    topic_helpful: 3,
    accepted_count: 1,
    verified_count: 0,
    rejected_count: 0,
    avg_reply_hours: 14,
    followup_rate: 50,
    badges: [],
    sql_score: 42,
  },
];

describe("AI moderation and matching fallbacks", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shares the supported model and JSON settings between moderation and the health probe", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-only");
    const request = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({
      choices: [{ message: { content: '{"decision":"approved","confidence":0.94,"reason":"Helpful student response"}' } }],
    }));
    vi.stubGlobal("fetch", request);
    await expect(moderateWithAI({ item: "comment", body: "This helped me prepare for campus." })).resolves.toMatchObject({ decision: "approved" });
    await expect(diagnoseAI()).resolves.toMatchObject({ ok: true, model: "deepseek-flash" });
    expect(request).toHaveBeenCalledTimes(2);
    for (const [, init] of request.mock.calls) {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        model: "deepseek-flash", thinking: { type: "disabled" }, response_format: { type: "json_object" },
      });
    }
  });

  it("holds a low-confidence verdict and ranks Guides locally during a provider outage", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-only");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn().mockResolvedValueOnce(Response.json({
      choices: [{ message: { content: '{"decision":"approved","confidence":0.5,"reason":"Needs more context"}' } }],
    })).mockResolvedValueOnce(new Response("private provider detail", { status: 402 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", request);
    await expect(moderateWithAI({ item: "comment", body: "Some context about student housing." })).resolves.toMatchObject({ decision: "pending" });
    const health = await diagnoseAI();
    expect(health).toMatchObject({ ok: false, status: 402, error: "The DeepSeek account has insufficient balance." });
    const match = await selectGuidesWithAI({
      question: { title: "Housing options at INTI", body: "Looking for a room", primary_topic: "housing", university_name: "INTI", language: null },
      candidates: sampleCandidates,
      slots: 1,
    });
    expect(match.selectedIds).toEqual([sampleCandidates[0].user_id]);
  });
  it("reports unconfigured AI cleanly and returns null from moderateWithAI without API key", async () => {
    const previous = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      expect(aiConfigured()).toBe(false);
      await expect(
        moderateWithAI({
          item: "question",
          title: "How early should I apply for campus housing?",
          body: "I am arriving in September and looking for advice on dorms.",
          topic: "Housing",
        }),
      ).resolves.toBeNull();
    } finally {
      if (previous !== undefined) process.env.DEEPSEEK_API_KEY = previous;
    }
  });

  it("falls back to SQL-ranked candidates when AI is not configured", async () => {
    const previous = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const result = await selectGuidesWithAI({
        question: {
          title: "Where can I find housing near INTI?",
          body: "Looking for safe student accommodation near campus.",
          primary_topic: "housing",
          university_name: "INTI International University",
          language: "English",
        },
        candidates: sampleCandidates,
        slots: 2,
      });
      expect(result.selectedIds).toEqual([
        "10000000-0000-4000-8000-000000000001",
        "10000000-0000-4000-8000-000000000002",
      ]);
      expect(result.reason).toContain("INTI International University");
    } finally {
      if (previous !== undefined) process.env.DEEPSEEK_API_KEY = previous;
    }
  });

  it("ranks the closer profile fit first when the base scores are equal", () => {
    const ranked = rankGuides(
      {
        title: "EMGS visa renewal is stuck after medical screening",
        body: "My EMGS visa renewal has been pending for weeks after the clinic uploaded my medical report.",
        primary_topic: "visas",
        university_name: null,
        language: "English",
      },
      [
        ...sampleCandidates,
        {
          user_id: "10000000-0000-4000-8000-000000000003",
          display_name: "Guide Three",
          bio: "I renewed my student visa and helped friends with EMGS medical screening delays.",
          university_name: null,
          expertise_topics: ["Visas & immigration", "EMGS"],
          topic_helpful: 8,
          accepted_count: 2,
          verified_count: 1,
          rejected_count: 0,
          avg_reply_hours: 2,
          followup_rate: 100,
          badges: [],
          sql_score: 78,
        },
      ],
    );
    expect(ranked[0].user_id).toBe("10000000-0000-4000-8000-000000000003");
  });
});
