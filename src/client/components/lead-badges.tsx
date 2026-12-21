import { Badge } from "@/client/components/ui/badge";
import { cn } from "@/client/lib/utils";

const CATEGORY_STYLES: Record<string, string> = {
  HOT: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  WARM: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  COLD: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
};

/** HOT / WARM / COLD from the AI. Presentational: renders on the server or the client. */
export function CategoryBadge({ category, className }: { category: string; className?: string }) {
  return <Badge className={cn(CATEGORY_STYLES[category], className)}>{category}</Badge>;
}

/** The category if the AI finished, otherwise where the analysis stands. */
export function AnalysisBadge({ category, analysisStatus }: { category: string | null; analysisStatus: string }) {
  if (category) return <CategoryBadge category={category} />;
  if (analysisStatus === "FAILED") return <Badge variant="destructive">failed</Badge>;
  return <Badge variant="secondary">pending</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant="outline">{status}</Badge>;
}
