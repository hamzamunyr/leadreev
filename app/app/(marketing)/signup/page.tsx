"use client";

import { useState } from "react";
import { apiFetch, dashboardUrl } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { PublicFooter } from "@/components/PublicFooter";

export default function SignUpPage() {
  const [step, setStep] = useState<"details" | "code">("details");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function onSubmitDetails(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/signup/start", { method: "POST", body: JSON.stringify({ email }) });
      setStep("code");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/signup/verify", {
        method: "POST",
        body: JSON.stringify({ email, code, password, orgName }),
      });
      window.location.href = dashboardUrl();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    setResending(true);
    try {
      await apiFetch("/auth/signup/resend", { method: "POST", body: JSON.stringify({ email }) });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResending(false);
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

      {step === "details" ? (
        <>
          <h1 className="text-xl font-semibold">Create your account</h1>
          <form onSubmit={onSubmitDetails} className="flex flex-col gap-3">
            <Input placeholder="Company name" value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
            <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
            {error && <p className="text-sm text-error">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Sending code…" : "Continue"}
            </Button>
          </form>
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold">Check your email</h1>
          <p className="text-sm text-muted">
            We sent a 6-digit code to <span className="text-ink">{email}</span>.
          </p>
          <form onSubmit={onSubmitCode} className="flex flex-col gap-3">
            <Input
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoFocus
              required
            />
            {error && <p className="text-sm text-error">{error}</p>}
            <Button type="submit" disabled={loading || code.length !== 6} className="w-full">
              {loading ? "Verifying…" : "Verify & create account"}
            </Button>
          </form>
          <div className="flex items-center justify-between text-sm text-muted">
            <button type="button" className="underline" onClick={() => setStep("details")}>
              Change email
            </button>
            <button type="button" className="underline" onClick={onResend} disabled={resending}>
              {resending ? "Resending…" : "Resend code"}
            </button>
          </div>
        </>
      )}

      <p className="text-sm text-muted">
        Already have an account?{" "}
        <a href="/login" className="text-ink underline">Log in</a>
      </p>
      <PublicFooter />
    </main>
  );
}
