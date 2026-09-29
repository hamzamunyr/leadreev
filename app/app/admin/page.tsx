"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

export default function AdminPage() {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/admin/ping")
      .then(() => setOk(true))
      .catch((err) => {
        setError(err.message);
        if (err.message === "unauthorized") router.replace("/login");
      });
  }, [router]);

  if (error === "forbidden") return <main className="p-8">Staff access required.</main>;
  if (!ok) return null;

  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="mt-2 text-sm text-muted">
        Staff-only skeleton — no design exists yet for admin.leadreev.com (see task.md Phase 0). Deploys as its own
        Cloudflare Pages project once split out per architecture.md section 2.5.
      </p>
    </main>
  );
}
