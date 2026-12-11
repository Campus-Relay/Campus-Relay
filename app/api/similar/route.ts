import { NextRequest, NextResponse } from "next/server";
import { searchQuestions } from "@/lib/data";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 150) ?? "";
  if (query.length < 8) return NextResponse.json([]);
  const { items, unavailable } = await searchQuestions({ query });
  // Try a few meaningful words if the complete title is too specific.
  const tokens = query.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)?.filter((word) => !["what", "where", "which", "when", "does", "would", "about", "could", "from", "that", "their", "with", "after", "before"].includes(word));
  const fallback = !unavailable && !items.length && tokens?.length ? (await searchQuestions({ query: [...new Set(tokens)].slice(0, 5).join(" OR ") })).items : [];
  return NextResponse.json((items.length ? items : fallback).slice(0, 4).map(({ title, slug }) => ({ title, slug })), { status: unavailable ? 503 : 200 });
}
