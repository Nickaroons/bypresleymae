import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { isStorageReady, listPhotos } from "@/lib/photos";
import { PhotoManager } from "./photo-manager";

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="text-neutral-500">Loading…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await requireAdmin();
  return <PhotoManager photos={await listPhotos()} storageReady={isStorageReady()} />;
}
