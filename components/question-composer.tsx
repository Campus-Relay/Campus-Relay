"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { askAnonymousQuestion, askQuestion } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import type { University } from "@/lib/data";

export function QuestionComposer({ universities, topics, anonymous = false }: {
  universities: University[]; topics: { slug: string; name: string }[]; anonymous?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [suggestions, setSuggestions] = useState<{ title: string; slug: string }[]>([]);
  useEffect(() => {
    if (title.trim().length < 8) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/similar?q=" + encodeURIComponent(title), { signal: controller.signal });
        if (response.ok) setSuggestions(await response.json());
      } catch {
        // Similar questions are optional. The question can still be posted.
      }
    }, 420);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [title]);
  return <ActionForm action={anonymous ? askAnonymousQuestion : askQuestion} submit={anonymous ? "Post anonymous question" : "Post question"}>
    <label className="field">Title<input name="title" required minLength={12} maxLength={150} value={title} onChange={(event) => { setSuggestions([]); setTitle(event.target.value); }} placeholder="What do you want to know?" /></label>
    {suggestions.length > 0 && <div className="notice stack" aria-live="polite"><strong>Similar questions</strong>{suggestions.map((item) => <Link href={"/q/" + item.slug} key={item.slug} target="_blank" rel="noopener noreferrer">{item.title}</Link>)}</div>}
    <label className="field">Description<textarea name="body" required minLength={30} maxLength={5000} rows={7} placeholder="Add enough context for someone to help." /></label>
    <div className="form-grid">
      <label className="field">Topic<select name="topic" defaultValue="" required><option value="" disabled>Choose a topic</option>{topics.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label className="field">University (optional)<select name="university"><option value="">Any university</option>{universities.filter(({ id }) => id).map((entry) => <option key={entry.slug} value={entry.id!}>{entry.name}</option>)}</select></label>
    </div>
    <fieldset><legend>Additional topics (up to 4)</legend><div className="checkbox-grid">{topics.map((item) => <label className="checkbox" key={item.slug}><input type="checkbox" name="extra" value={item.slug} />{item.name}</label>)}</div></fieldset>
    <label className="field">Answer language (optional)<input name="language" maxLength={20} placeholder="English" /></label>
    {anonymous && <p className="notice">No account is needed. Your question is anonymous, and it will be deleted 1 day after you post it.</p>}
    <p className="notice">Questions are public. Leave out passport details, personal contact information and application reference numbers.</p>
  </ActionForm>;
}
