"use client";

import { useEffect, useState, use } from "react";
import { API_BASE } from "@/lib/api";
import { Button, Textarea, Icon } from "@/components/ui";

export default function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [businessName, setBusinessName] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [alreadyRated, setAlreadyRated] = useState(false);

  const [rating, setRating] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/public/review/${token}`)
      .then((res) => {
        if (!res.ok) throw new Error("not found");
        return res.json();
      })
      .then((d) => {
        setBusinessName(d.businessName);
        setAlreadyRated(d.alreadyRated);
      })
      .catch(() => setNotFound(true));
  }, [token]);

  async function submit(stars: number, feedbackText?: string) {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/public/review/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: stars, feedback: feedbackText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "something went wrong");
      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function pickStar(stars: number) {
    setRating(stars);
    if (stars >= 4) submit(stars);
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center text-muted">This review link isn&apos;t valid, or has expired.</div>
      </div>
    );
  }

  if (alreadyRated || done) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <div className="text-xl font-semibold tracking-[-0.3px] mb-2">Thanks for the feedback</div>
          <div className="text-sm text-muted">We appreciate you taking the time to let us know.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-sm flex flex-col items-center gap-6 text-center">
        <div>
          <div className="text-xl font-semibold tracking-[-0.3px]">{businessName ?? "…"}</div>
          <div className="text-sm text-muted mt-1">How was your experience?</div>
        </div>

        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(n)}
              onMouseLeave={() => setHover(null)}
              onClick={() => pickStar(n)}
              disabled={submitting}
            >
              <Icon name="star" size={36} stroke={n <= (hover ?? rating ?? 0) ? "#f59e0b" : "#e5e7eb"} />
            </button>
          ))}
        </div>

        {rating !== null && rating <= 3 && (
          <div className="w-full flex flex-col gap-3">
            <Textarea
              placeholder="What could we have done better?"
              className="h-28 w-full"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              autoFocus
            />
            <Button className="w-full" onClick={() => submit(rating, feedback)} disabled={submitting}>
              {submitting ? "Sending…" : "Send feedback"}
            </Button>
          </div>
        )}

        {error && <div className="text-sm text-error">{error}</div>}
      </div>
    </div>
  );
}
