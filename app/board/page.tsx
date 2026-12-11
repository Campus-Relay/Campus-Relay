import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Board } from "@/components/board";
import { BoardSkeleton } from "@/components/board-skeleton";
import { PageHeading } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import type { SearchParams } from "@/lib/data";

export const metadata = { title: "Question board", alternates: { canonical: "/board" } };
export default async function BoardPage({ searchParams }: { searchParams: SearchParams }) {
  return <><PageHeading title="Question board" description="Ask about studying in Malaysia, or share what you learned along the way."><Link className={buttonVariants()} href="/ask"><Plus size={17} /> Ask a question</Link></PageHeading><Suspense fallback={<BoardSkeleton />}><Board params={await searchParams} /></Suspense></>;
}
