"use client";

import { ErrorState, Loading, PageHeader, Stat } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Paginated } from "@/lib/types";

/** Counts only: each request asks for one row and reads the total from "count". */
function useCount(path: string) {
  return useApi<Paginated<unknown>>(`${path}${path.includes("?") ? "&" : "?"}page_size=1`);
}

export default function AdminDashboard() {
  const pendingAgents = useCount("/agents/?approval_status=pending");
  const approvedAgents = useCount("/agents/?approval_status=approved");
  const allBatches = useCount("/batches/");
  const ungraded = useCount("/batches/?grading_status=pending");
  const waiting = useCount("/batches/?is_listed=false");
  const listings = useCount("/marketplace/listings/");
  const all = [pendingAgents, approvedAgents, allBatches, ungraded, waiting, listings];

  if (all.some((r) => r.loading)) return <Loading />;
  const failed = all.find((r) => r.error)?.error;
  if (failed) return <ErrorState error={failed} onRetry={() => all.forEach((r) => r.reload())} />;
  const n = (r: (typeof all)[number]) => r.data!.count;

  return (
    <>
      <PageHeader title="Administrator dashboard" subtitle="Live numbers from the database." />

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-600">Needs attention</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Agents waiting for approval" value={n(pendingAgents)} href="/admin/agents" hint={n(pendingAgents) ? "Review applications" : "Nothing waiting"} />
        <Stat label="Batches not graded" value={n(ungraded)} href="/admin/batches" hint="Cannot be listed until graded" />
        <Stat label="Batches not yet listed" value={n(waiting)} href="/admin/batches" hint="Grade A or B, then publish" />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-stone-600">Totals</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Approved field agents" value={n(approvedAgents)} href="/admin/agents" />
        <Stat label="Crop batches" value={n(allBatches)} href="/admin/batches" />
        <Stat label="Marketplace listings" value={n(listings)} href="/marketplace" />
      </div>
    </>
  );
}
