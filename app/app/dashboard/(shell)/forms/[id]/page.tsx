"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Input, Badge, SegmentedControl, IconButton, EmptyState, Toggle, Textarea } from "@/components/ui";
import { Select } from "@/components/Select";
import { DataTable } from "@/components/DataTable";
import { dialogs } from "@/components/Dialog";

import { ScrollArea } from "@/components/ScrollArea";
type FieldType =
  | "short_text" | "long_text" | "email" | "dropdown" | "checkbox" | "date"
  | "number" | "phone" | "url" | "time" | "radio";

interface Field {
  id: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
}

interface Form {
  id: string;
  name: string;
  title: string | null;
  subtitle: string | null;
  status: "draft" | "published";
  fields: Field[];
}

interface Response {
  id: string;
  answers: Record<string, string>;
  created_at: number;
}

const TYPE_LABEL: Record<FieldType, string> = {
  short_text: "Short text",
  long_text: "Long text",
  email: "Email",
  dropdown: "Dropdown",
  checkbox: "Checkbox",
  date: "Date",
  number: "Number",
  phone: "Phone",
  url: "Website URL",
  time: "Time",
  radio: "Multiple choice",
};

const HAS_OPTIONS: FieldType[] = ["dropdown", "radio"];

const ADD_TYPES = Object.keys(TYPE_LABEL) as FieldType[];

export default function FormBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const session = useSession();
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [responses, setResponses] = useState<Response[]>([]);
  const [tab, setTab] = useState("build");
  const [selected, setSelected] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!session) return;
    apiFetch(`/api/forms/${id}`).then((f: Form) => {
      setForm(f);
      setSelected(f.fields[0]?.id ?? null);
    });
  }, [session, id]);

  useEffect(() => {
    if (session && tab === "responses") apiFetch(`/api/forms/${id}/responses`).then(setResponses);
  }, [session, id, tab]);

  if (!session || !form) return null;

  const field = form.fields.find((f) => f.id === selected) ?? null;

  async function save(next: Partial<Form>) {
    const merged = { ...form!, ...next };
    setForm(merged);
    setSaving(true);
    try {
      await apiFetch(`/api/forms/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: merged.name, title: merged.title, subtitle: merged.subtitle, fields: merged.fields }),
      });
    } finally {
      setSaving(false);
    }
  }

  function patchField(fieldId: string, patch: Partial<Field>) {
    save({ fields: form!.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)) });
  }

  function addField(type: FieldType) {
    const newField: Field = {
      id: crypto.randomUUID(),
      label: TYPE_LABEL[type],
      type,
      placeholder: "",
      required: false,
      ...(HAS_OPTIONS.includes(type) ? { options: ["Option 1", "Option 2"] } : {}),
    };
    save({ fields: [...form!.fields, newField] });
    setSelected(newField.id);
  }

  function moveField(fieldId: string, toIndex: number) {
    const from = form!.fields.findIndex((f) => f.id === fieldId);
    if (from === -1 || from === toIndex) return;
    const next = [...form!.fields];
    const [moved] = next.splice(from, 1);
    next.splice(toIndex, 0, moved);
    save({ fields: next });
  }

  function deleteField(fieldId: string) {
    const remaining = form!.fields.filter((f) => f.id !== fieldId);
    save({ fields: remaining });
    if (selected === fieldId || !remaining.some((f) => f.id === selected)) setSelected(remaining[0]?.id ?? null);
  }

  function duplicateField(fieldId: string) {
    const source = form!.fields.find((f) => f.id === fieldId);
    if (!source) return;
    const copy = { ...source, id: crypto.randomUUID(), label: `${source.label} (copy)` };
    const at = form!.fields.findIndex((f) => f.id === fieldId);
    const next = [...form!.fields];
    next.splice(at + 1, 0, copy);
    save({ fields: next });
    setSelected(copy.id);
  }

  async function togglePublish() {
    const status = form!.status === "published" ? "draft" : "published";
    setForm({ ...form!, status });
    await apiFetch(`/api/forms/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  }

  async function remove() {
    if (!(await dialogs.confirm({ title: `Delete "${form!.name}"?`, description: "This also deletes its responses.", confirmLabel: "Delete", danger: true }))) return;
    await apiFetch(`/api/forms/${id}`, { method: "DELETE" });
    router.push("/dashboard/forms");
  }

  return (
    <div className="flex flex-col h-full">
      <div className="min-h-16 py-2 px-4 sm:px-6 lg:px-8 border-b border-hairline flex flex-wrap items-center justify-between shrink-0 gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard/forms">
            <IconButton icon="chevronLeft" label="Back to forms" />
          </Link>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            onBlur={(e) => save({ name: e.target.value })}
            className="text-lg sm:text-[22px] font-semibold tracking-[-0.3px] bg-transparent outline-none min-w-0 w-full max-w-60 sm:max-w-none"
          />
          <Badge color={form.status === "published" ? "green" : "gray"}>
            {form.status === "published" ? "Published" : "Draft"}
          </Badge>
          {saving && <span className="text-[13px] text-muted">Saving…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "build", label: "Build" },
              { value: "responses", label: "Responses" },
            ]}
          />
          {form.status === "published" && (
            <>
              <a href={`/f/${form.id}`} target="_blank" rel="noreferrer">
                <Button variant="secondary">View form</Button>
              </a>
              <Button
                variant="secondary"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/f/${form.id}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? "Link copied" : "Copy link"}
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={togglePublish}>
            {form.status === "published" ? "Unpublish" : "Publish"}
          </Button>
        </div>
      </div>

      {tab === "responses" ? (
        <div className="p-4 sm:p-6 lg:p-8">
          {responses.length === 0 ? (
            <EmptyState title="No responses yet" note="Publish the form and share it to start collecting." />
          ) : (
            <DataTable
              data={responses}
              getRowId={(r) => r.id}
              columns={[
                {
                  key: "answers",
                  header: "Answers",
                  cell: (r) => (
                    <div className="flex flex-col gap-1 min-w-0">
                      {form.fields.map((f) =>
                        r.answers[f.id] ? (
                          <div key={f.id} className="text-sm">
                            <span className="text-muted">{f.label}: </span>
                            <span className="font-medium">{r.answers[f.id]}</span>
                          </div>
                        ) : null
                      )}
                    </div>
                  ),
                },
                { key: "received", header: "Received", width: "220px", hideBelow: "sm", sortValue: (r) => r.created_at, cell: (r) => <div className="text-sm text-body">{new Date(r.created_at).toLocaleString()}</div> },
              ]}
            />
          )}
        </div>
      ) : (
        <div className="flex grow min-h-0 flex-col lg:flex-row">
          <ScrollArea className="grow min-h-0 bg-surface-soft" contentClassName="p-4 sm:p-6 lg:p-8 flex justify-center">
            <div className="w-full max-w-[600px] flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <input
                  value={form.title ?? ""}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  onBlur={(e) => save({ title: e.target.value })}
                  placeholder="Form heading"
                  className="text-[28px] font-semibold tracking-[-0.5px] bg-transparent outline-none"
                />
                <input
                  value={form.subtitle ?? ""}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  onBlur={(e) => save({ subtitle: e.target.value })}
                  placeholder="Add a short description"
                  className="text-base text-muted bg-transparent outline-none"
                />
              </div>

              <div className="flex flex-col gap-3">
                {form.fields.map((f, index) => {
                  const dragFrom = dragId ? form.fields.findIndex((x) => x.id === dragId) : -1;
                  const showLine = dragId && overId === f.id && dragId !== f.id;
                  return (
                  <div
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    draggable
                    onClick={() => setSelected(f.id)}
                    onKeyDown={(e) => e.key === "Enter" && setSelected(f.id)}
                    onDragStart={(e) => {
                      setDragId(f.id);
                      setSelected(f.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverId(null);
                    }}
                    onDragOver={(e) => {
                      if (!dragId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setOverId(f.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragId) moveField(dragId, index);
                      setDragId(null);
                      setOverId(null);
                    }}
                    className={`relative select-none cursor-grab active:cursor-grabbing text-left bg-canvas rounded-xl p-4 flex flex-col gap-2 border ${
                      selected === f.id ? "border-ink" : "border-hairline"
                    } ${dragId === f.id ? "opacity-40" : ""} ${
                      showLine ? (dragFrom > index ? "shadow-[0_-3px_0_0_#3b82f6]" : "shadow-[0_3px_0_0_#3b82f6]") : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-base font-semibold">
                        <span className="text-muted-soft" aria-hidden="true">⠿</span>
                        <span>
                          {f.label}
                          {f.required && <span className="text-muted"> *</span>}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge>{TYPE_LABEL[f.type]}</Badge>
                        <IconButton
                          icon="trash"
                          label={`Delete ${f.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteField(f.id);
                          }}
                        />
                      </div>
                    </div>
                    <div className="h-10 px-3.5 flex items-center border border-hairline rounded-lg text-base text-muted-soft">
                      {f.type === "dropdown"
                        ? f.options?.[0] ?? "Select an option"
                        : f.type === "radio"
                          ? (f.options ?? []).filter(Boolean).join("  ·  ") || "Add choices"
                          : f.placeholder || "—"}
                    </div>
                  </div>
                  );
                })}
              </div>

              <div className="bg-canvas border border-dashed border-hairline rounded-xl p-4 flex flex-col gap-3">
                <div className="text-sm font-medium text-muted">Add a field</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ADD_TYPES.map((t) => (
                    <Button key={t} variant="secondary" onClick={() => addField(t)}>
                      + {TYPE_LABEL[t]}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </ScrollArea>

          <ScrollArea className="w-full lg:w-80 h-2/5 lg:h-auto shrink-0 border-t lg:border-t-0 lg:border-l border-hairline" contentClassName="p-4 sm:p-6 flex flex-col gap-6">
            {field ? (
              <>
                <div className="flex flex-col gap-1">
                  <div className="text-base font-semibold">Field settings</div>
                  <div className="text-[13px] font-medium text-muted">{field.label}</div>
                </div>
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-2">
                    <span className="text-sm font-medium">Label</span>
                    <Input value={field.label} onChange={(e) => patchField(field.id, { label: e.target.value })} />
                  </label>
                  {field.type !== "checkbox" && !HAS_OPTIONS.includes(field.type) && (
                    <label className="flex flex-col gap-2">
                      <span className="text-sm font-medium">Placeholder</span>
                      <Input
                        value={field.placeholder ?? ""}
                        onChange={(e) => patchField(field.id, { placeholder: e.target.value })}
                      />
                    </label>
                  )}
                  {field.type === "number" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium">Minimum</span>
                        <Input
                          type="number"
                          value={field.min ?? ""}
                          onChange={(e) => patchField(field.id, { min: e.target.value === "" ? undefined : Number(e.target.value) })}
                        />
                      </label>
                      <label className="flex flex-col gap-2">
                        <span className="text-sm font-medium">Maximum</span>
                        <Input
                          type="number"
                          value={field.max ?? ""}
                          onChange={(e) => patchField(field.id, { max: e.target.value === "" ? undefined : Number(e.target.value) })}
                        />
                      </label>
                    </div>
                  )}
                  {HAS_OPTIONS.includes(field.type) && (
                    <label className="flex flex-col gap-2">
                      <span className="text-sm font-medium">Options (one per line)</span>
                      <Textarea
                        rows={4}
                        value={(field.options ?? []).join("\n")}
                        onChange={(e) => patchField(field.id, { options: e.target.value.split("\n") })}
                       
                      />
                    </label>
                  )}
                  <label className="flex flex-col gap-2">
                    <span className="text-sm font-medium">Field type</span>
                    <Select
                      value={field.type}
                      onChange={(e) => patchField(field.id, { type: e.target.value as FieldType })}
                      className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                    >
                      {ADD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <Toggle checked={field.required ?? false} onChange={(required) => patchField(field.id, { required })} />
                    <span className="text-sm font-medium">Required field</span>
                  </label>
                </div>
                <div className="mt-auto flex flex-col gap-3">
                  <Button variant="secondary" onClick={() => duplicateField(field.id)}>
                    Duplicate field
                  </Button>
                  <Button variant="ghost" onClick={() => deleteField(field.id)}>
                    Delete field
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-sm text-muted">Add a field to start building.</div>
            )}
            <Button variant="ghost" onClick={remove}>
              Delete form
            </Button>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}
