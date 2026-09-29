"use client";

import { useState } from "react";
import { apiFetch, dashboardUrl } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { PublicFooter } from "@/components/PublicFooter";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      window.location.href = dashboardUrl();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-zoom mx-auto flex min-h-[125vh] max-w-sm flex-col justify-center gap-6 px-4">
      <div className="flex items-center gap-3">
        <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center">
          <div className="h-2.5 w-2.5 rounded-full bg-white" />
        </div>
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Leadreev</div>
      </div>
      <h1 className="text-xl font-semibold">Log in to your account</h1>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-error">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <p className="text-sm text-muted">
        Don&apos;t have an account?{" "}
        <a href="/signup" className="text-ink underline">Sign up</a>
      </p>
      <PublicFooter />
    </main>
  );
}
