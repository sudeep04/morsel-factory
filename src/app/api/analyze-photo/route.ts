import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { analyzeFoodImage } from "@/lib/gemini";

// Keep well under Vercel's 4.5MB request body limit. The client compresses
// photos to ~1280px JPEG before upload, so typical payloads are 150-400KB.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const image = typeof body?.image === "string" ? body.image : "";
  const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "image/jpeg";
  const hint = typeof body?.hint === "string" ? body.hint.slice(0, 200) : undefined;

  if (!image) {
    return NextResponse.json({ error: "Missing 'image' (base64)" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(mimeType)) {
    return NextResponse.json({ error: "Unsupported image type" }, { status: 400 });
  }
  const approxBytes = (image.length * 3) / 4;
  if (approxBytes > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Image too large (max 4MB)" }, { status: 413 });
  }

  try {
    const result = await analyzeFoodImage(image, mimeType, hint);
    if (result.items.length === 0) {
      return NextResponse.json(
        { error: "Couldn't identify any food in the photo" },
        { status: 422 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("analyze-photo failed:", err);
    return NextResponse.json(
      { error: "Analysis failed — try a clearer photo" },
      { status: 502 },
    );
  }
}
