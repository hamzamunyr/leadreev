"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AdminShell } from "@/components/AdminShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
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

  if (error === "forbidden") return <main className="p-8 text-sm text-muted">Staff access required.</main>;
  if (!ok) return null;

  return <AdminShell>{children}</AdminShell>;
}
