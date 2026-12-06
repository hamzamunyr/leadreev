"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Card, Badge, Button, SegmentedControl, EmptyState } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { SearchInput } from "@/components/SearchInput";
import { dialogs } from "@/components/Dialog";

interface Template {
  id: string;
  kind: string;
  category: string;
  name: string;
  description: string | null;
}

export default function TemplatesPage() {
  const session = useSession();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (session) apiFetch("/api/templates").then(setTemplates);
  }, [session]);

  if (!session) return null;

  const categories = ["all", ...Array.from(new Set(templates.map((t) => t.category)))];
  const filtered = templates.filter((t) => (category === "all" || t.category === category) && t.name.toLowerCase().includes(search.toLowerCase()));

  async function use(id: string) {
    await apiFetch(`/api/templates/${id}/use`, { method: "POST" });
    await dialogs.alert({ title: "Cloned into your account", description: "Find it under Websites." });
  }

  return (
    <div>
      <div className="h-16 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex items-center shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Templates</div>
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: c }))} />
          <SearchInput placeholder="Search templates" value={search} onChange={setSearch} className="w-full sm:w-60" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No templates match yet" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((t) => (
              <Card key={t.id}>
                <Badge>{t.kind}</Badge>
                <div className="mt-3 text-base font-semibold">{t.name}</div>
                <div className="mt-1 text-sm text-muted">{t.description}</div>
                <Button variant="secondary" className="mt-4 w-full" onClick={() => use(t.id)}>Use template</Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
