"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Card, EmptyState, IconButton } from "@/components/ui";

interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
}

export default function WebsiteTemplatesPage() {
  const session = useSession();
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [using, setUsing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) apiFetch("/api/templates?kind=website").then(setTemplates);
  }, [session]);

  if (!session) return null;

  async function use(id: string) {
    if (using) return;
    setUsing(id);
    setError(null);
    try {
      const site = await apiFetch(`/api/templates/${id}/use`, { method: "POST" });
      router.push(`/editor/${site.id}`);
    } catch (err) {
      setError((err as Error).message);
      setUsing(null);
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 sm:px-6 lg:px-8 border-b border-hairline flex items-center gap-3 shrink-0">
        <Link href="/dashboard/websites/new">
          <IconButton icon="chevronLeft" label="Back" />
        </Link>
        <div className="hidden sm:block text-sm font-medium text-muted">New website</div>
        <div className="hidden sm:block text-sm font-medium text-muted-soft">/</div>
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Choose a template</div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-1px]">Start from a template</h1>
          <div className="text-base text-muted">Pick one and we will copy it into your workspace so you can edit it.</div>
        </div>

        {error && <p className="text-sm text-error">{error}</p>}

        {templates.length === 0 ? (
          <EmptyState title="No website templates yet" note="Build your own instead, or describe what you want." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {templates.map((t) => (
              <Card key={t.id} className="flex flex-col gap-3">
                <div className="h-28 bg-surface-card rounded-xl p-4">
                  <div className="h-20 bg-canvas border border-hairline rounded-lg p-2 flex flex-col gap-1.5 justify-center">
                    <div className="h-1.5 w-4/5 bg-ink rounded" />
                    <div className="h-1.5 w-3/5 bg-ink rounded" />
                    <div className="h-3 w-2/5 bg-ink rounded mt-1" />
                  </div>
                </div>
                <div className="text-base font-semibold">{t.name}</div>
                <div className="text-sm text-muted grow">{t.description}</div>
                <Button type="button" onClick={() => use(t.id)} disabled={using !== null}>
                  {using === t.id ? "Creating…" : "Use this template"}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
