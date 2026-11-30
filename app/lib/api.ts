export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8787";

// /dashboard only exists on app.leadreev.com in prod (checkout/auth pages live on leadreev.com,
// sharing a domain-scoped cookie); locally everything is served from one origin, so stay relative.
// A function, not a constant: evaluating `typeof window` at module scope and rendering the result
// into markup gives the server and the client different HTML, which breaks hydration. Safe to
// call from event handlers; to render it, resolve it after mount.
export const PROD_DASHBOARD_URL = "https://app.leadreev.com/dashboard";

export function dashboardUrl() {
  return typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "/dashboard"
    : PROD_DASHBOARD_URL;
}

export async function apiFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const contentType = res.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
        ? data.error
        : typeof data === "string" && data
          ? data
          : "request failed";
    throw new Error(message);
  }
  return data;
}
