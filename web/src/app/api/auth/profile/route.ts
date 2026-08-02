import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getCurrentMember,
  hashPassword,
  publicMember,
} from "@/lib/auth";
import { VOICE_PARTS, type VoicePart } from "@/lib/utils";

function parseVoiceFields(body: {
  voicePart?: unknown;
  customVoicePart?: unknown;
}):
  | { ok: true; voicePart: VoicePart; customVoicePart: string | null }
  | { ok: false; error: string } {
  const customRaw = String(body.customVoicePart ?? "").trim();
  if (customRaw) {
    if (customRaw.length < 2) {
      return { ok: false, error: "Please enter a custom voice type." };
    }
    return { ok: true, voicePart: "SOPRANO", customVoicePart: customRaw };
  }

  const voicePart = String(body.voicePart ?? "SOPRANO").toUpperCase() as VoicePart;
  if (!VOICE_PARTS.includes(voicePart)) {
    return { ok: false, error: "Please choose a voice part." };
  }
  return { ok: true, voicePart, customVoicePart: null };
}

export async function PATCH(req: NextRequest) {
  try {
    const current = await getCurrentMember();
    if (!current) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const voice = parseVoiceFields(body);

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
    }
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email." }, { status: 400 });
    }
    if (password && password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }
    if (!voice.ok) {
      return NextResponse.json({ error: voice.error }, { status: 400 });
    }

    if (email !== current.email) {
      const existing = await prisma.member.findUnique({ where: { email } });
      if (existing && existing.id !== current.id) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
    }

    const member = await prisma.member.update({
      where: { id: current.id },
      data: {
        name,
        email,
        voicePart: voice.voicePart,
        customVoicePart: voice.customVoicePart,
        ...(password ? { passwordHash: hashPassword(password) } : {}),
      },
    });

    return NextResponse.json({ member: publicMember(member) });
  } catch {
    return NextResponse.json({ error: "Unable to update account." }, { status: 500 });
  }
}
