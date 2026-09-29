"use client";

export type FormFieldType = "short_text" | "long_text" | "email" | "dropdown" | "checkbox" | "date" | "number" | "phone" | "url" | "time" | "radio";
export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
}

const INPUT = "w-full h-10 px-3.5 rounded-lg border border-hairline bg-(--tint,#ffffff) text-(--text,#111111) text-base outline-none focus:border-(--accent,#111111)";
const HTML_TYPE: Partial<Record<FormFieldType, string>> = {
  short_text: "text", email: "email", date: "date", number: "number", phone: "tel", url: "url", time: "time",
};

export function FormFields({ fields, answers, set }: { fields: FormField[]; answers: Record<string, string>; set: (id: string, value: string) => void }) {
  return (
    <>
    {fields.map((f) => (
      <div key={f.id} className="flex flex-col gap-2">
        {f.type === "checkbox" ? (
          <label className="flex items-center gap-3 text-sm font-medium">
            <input type="checkbox" checked={answers[f.id] === "Yes"} onChange={(e) => set(f.id, e.target.checked ? "Yes" : "")} required={f.required} />
            {f.label}
          </label>
        ) : (
          <>
            <label htmlFor={f.id} className="text-sm font-medium">
              {f.label}
              {f.required && <span className="text-error"> *</span>}
            </label>
            {f.type === "long_text" ? (
              <textarea id={f.id} rows={4} required={f.required} placeholder={f.placeholder} value={answers[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} className={`${INPUT} h-auto py-2`} />
            ) : f.type === "dropdown" ? (
              <select id={f.id} required={f.required} value={answers[f.id] ?? ""} onChange={(e) => set(f.id, e.target.value)} className={INPUT}>
                <option value="">Select…</option>
                {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === "radio" ? (
              <div className="flex flex-col gap-2">
                {(f.options ?? []).map((o) => (
                  <label key={o} className="flex items-center gap-3 text-sm">
                    <input type="radio" name={f.id} value={o} required={f.required} checked={answers[f.id] === o} onChange={() => set(f.id, o)} />
                    {o}
                  </label>
                ))}
              </div>
            ) : (
              <input
                id={f.id}
                type={HTML_TYPE[f.type] ?? "text"}
                required={f.required}
                placeholder={f.placeholder}
                min={f.min}
                max={f.max}
                value={answers[f.id] ?? ""}
                onChange={(e) => set(f.id, e.target.value)}
                className={INPUT}
              />
            )}
          </>
        )}
      </div>
    ))}
    </>
  );
}
