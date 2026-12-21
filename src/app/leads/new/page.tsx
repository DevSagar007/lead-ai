import { LeadForm } from "@/client/features/leads/LeadForm";

export default function NewLeadPage() {
  return (
    <>
      <h1>New lead</h1>
      <div className="card">
        <LeadForm />
      </div>
    </>
  );
}
