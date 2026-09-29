"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// ponytail: "Build your own" and "From template" are locked off for now alongside drag-and-drop
// (see the editor's DRAG_AND_DROP_ENABLED flag) — AI generation is the only starting point until
// that comes back. Redirect straight to it rather than showing a picker with one live option.
export default function NewWebsitePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/websites/new/describe");
  }, [router]);

  return null;
}
