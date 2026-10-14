import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// app.leadreev.com is the authenticated app only now. Signed-in visitors go to /dashboard;
// anonymous visitors go straight to signup rather than the marketing site, since app.leadreev.com
// is where someone lands when they already mean to create an account, not browse pricing.
export default async function Home() {
  const cookieStore = await cookies();
  if (cookieStore.get("session")) {
    redirect("/dashboard");
  }
  redirect("/signup");
}
