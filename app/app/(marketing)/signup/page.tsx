"use client";

import { useState } from "react";
import { EyeIcon, EyeOffIcon, Mail, Lock, Building2, ShieldCheck } from "lucide-react";
import { apiFetch, API_BASE } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { AuthCard, GoogleIcon, ModeTabs } from "@/components/AuthCard";

function passwordScore(password: string) {
  const checks = [password.length >= 8, /[A-Z]/.test(password), /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)];
  return checks.filter(Boolean).length;
}

const STRENGTH_LABEL = ["Very weak", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOR = ["bg-error", "bg-error", "bg-amber-500", "bg-blue-500", "bg-primary"];

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const score = passwordScore(password);
  return (
    <div className="flex items-center gap-2 px-0.5">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-soft">
        <div className={`h-full rounded-full transition-all ${STRENGTH_COLOR[score - 1] ?? "bg-error"}`} style={{ width: `${(score / 5) * 100}%` }} />
      </div>
      <span className="text-xs text-muted">{STRENGTH_LABEL[score - 1] ?? "Very weak"}</span>
    </div>
  );
}

export default function SignUpPage() {
  const [step, setStep] = useState<"details" | "code">("details");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function onSubmitDetails(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (!agreeToTerms) {
      setError("You must agree to the Terms of Service");
      return;
    }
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
      window.location.href = "/pay/start"; // payment first; declining falls back to the free plan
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
    <AuthCard>
      {step === "details" ? (
        <>
          <div className="text-center">
            <h1 className="text-2xl font-bold">Create account</h1>
            <p className="text-sm text-muted">Get started in just a few steps</p>
          </div>

          <ModeTabs active="signup" />

          <Button type="button" variant="secondary" className="w-full" onClick={() => { window.location.href = `${API_BASE}/auth/google/start`; }}>
            <GoogleIcon />
            Continue with Google
          </Button>

          <div className="relative text-center text-xs text-muted uppercase before:absolute before:inset-x-0 before:top-1/2 before:h-px before:bg-hairline before:content-['']">
            <span className="relative bg-white px-2">or with email</span>
          </div>

          <form onSubmit={onSubmitDetails} className="flex flex-col gap-2">
            <Input
              label="Company name"
              placeholder="Acme Inc."
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              required
              startAdornment={<Building2 size={16} />}
            />
            <Input
              label="Email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              startAdornment={<Mail size={16} />}
            />
            <div className="flex flex-col gap-1">
              <Input
                label="Password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
                startAdornment={<Lock size={16} />}
                endAdornment={
                  <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                    {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                  </button>
                }
              />
              <PasswordStrength password={password} />
            </div>
            <Input
              label="Confirm password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
              startAdornment={<ShieldCheck size={16} />}
            />
            <label className="flex items-start gap-2 py-1 text-sm text-muted">
              <input
                type="checkbox"
                checked={agreeToTerms}
                onChange={(e) => setAgreeToTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>I agree to the Terms of Service and Privacy Policy</span>
            </label>
            {error && <p className="text-sm text-error">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Sending code…" : "Continue"}
            </Button>
          </form>
        </>
      ) : (
        <>
          <div className="text-center">
            <h1 className="text-xl font-semibold">Check your email</h1>
            <p className="text-sm text-muted">
              We sent a 6-digit code to <span className="text-ink">{email}</span>.
            </p>
          </div>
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

      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <a href="/login" className="text-ink underline">Log in</a>
      </p>
    </AuthCard>
  );
}
