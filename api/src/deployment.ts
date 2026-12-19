import type { Env } from "./env";

// Two ways to run this Worker:
// - leadreev.com: the app and the API are separate subdomains that share a cookie.
// - self-hosted (SELF_HOSTED=1): the app proxies /backend/* to this Worker through a service
//   binding (see app/self-host-worker.js), so everything is one origin, with no plan limits.
// Env values never change during the life of an isolate, so they are copied here once per call
// instead of being passed through every service function.
let selfHosted = false;
let emailFrom = "Leadreev <notifications@mail.leadreev.com>";

export function configureDeployment(env: Env) {
  selfHosted = env.SELF_HOSTED === "1";
  if (env.EMAIL_FROM) emailFrom = env.EMAIL_FROM;
}

export const isSelfHosted = () => selfHosted;
export const getEmailFrom = () => emailFrom;

// Where the dashboard lives. Self-hosted requests keep the visitor's own host through the proxy.
export const appOrigin = (requestUrl: string) => (selfHosted ? new URL(requestUrl).origin : "https://app.leadreev.com");

// Self-hosted: the API only trusts the origin it is being served from.
export const isOwnOrigin = (origin: string, requestUrl: string) => selfHosted && origin === new URL(requestUrl).origin;
