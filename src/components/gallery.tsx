import { getPhotos } from "@/lib/photos";
import { GalleryGrid } from "./gallery-grid";

export async function Gallery() {
  const photos = await getPhotos();

  if (photos.length === 0) {
    return <p className="py-24 text-center text-neutral-500">Photos coming soon.</p>;
  }

  return (
    <GalleryGrid
      photos={photos.map(({ id, url, width, height, blurDataURL }) => ({
        id,
        url,
        width,
        height,
        blurDataURL,
      }))}
    />
  );
}
