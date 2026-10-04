"use client";

import { useEffect, useState } from "react";
import { EyeIcon, EyeOffIcon, Mail, Lock, KeyRound } from "lucide-react";
import { apiFetch, dashboardUrl, API_BASE } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { AuthCard, GoogleIcon, ModeTabs } from "@/components/AuthCard";

type Mode = "login" | "reset-request" | "reset-verify";

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const savedEmail = localStorage.getItem("leadreev_email");
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      if (rememberMe) localStorage.setItem("leadreev_email", email);
      else localStorage.removeItem("leadreev_email");
      window.location.href = dashboardUrl();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function onRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/password-reset/start", { method: "POST", body: JSON.stringify({ email }) });
      setNotice(null);
      setMode("reset-verify");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/auth/password-reset/verify", { method: "POST", body: JSON.stringify({ email, code, password: newPassword }) });
      setPassword("");
      setCode("");
      setNewPassword("");
      setNotice("Password reset. Log in with your new password.");
      setMode("login");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (mode === "reset-request") {
    return (
      <AuthCard>
        <div className="text-center">
          <KeyRound className="mx-auto mb-3 h-10 w-10 text-primary" />
          <h1 className="text-2xl font-bold">Password recovery</h1>
          <p className="text-sm text-muted">Enter your email and we&apos;ll send you a reset code.</p>
        </div>
        <form onSubmit={onRequestReset} className="flex flex-col gap-2">
          <Input
            label="Email"
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            startAdornment={<Mail size={16} />}
          />
          {error && <p className="text-sm text-error">{error}</p>}
          <Button type="submit" disabled={loading || !email} className="w-full">
            {loading ? "Sending code…" : "Send reset code"}
          </Button>
        </form>
        <div className="text-center">
          <button type="button" className="text-sm text-ink underline" onClick={() => { setError(null); setMode("login"); }}>
            Back to log in
          </button>
        </div>
      </AuthCard>
    );
  }

  if (mode === "reset-verify") {
    return (
      <AuthCard>
        <div className="text-center">
          <Mail className="mx-auto mb-3 h-10 w-10 text-primary" />
          <h1 className="text-2xl font-bold">Check your email</h1>
          <p className="text-sm text-muted">
            We&apos;ve sent a 6-digit code to <span className="font-medium text-ink">{email}</span>
          </p>
        </div>
        <form onSubmit={onVerifyReset} className="flex flex-col gap-2">
          <Input
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoFocus
            required
            startAdornment={<KeyRound size={16} />}
          />
          <Input
            label="New password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••••"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
            startAdornment={<Lock size={16} />}
            endAdornment={
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
              </button>
            }
          />
          {error && <p className="text-sm text-error">{error}</p>}
          <Button type="submit" disabled={loading || code.length !== 6 || newPassword.length < 8} className="w-full">
            {loading ? "Resetting…" : "Reset password"}
          </Button>
        </form>
        <div className="text-center">
          <button type="button" className="text-sm text-ink underline" onClick={() => { setError(null); setMode("reset-request"); }}>
            Change email
          </button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <div className="text-center">
        <h1 className="text-2xl font-bold">Welcome back</h1>
        <p className="text-sm text-muted">Sign in to your account</p>
      </div>

      <ModeTabs active="login" />

      <Button type="button" variant="secondary" className="w-full" onClick={() => { window.location.href = `${API_BASE}/auth/google/start`; }}>
        <GoogleIcon />
        Continue with Google
      </Button>

      <div className="relative text-center text-xs text-muted uppercase before:absolute before:inset-x-0 before:top-1/2 before:h-px before:bg-hairline before:content-['']">
        <span className="relative bg-white px-2">or with email</span>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <Input
          label="Email"
          type="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          startAdornment={<Mail size={16} />}
        />
        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          startAdornment={<Lock size={16} />}
          endAdornment={
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
            </button>
          }
        />
        <div className="flex items-center justify-between py-1 text-sm text-muted">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Remember me
          </label>
          <button type="button" className="text-ink underline" onClick={() => { setError(null); setMode("reset-request"); }}>
            Forgot password?
          </button>
        </div>
        {notice && <p className="text-sm text-primary">{notice}</p>}
        {error && <p className="text-sm text-error">{error}</p>}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Logging in…" : "Log in"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">
        Don&apos;t have an account?{" "}
        <a href="/signup" className="text-ink underline">Sign up</a>
      </p>
    </AuthCard>
  );
}
