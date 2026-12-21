"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NETWORK_ERROR, REQUEST_FAILED, apiRequest } from "@/client/lib/api";

export type LeadFormValues = {
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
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
      const result = await apiRequest<{ id: string }>(leadId ? `/api/leads/${leadId}` : "/api/leads", {
        method: leadId ? "PATCH" : "POST",
        body: values,
      });
      if (!result.ok) {
        // Map the server's Zod errors (or a single-field conflict) onto the form fields.
        const details = result.error?.details;
        const errs: Record<string, string> = {};
        if (Array.isArray(details)) {
          for (const d of details) if (d.path && d.message) errs[d.path] = d.message;
        } else if (details?.field && result.error) {
          errs[details.field] = result.error.message;
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length === 0) setFormError(result.error?.message ?? REQUEST_FAILED);
        return;
      }
      if (onDone) onDone();
      router.push(`/leads/${result.data.id}`);
      router.refresh();
    } catch {
      setFormError(NETWORK_ERROR);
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
