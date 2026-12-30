import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const choir = await prisma.choir.findFirst({
      include: {
        members: true,
        pieces: true,
      },
    });
    return NextResponse.json({ choir });
  } catch (error) {
    console.error("Choir API error:", error);
    return NextResponse.json({ choir: null });
  }
}
