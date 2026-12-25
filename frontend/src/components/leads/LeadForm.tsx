"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { NETWORK_ERROR, REQUEST_FAILED, apiRequest } from "@/lib/api";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type LeadFormValues = {
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
};

const EMPTY: LeadFormValues = { name: "", email: "", phone: "", company: "", message: "" };

/** Shared create/edit form. The API's validation is the source of truth; we just show its errors. */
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
        // Map the API's validation errors (or a single-field conflict) onto the form fields.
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

  const field = (k: keyof LeadFormValues, label: string, opts: { required?: boolean; type?: string } = {}) => {
    const error = fieldErrors[k];
    const props = {
      id: k,
      value: values[k],
      onChange: set(k),
      required: opts.required,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${k}-error` : undefined,
    };
    return (
      // content-start: keep label and input at the top when the field next to it shows an error
      <div className={k === "message" ? "grid content-start gap-2 sm:col-span-2" : "grid content-start gap-2"}>
        <Label htmlFor={k}>
          {label}
          {opts.required && <span className="text-destructive">*</span>}
        </Label>
        {k === "message" ? (
          <Textarea {...props} maxLength={2000} rows={5} />
        ) : (
          <Input {...props} type={opts.type ?? "text"} />
        )}
        {error && (
          <p id={`${k}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {formError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("name", "Name", { required: true })}
        {field("email", "Email", { required: true, type: "email" })}
        {field("phone", "Phone", { type: "tel" })}
        {field("company", "Company")}
        {field("message", "Message", { required: true })}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : leadId ? "Save changes" : "Create lead"}
        </Button>
        {onDone && (
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
