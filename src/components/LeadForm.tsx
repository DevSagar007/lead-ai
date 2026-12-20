"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type LeadFormValues = {
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
};

type ApiError = {
  error: { code: string; message: string; details?: { path?: string; field?: string; message?: string }[] | { field?: string } };
};

const EMPTY: LeadFormValues = { name: "", email: "", phone: "", company: "", message: "" };

/** Shared create/edit form. Server-side Zod is the source of truth; we just show its errors. */
export function LeadForm({
  leadId,
  initial,
  onDone,
}: {
  leadId?: string;
  initial?: LeadFormValues;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<LeadFormValues>(initial ?? EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (k: keyof LeadFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const res = await fetch(leadId ? `/api/leads/${leadId}` : "/api/leads", {
        method: leadId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as ApiError | null;
        const details = body?.error.details;
        const errs: Record<string, string> = {};
        if (Array.isArray(details)) {
          for (const d of details) if (d.path && d.message) errs[d.path] = d.message;
        } else if (details?.field) {
          errs[details.field] = body!.error.message;
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length === 0) setFormError(body?.error.message ?? "Request failed");
        return;
      }
      const lead = (await res.json()) as { id: string };
      if (onDone) onDone();
      router.push(`/leads/${lead.id}`);
      router.refresh();
    } catch {
      setFormError("Network error — please try again");
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof LeadFormValues, label: string, opts: { required?: boolean; type?: string } = {}) => (
    <div className="field">
      <label htmlFor={k}>
        {label}
        {opts.required && " *"}
      </label>
      {k === "message" ? (
        <textarea id={k} value={values[k]} onChange={set(k)} required={opts.required} maxLength={2000} />
      ) : (
        <input id={k} type={opts.type ?? "text"} value={values[k]} onChange={set(k)} required={opts.required} />
      )}
      {fieldErrors[k] && <span className="field-error">{fieldErrors[k]}</span>}
    </div>
  );

  return (
    <form className="form" onSubmit={submit} noValidate>
      {formError && <div className="alert">{formError}</div>}
      {field("name", "Name", { required: true })}
      {field("email", "Email", { required: true, type: "email" })}
      {field("phone", "Phone", { type: "tel" })}
      {field("company", "Company")}
      {field("message", "Message", { required: true })}
      <div className="row">
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? "Saving…" : leadId ? "Save changes" : "Create lead"}
        </button>
        {onDone && (
          <button className="btn" type="button" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
