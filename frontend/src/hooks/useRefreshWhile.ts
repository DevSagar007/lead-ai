import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function useRefreshWhile(active: boolean, { intervalMs, maxPolls }: { intervalMs: number; maxPolls: number }) {
  const router = useRouter();
  const [polls, setPolls] = useState(0);

  useEffect(() => {
    if (!active || polls >= maxPolls) return;
    const t = setTimeout(() => {
      setPolls((n) => n + 1);
      router.refresh();
    }, intervalMs);
    return () => clearTimeout(t);
  }, [active, polls, maxPolls, intervalMs, router]);

  return { polls, exhausted: polls >= maxPolls };
}
