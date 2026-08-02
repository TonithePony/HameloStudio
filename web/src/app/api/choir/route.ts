import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const choir = await prisma.choir.findFirst({
    include: {
      members: true,
      pieces: true,
    },
  });

  return NextResponse.json({ choir });
}
