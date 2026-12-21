"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { LEAD_CATEGORIES, LEAD_STATUSES } from "@/shared/leads/types";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";

const ALL = "ALL";

type Props = { q?: string; status?: string; category?: string };

/** Search + status/category filters. Writes them to the URL; the server page reads them back. */
export function LeadFilters({ q = "", status, category }: Props) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [statusValue, setStatusValue] = useState(status ?? ALL);
  const [categoryValue, setCategoryValue] = useState(category ?? ALL);

  function apply(e?: React.FormEvent) {
    e?.preventDefault();
    const p = new URLSearchParams();
    if (text.trim()) p.set("q", text.trim());
    if (statusValue !== ALL) p.set("status", statusValue);
    if (categoryValue !== ALL) p.set("category", categoryValue);
    const qs = p.toString();
    router.push(qs ? `/?${qs}` : "/");
  }

  function reset() {
    setText("");
    setStatusValue(ALL);
    setCategoryValue(ALL);
    router.push("/");
  }

  const statusItems = [{ value: ALL, label: "All statuses" }, ...LEAD_STATUSES.map((s) => ({ value: s, label: s }))];
  const categoryItems = [{ value: ALL, label: "All categories" }, ...LEAD_CATEGORIES.map((c) => ({ value: c, label: c }))];

  return (
    <form onSubmit={apply} className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search leads"
          placeholder="Search name, email, company"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="pl-8"
        />
      </div>
      <Select items={statusItems} value={statusValue} onValueChange={(v) => setStatusValue(String(v ?? ALL))}>
        <SelectTrigger aria-label="Status" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statusItems.map((i) => (
            <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select items={categoryItems} value={categoryValue} onValueChange={(v) => setCategoryValue(String(v ?? ALL))}>
        <SelectTrigger aria-label="Category" className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {categoryItems.map((i) => (
            <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="submit">Filter</Button>
      <Button type="button" variant="outline" onClick={reset}>Reset</Button>
    </form>
  );
}
