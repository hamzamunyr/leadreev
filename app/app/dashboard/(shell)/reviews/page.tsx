"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Card, Button, Input, Badge, Icon } from "@/components/ui";
import { Select } from "@/components/Select";
import { DatePicker } from "@/components/DatePicker";

interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}
interface Review {
  id: string;
  rating: number;
  feedback: string | null;
  redirected_to_google: number;
  created_at: number;
  contact_name: string | null;
}
interface Stats {
  total: number;
  average: number;
  byRating: Record<string, number>;
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" size={14} stroke={n <= rating ? "#f59e0b" : "#e5e7eb"} />
      ))}
    </span>
  );
}

export default function ReviewsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingFilter, setRatingFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [googleUrl, setGoogleUrl] = useState("");
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlSaved, setUrlSaved] = useState(false);
  const [urlError, setUrlError] = useState("");

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactId, setContactId] = useState("");
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sendOk, setSendOk] = useState(false);

  useEffect(() => {
    apiFetch("/api/reviews/settings").then((d) => setGoogleUrl(d.googleReviewUrl ?? "")).catch(() => {});
    apiFetch("/api/reviews/stats").then(setStats).catch(() => {});
    apiFetch("/api/contacts").then(setContacts).catch(() => {});
  }, []);

  function loadReviews() {
    const params = new URLSearchParams();
    if (ratingFilter) params.set("rating", ratingFilter);
    if (from) params.set("from", String(new Date(from).getTime()));
    if (to) params.set("to", String(new Date(to).getTime() + 86400000 - 1));
    apiFetch(`/api/reviews?${params}`).then(setReviews).catch(() => {});
  }
  useEffect(loadReviews, [ratingFilter, from, to]);

  async function saveGoogleUrl() {
    setSavingUrl(true);
    setUrlError("");
    try {
      await apiFetch("/api/reviews/settings", { method: "PATCH", body: JSON.stringify({ googleReviewUrl: googleUrl }) });
      setUrlSaved(true);
      setTimeout(() => setUrlSaved(false), 2000);
    } catch (err) {
      setUrlError((err as Error).message);
    } finally {
      setSavingUrl(false);
    }
  }

  async function sendRequest() {
    if (!contactId) return;
    setSending(true);
    setSendError("");
    setSendOk(false);
    try {
      await apiFetch("/api/reviews/request", { method: "POST", body: JSON.stringify({ contactId, channel }) });
      setSendOk(true);
      setContactId("");
      setTimeout(() => setSendOk(false), 3000);
    } catch (err) {
      setSendError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-8 max-w-[1000px]">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Reviews</h1>
        <div className="text-base text-muted">Send review requests, then catch low ratings before they hit Google.</div>
      </div>

      <Card>
        <div className="text-base font-semibold mb-1">Your Google review link</div>
        <div className="text-sm text-muted mb-4">4 and 5 star ratings get redirected here. Find it in your Google Business Profile under &ldquo;Ask for reviews&rdquo;.</div>
        <div className="flex flex-wrap items-end gap-3">
          <Input className="grow basis-64" placeholder="https://g.page/r/..." value={googleUrl} onChange={(e) => setGoogleUrl(e.target.value)} error={!!urlError} helperText={urlError} />
          <Button onClick={saveGoogleUrl} disabled={savingUrl}>{savingUrl ? "Saving…" : "Save"}</Button>
          {urlSaved && <span className="text-sm text-success self-center">Saved</span>}
        </div>
      </Card>

      <Card>
        <div className="text-base font-semibold mb-4">Send a review request</div>
        <div className="flex flex-wrap items-end gap-3">
          <Select className="w-full sm:w-64 h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={contactId} onChange={(e) => setContactId(e.target.value)}>
            <option value="">Choose a contact…</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select className="w-full sm:w-36 h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={channel} onChange={(e) => setChannel(e.target.value as "sms" | "email")}>
            <option value="sms">Text</option>
            <option value="email">Email</option>
          </Select>
          <Button icon="send" onClick={sendRequest} disabled={sending || !contactId}>{sending ? "Sending…" : "Send request"}</Button>
          {sendOk && <span className="text-sm text-success self-center">Sent</span>}
        </div>
        {sendError && <div className="text-sm text-error mt-2">{sendError}</div>}
      </Card>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
          <Card className="col-span-2">
            <div className="text-sm text-muted mb-1">Average rating</div>
            <div className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">{stats.total ? stats.average.toFixed(1) : "—"}</div>
            <div className="text-sm text-muted">{stats.total} total</div>
          </Card>
          {[5, 4, 3, 2, 1].map((n) => (
            <Card key={n}>
              <div className="flex items-center gap-1 mb-1"><Stars rating={n} /></div>
              <div className="text-xl font-semibold">{stats.byRating[n] ?? 0}</div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="text-base font-semibold grow basis-full sm:basis-auto">All reviews</div>
          <Select className="w-32 h-9 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value)}>
            <option value="">All stars</option>
            <option value="5">5 stars</option>
            <option value="4">4 stars</option>
            <option value="3">3 stars</option>
            <option value="2">2 stars</option>
            <option value="1">1 star</option>
          </Select>
          <DatePicker size="sm" placeholder="From" className="w-40" value={from} onChange={setFrom} />
          <DatePicker size="sm" placeholder="To" className="w-40" value={to} onChange={setTo} />
        </div>
        <div className="flex flex-col gap-3">
          {reviews.length === 0 && <div className="text-sm text-muted">No reviews yet.</div>}
          {reviews.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3 border-b border-hairline last:border-0">
              <Stars rating={r.rating} />
              <div className="grow min-w-0 basis-40">
                <div className="text-sm font-medium">{r.contact_name ?? "Unknown"}</div>
                {r.feedback && <div className="text-sm text-muted mt-0.5">{r.feedback}</div>}
              </div>
              {!!r.redirected_to_google && <Badge color="green">Sent to Google</Badge>}
              <div className="text-[13px] text-muted shrink-0">{new Date(r.created_at).toLocaleDateString()}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
