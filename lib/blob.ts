import { del, put } from "@vercel/blob";

/** Stores gzipped HTML privately. */
export async function storeCapture(key: string, gzipped: Buffer): Promise<void> {
  await put(key, gzipped, {
    access: "private",
    contentType: "application/gzip",
    addRandomSuffix: false,
  });
}

export async function deleteCapture(key: string): Promise<void> {
  await del(key);
}
