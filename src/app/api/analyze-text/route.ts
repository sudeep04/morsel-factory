import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { analyzeFoodText } from "@/lib/gemini";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "Missing 'text'" }, { status: 400 });
  }
  if (text.length > 600) {
    return NextResponse.json({ error: "Description too long (max 600 chars)" }, { status: 400 });
  }

  try {
    const result = await analyzeFoodText(text);
    if (result.items.length === 0) {
      return NextResponse.json(
        { error: "Couldn't identify any food in that description" },
        { status: 422 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("analyze-text failed:", err);
    return NextResponse.json(
      { error: "Analysis failed — try rephrasing" },
      { status: 502 },
    );
  }
}
