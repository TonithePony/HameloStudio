import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const analysisUrl = process.env.ANALYSIS_API_URL;
  if (!analysisUrl) {
    return NextResponse.json(
      { error: "Analysis backend not configured" },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const res = await fetch(`${analysisUrl}/analyze`, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Analysis failed" }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Analysis proxy error:", error);
    return NextResponse.json({ error: "Analysis service unavailable" }, { status: 503 });
  }
}
