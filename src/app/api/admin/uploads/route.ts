import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { withRole } from "@/middlewares/withRole";

const BUCKET = "uploads";
// Hosting platforms such as Vercel reject request bodies above about 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(req: NextRequest) {
  const guard = await withRole(["admin"])(req);
  if (guard instanceof NextResponse) return guard;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Server only: this key bypasses all database and storage rules.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return fail("Image upload is not configured: SUPABASE_SERVICE_ROLE_KEY is missing on the server.", 503);
  }

  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return fail("No file provided", 400);

  const extension = EXTENSIONS[file.type];
  if (!extension) return fail("Only JPG, PNG, WebP, AVIF or GIF images are allowed", 415);
  if (file.size > MAX_BYTES) return fail("Image must be 4 MB or smaller", 413);

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const storage = createClient(url, serviceKey, { auth: { persistSession: false } }).storage.from(BUCKET);

  const { data, error } = await storage.upload(fileName, file, { contentType: file.type });
  if (error) {
    console.error("Supabase upload error:", error);
    return fail("Failed to upload image", 502);
  }

  return NextResponse.json(
    { success: true, data: { url: storage.getPublicUrl(data.path).data.publicUrl } },
    { status: 201 }
  );
}
