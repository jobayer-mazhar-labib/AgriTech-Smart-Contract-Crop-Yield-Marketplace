"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Card, CropPhoto, ErrorState, GradeBadge, Loading, StatusBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import { formatDate, kg, taka } from "@/lib/format";
import type { Listing } from "@/lib/types";

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const listing = useApi<Listing>(`/marketplace/listings/${id}/`);
  const [photoIndex, setPhotoIndex] = useState(0);

  if (listing.loading) return <Loading />;
  if (listing.error) {
    return listing.error.status === 404 ? (
      <ErrorState error={{ message: "This listing does not exist or is no longer available." }} />
    ) : (
      <ErrorState error={listing.error} onRetry={listing.reload} />
    );
  }
  const item = listing.data!;
  const photo = item.photos[Math.min(photoIndex, item.photos.length - 1)];

  return (
    <>
      <Link href="/marketplace" className="text-sm font-medium text-leaf-700 underline">← Back to marketplace</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <Card className="overflow-hidden">
            <CropPhoto src={photo?.image_url} alt={`${item.crop_name} batch ${item.batch_code}`} className="h-72 w-full sm:h-96" />
            {item.photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {item.photos.map((p, index) => (
                  <button key={p.id} type="button" onClick={() => setPhotoIndex(index)} aria-label={`Show photo ${index + 1}`}
                    className={`shrink-0 overflow-hidden rounded-lg border-2 ${index === photoIndex ? "border-leaf-600" : "border-transparent"}`}>
                    <CropPhoto src={p.image_url} alt="" className="h-16 w-20" />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="mt-6 p-5">
            <h2 className="font-bold text-stone-900">Batch details</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              <Detail label="Batch ID" value={item.batch_code} />
              <Detail label="Harvest date" value={formatDate(item.harvest_date)} />
              <Detail label="Origin" value={item.region} />
              <Detail label="Field agent" value={item.agent_name} />
              <Detail label="Total batch size" value={kg(item.total_quantity_kg)} />
              <Detail label="Listed on" value={formatDate(item.published_at)} />
              <Detail
                label="GPS"
                value={item.latitude && item.longitude ? (
                  <a className="text-leaf-700 underline" target="_blank" rel="noreferrer"
                    href={`https://www.openstreetmap.org/?mlat=${item.latitude}&mlon=${item.longitude}#map=13/${item.latitude}/${item.longitude}`}>
                    {Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}
                  </a>
                ) : "Not recorded"}
              />
            </dl>
            {item.notes && <p className="mt-4 border-t border-stone-100 pt-3 text-sm text-stone-700">{item.notes}</p>}
          </Card>

          <Card className="mt-6 p-5 text-sm">
            <h2 className="font-bold text-stone-900">About the grade</h2>
            <p className="mt-2 text-stone-700">
              {item.grade_source === "manual"
                ? "This grade was entered manually by an administrator. It is not an AI prediction."
                : "This grade comes from an image model that classifies leaf health in the batch photos. The percentage is the model's confidence in its own prediction."}
            </p>
            <p className="mt-2 text-stone-600">
              A leaf-health grade is a screening aid. It does not certify the quality of the harvested produce; inspect
              the goods before buying.
            </p>
          </Card>
        </div>

        <div>
          <Card className="p-5 lg:sticky lg:top-6">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-stone-900">{item.crop_name}</h1>
              <GradeBadge grade={item.grade} confidence={item.grade_confidence} />
            </div>
            <p className="mt-1 text-sm text-stone-600">{item.region}</p>
            <p className="mt-4"><span className="text-3xl font-bold tabular-nums">{taka(item.price_per_kg)}</span><span className="text-stone-600"> / kg</span></p>
            <p className="mt-1 text-sm text-stone-600">{kg(item.available_quantity_kg)} available</p>

            <div className="mt-5 border-t border-stone-100 pt-5">
              {item.status !== "active" ? (
                <div className="flex items-center gap-2 text-sm text-stone-700">
                  <StatusBadge status={item.status} /> This listing is not available.
                </div>
              ) : (
                <p className="text-sm text-stone-600">
                  Bulk ordering and the simulated escrow payment are the next phase of the project (weeks 7 to 9).
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd className="font-medium text-stone-900">{value}</dd>
    </div>
  );
}
