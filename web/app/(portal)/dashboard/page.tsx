"use client";

import Link from "next/link";
import { EmptyState, ErrorState, GradeBadge, Loading, PageHeader, Stat, buttonClass } from "@/components/ui";
import { useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { kg, taka } from "@/lib/format";
import type { Listing, Paginated } from "@/lib/types";

interface Facets {
  crops: string[];
  regions: string[];
  min_price: string | null;
  max_price: string | null;
}

/** Buyer home: what is on the marketplace right now. */
export default function BuyerDashboard() {
  const { user } = useAuth();
  const latest = useApi<Paginated<Listing>>("/marketplace/listings/?page_size=8");
  const facets = useApi<Facets>("/marketplace/listings/facets/");

  if (latest.loading || facets.loading) return <Loading />;
  const failed = latest.error ?? facets.error;
  if (failed) return <ErrorState error={failed} onRetry={() => { latest.reload(); facets.reload(); }} />;
  const f = facets.data!;

  return (
    <>
      <PageHeader
        title={`Welcome, ${user?.full_name || user?.username}`}
        subtitle="Graded crop batches from approved field agents."
        action={<Link href="/marketplace" className={buttonClass()}>Browse marketplace</Link>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Listings available" value={latest.data!.count} href="/marketplace" />
        <Stat label="Crops" value={f.crops.length} hint={f.crops.slice(0, 4).join(", ")} href="/marketplace" />
        <Stat label="Regions" value={f.regions.length} hint={f.regions.slice(0, 4).join(", ")} href="/marketplace" />
        <Stat label="Price range per kg" value={f.min_price && f.max_price ? `${taka(f.min_price)} – ${taka(f.max_price)}` : "–"} />
      </div>

      <h2 className="mb-3 mt-10 text-lg font-bold text-stone-900">New on the marketplace</h2>
      {latest.data!.results.length === 0 ? (
        <EmptyState title="No listings right now">Listings appear here once an administrator publishes graded batches.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {latest.data!.results.map((listing) => (
            <Link key={listing.id} href={`/marketplace/${listing.id}`} className="rounded-xl border border-stone-200 bg-white p-4 hover:border-leaf-500">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-stone-900">{listing.crop_name}</p>
                <GradeBadge grade={listing.grade} />
              </div>
              <p className="text-sm text-stone-600">{listing.region}</p>
              <p className="mt-3 text-sm"><span className="font-bold tabular-nums">{taka(listing.price_per_kg)}</span> / kg</p>
              <p className="text-xs text-stone-500">{kg(listing.available_quantity_kg)} available</p>
            </Link>
          ))}
        </div>
      )}

      <p className="mt-10 text-sm text-stone-500">
        Next phase (weeks 7 to 9): bulk orders, order tracking and the simulated escrow ledger.
      </p>
    </>
  );
}
