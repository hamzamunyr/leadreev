"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "./api";

export interface Session {
  userId: string;
  email: string;
  organizationId: string;
  role: string;
}

export function useSession() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    apiFetch("/auth/me")
      .then(setSession)
      .catch(() => router.replace("/login"));
  }, [router]);

  return session;
}
