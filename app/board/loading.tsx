import { BoardSkeleton } from "@/components/board-skeleton";
import { PageHeading } from "@/components/shared";

export default function Loading() {
  return <><PageHeading title="Question board" description="Ask about studying in Malaysia, or share what you learned along the way." /><BoardSkeleton /></>;
}
