"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Textarea, Icon, IconButton } from "@/components/ui";
import { Select } from "@/components/Select";
import { Progress } from "@/components/Progress";

import { ScrollArea } from "@/components/ScrollArea";
const EXAMPLES = ["Webinar signup", "Free audit request", "Discovery call booking"];

const EXAMPLE_TEXT: Record<string, string> = {
  "Webinar signup":
    "A landing page for a free webinar. A short headline, a signup form with name and email, then a booking page for a discovery call.",
  "Free audit request": "A landing page offering a free marketing audit, with a short pitch and a form to request it.",
  "Discovery call booking": "A simple page inviting visitors to book a 30 minute discovery call, with a booking form.",
};

interface Named {
  id: string;
  name: string;
}
interface Plan {
  summary: string;
  sections: string[];
  needsForm: boolean;
  needsBooking: boolean;
}
type Stage = "prompt" | "planning" | "plan" | "building";

// "existing:<id>", "create" or "empty" -> what the API expects.
function toChoice(v: string) {
  return v.startsWith("existing:") ? { mode: "existing", id: v.slice(9) } : { mode: v === "create" ? "create" : "empty" };
}

function EmbedPicker({ label, hint, value, onChange, items, createLabel }: { label: string; hint: string; value: string; onChange: (v: string) => void; items: Named[]; createLabel: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium">{label}</label>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm">
        {items.length > 0 && (
          <optgroup label="Use one you already made">
            {items.map((i) => <option key={i.id} value={`existing:${i.id}`}>{i.name}</option>)}
          </optgroup>
        )}
        <option value="create">{createLabel}</option>
        <option value="empty">Leave an empty spot for now</option>
      </Select>
      <div className="text-[13px] text-muted">{hint}</div>
    </div>
  );
}

// The steps the assistant says it is working through. `active` is the step in progress; earlier ones are done.
function Steps({ steps, active }: { steps: string[]; active: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Progress value={Math.min(100, (active / steps.length) * 100)} size="sm" />
      {steps.map((label, i) => (
        <div key={label} className="flex items-center gap-3 text-sm">
          {i < active ? (
            <span className="h-5 w-5 rounded-full bg-success/15 flex items-center justify-center"><Icon name="check" size={12} stroke="#10b981" /></span>
          ) : i === active ? (
            <span className="h-5 w-5 rounded-full border-2 border-ink border-t-transparent animate-spin" />
          ) : (
            <span className="h-5 w-5 rounded-full border border-hairline" />
          )}
          <span className={i > active ? "text-muted-soft" : i === active ? "font-medium" : "text-muted"}>{label}</span>
        </div>
      ))}
    </div>
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return <div className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-surface-card px-4 py-3 text-sm whitespace-pre-wrap">{children}</div>;
}

export default function DescribeWebsitePage() {
  const session = useSession();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("prompt");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [forms, setForms] = useState<Named[]>([]);
  const [eventTypes, setEventTypes] = useState<Named[]>([]);
  const [formChoice, setFormChoice] = useState("create");
  const [bookingChoice, setBookingChoice] = useState("create");
  const [step, setStep] = useState(0);

  // Advance the visible step every few seconds while a stage is running. The last step stays put until
  // the real request finishes, so the list never claims to be done before the work is.
  const stepCount = stage === "planning" ? 3 : stage === "building" ? 4 : 0;
  useEffect(() => {
    if (!stepCount) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, stepCount - 1)), stage === "planning" ? 1400 : 7000);
    return () => clearInterval(t);
  }, [stage, stepCount]);

  if (!session) return null;

  // Step 1: the AI reads the request and reports what it understood, while we look up their forms and booking pages.
  async function start() {
    if (!description.trim()) {
      setError("Describe what the page should do first.");
      return;
    }
    setError(null);
    setStage("planning");
    try {
      const [p, formList, etList]: [Plan, Named[], Named[]] = await Promise.all([
        apiFetch("/api/websites/plan", { method: "POST", body: JSON.stringify({ description: description.trim() }) }),
        apiFetch("/api/forms").catch(() => []),
        apiFetch("/api/event-types").catch(() => []),
      ]);
      setPlan(p);
      setForms(formList);
      setEventTypes(etList);
      // Start on their first existing one, or on "make one for me" if they have none.
      setFormChoice(formList[0] ? `existing:${formList[0].id}` : "create");
      setBookingChoice(etList[0] ? `existing:${etList[0].id}` : "create");
      setStage("plan");
    } catch (err) {
      setError((err as Error).message);
      setStage("prompt");
    }
  }

  // Step 2: with their answers, build the site.
  async function build() {
    if (!plan) return;
    setError(null);
    setStage("building");
    try {
      const embeds = {
        ...(plan.needsForm ? { form: toChoice(formChoice) } : {}),
        ...(plan.needsBooking ? { booking: toChoice(bookingChoice) } : {}),
      };
      const site = await apiFetch("/api/websites/generate", {
        method: "POST",
        body: JSON.stringify({ description: description.trim(), plan, embeds }),
      });
      router.push(`/editor/${site.id}`);
    } catch (err) {
      setError((err as Error).message);
      setStage("plan");
    }
  }

  const buildSteps = [
    "Writing the page",
    ...(plan?.needsForm ? ["Connecting your form"] : []),
    ...(plan?.needsBooking ? ["Connecting your booking calendar"] : []),
    "Polishing the design",
  ];

  return (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 sm:px-6 lg:px-8 border-b border-hairline flex items-center gap-3 shrink-0">
        <Link href="/dashboard/websites/new">
          <IconButton icon="chevronLeft" label="Back" />
        </Link>
        <div className="hidden sm:block text-sm font-medium text-muted">New website</div>
        <div className="hidden sm:block text-sm font-medium text-muted-soft">/</div>
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Describe it</div>
      </div>

      <ScrollArea className="grow" contentClassName="flex justify-center p-4 sm:p-6 lg:p-8 min-h-full">
        <div className="w-full max-w-180 flex flex-col gap-6 my-auto">
          {stage === "prompt" && (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-1px]">Describe your website</h1>
                <div className="text-base text-muted">
                  Tell us who it is for and what visitors should do. I&apos;ll plan it with you, then build it.
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="desc" className="text-sm font-medium">What should it do?</label>
                <Textarea
                  id="desc"
                  rows={7}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="A landing page for a free webinar. A short headline, a signup form with name and email, then a booking step."
                  className="w-full"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-[13px] font-medium text-muted pr-1">Try an example</div>
                {EXAMPLES.map((chip) => (
                  <button key={chip} type="button" onClick={() => setDescription(EXAMPLE_TEXT[chip])} className="bg-surface-card rounded-full px-3 py-1 text-[13px] font-medium hover:bg-hairline">
                    {chip}
                  </button>
                ))}
              </div>

              {error && <p className="text-sm text-error">{error}</p>}

              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="text-sm text-muted">Generated results are a starting point. You can edit every part.</div>
                <div className="flex items-center gap-3">
                  <Link href="/dashboard/websites"><Button variant="secondary" type="button">Cancel</Button></Link>
                  <Button type="button" onClick={start}>
                    <Icon name="ai" stroke="#ffffff" />
                    Continue
                  </Button>
                </div>
              </div>
            </>
          )}

          {stage !== "prompt" && (
            <div className="flex flex-col gap-6">
              <Bubble>{description}</Bubble>

              {stage === "planning" && (
                <div className="flex flex-col gap-4">
                  <div className="text-base font-semibold">Reading your request…</div>
                  <Steps steps={["Understanding what you asked for", "Planning the sections and tone", "Checking your forms and booking pages"]} active={step} />
                </div>
              )}

              {plan && stage !== "planning" && (
                <div className="flex flex-col gap-4">
                  <div className="text-base font-semibold">Here&apos;s my plan</div>
                  <p className="text-base text-body">{plan.summary}</p>
                  <div className="flex flex-wrap gap-2">
                    {plan.sections.map((s, i) => (
                      <span key={s + i} className="rounded-full bg-surface-card px-3 py-1 text-[13px] font-medium">{i + 1}. {s}</span>
                    ))}
                  </div>
                </div>
              )}

              {stage === "plan" && plan && (
                <>
                  {(plan.needsForm || plan.needsBooking) && (
                    <div className="flex flex-col gap-4">
                      <div className="text-base font-semibold">Before I build it</div>
                      <p className="text-sm text-muted">
                        {plan.needsForm && plan.needsBooking
                          ? "This page needs a form and a booking calendar. Which should I connect?"
                          : plan.needsForm
                            ? "This page needs a form. Which should I connect?"
                            : "This page needs a booking calendar. Which should I connect?"}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        {plan.needsForm && (
                          <EmbedPicker
                            label="Form"
                            value={formChoice}
                            onChange={setFormChoice}
                            items={forms}
                            createLabel="Make a new form for me"
                            hint="Visitors fill this in on your site, and each response becomes a lead."
                          />
                        )}
                        {plan.needsBooking && (
                          <EmbedPicker
                            label="Booking calendar"
                            value={bookingChoice}
                            onChange={setBookingChoice}
                            items={eventTypes}
                            createLabel="Make a booking page for me"
                            hint="Visitors pick a time from your availability."
                          />
                        )}
                      </div>
                    </div>
                  )}
                  {error && <p className="text-sm text-error">{error}</p>}
                  <div className="flex items-center gap-3">
                    <Button type="button" onClick={build}>
                      <Icon name="ai" stroke="#ffffff" />
                      Build my website
                    </Button>
                    <Button variant="secondary" type="button" onClick={() => setStage("prompt")}>Change my request</Button>
                  </div>
                </>
              )}

              {stage === "building" && (
                <div className="flex flex-col gap-4">
                  <div className="text-base font-semibold">Building your website…</div>
                  <Steps steps={buildSteps} active={step} />
                  <p className="text-[13px] text-muted">This usually takes under a minute. Stay on this page.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
