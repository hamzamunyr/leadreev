import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

// app.leadreev.com is the authenticated app only now — leadreev.com/pricing is the permanent,
// Paddle-approved home for pricing/signup/checkout (see wrangler.jsonc routes). Signed-in
// visitors go to /dashboard; anonymous visitors are sent to the real marketing site instead of
// duplicating pricing content here. Locally there's no separate marketing site, so stay put.
export default async function Home() {
  const cookieStore = await cookies();
  if (cookieStore.get("session")) {
    redirect("/dashboard");
  }
  const host = (await headers()).get("host") ?? "";
  if (host.startsWith("localhost")) redirect("/login");
  redirect("https://leadreev.com");
}
