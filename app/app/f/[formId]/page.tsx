"use client";

import { use, useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { Button } from "@/components/ui";
import { onAccent } from "@/lib/color";
import { useEmbedMode } from "@/lib/useEmbedMode";
import { FormFields, type FormField as Field } from "@/components/FormFields";

interface PublicForm {
  id: string;
  name: string;
  title: string | null;
  subtitle: string | null;
  color: string;
  color_secondary: string;
  color_text: string;
  color_card: string;
  fields: Field[];
}

export default function PublicFormPage({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = use(params);
  const embed = useEmbedMode();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/public/forms/${formId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setForm)
      .catch(() => setNotFound(true));
  }, [formId]);

  const set = (id: string, value: string) => setAnswers((a) => ({ ...a, [id]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/public/forms/${formId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answers),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (notFound) return <main className="min-h-screen flex items-center justify-center p-8 text-muted">This form isn&apos;t available.</main>;
  if (!form) return null;

  return (
    <main
      className={embed ? "flex items-start justify-center" : "min-h-screen flex items-start justify-center p-6 md:py-16"}
      style={
        {
          "--accent": form.color,
          "--tint": form.color_secondary,
          "--text": form.color_text,
          "--muted": `color-mix(in srgb, ${form.color_text} 60%, transparent)`,
          "--card-shadow": embed ? "none" : `0 8px 32px color-mix(in srgb, ${form.color_secondary} 70%, black 12%)`,
          accentColor: form.color,
          background: embed ? "transparent" : `color-mix(in srgb, ${form.color_secondary} 35%, white)`,
          color: form.color_text,
        } as React.CSSProperties
      }
    >
      <div className={`w-full max-w-lg rounded-2xl shadow-(--card-shadow) ${embed ? "p-4 max-w-none" : "border border-hairline p-8"}`} style={{ background: form.color_card }}>
        {done ? (
          <div className="py-8 text-center">
            <h1 className="text-xl font-semibold">Thank you!</h1>
            <p className="mt-2 text-sm text-(--muted)">Your response has been sent.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h1 className="text-[28px] font-semibold tracking-[-0.5px] leading-tight">{form.title || form.name}</h1>
              {form.subtitle && <p className="text-base text-(--muted)">{form.subtitle}</p>}
            </div>
            <FormFields fields={form.fields} answers={answers} set={set} />
            {error && <p className="text-[13px] text-error">{error}</p>}
            <Button type="submit" disabled={busy} className="self-start" style={{ background: form.color, color: onAccent(form.color) }}>{busy ? "Sending…" : "Submit"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
