"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="empty"><h1>Something didn’t load</h1><p>Please try again in a moment.</p><Button type="button" onClick={reset}>Try again</Button></div>;
}
