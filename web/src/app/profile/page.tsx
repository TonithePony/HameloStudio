"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { User } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { displayVoicePart, type VoicePart } from "@/lib/utils";

interface AuthMember {
  id: string;
  name: string;
  email: string | null;
  voicePart: VoicePart;
  customVoicePart: string | null;
}

export default function ProfilePage() {
  const router = useRouter();
  const [member, setMember] = useState<AuthMember | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (!data.member) {
        router.replace("/login");
        return;
      }
      setMember(data.member);
      setLoading(false);
    }
    void load();
  }, [router]);

  if (loading || !member) {
    return (
      <div className="flex h-96 items-center justify-center text-gray-400">
        Loading profile…
      </div>
    );
  }

  const initials = member.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="mx-auto max-w-lg px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">My Profile</h1>
        <p className="mt-2 text-gray-400">Your Hamelo Studio account details</p>
      </div>

      <Card>
        <div className="flex flex-col items-center text-center">
          <div
            aria-label="Profile picture placeholder"
            className="mb-4 flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-stage-border bg-stage-dark/70 text-choir-300"
          >
            {initials ? (
              <span className="text-3xl font-semibold">{initials}</span>
            ) : (
              <User className="h-12 w-12" />
            )}
          </div>

          <dl className="mt-2 w-full space-y-4 text-left">
            <div className="rounded-lg bg-stage-dark/50 px-4 py-3">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Name</dt>
              <dd className="mt-1 text-base font-medium text-white">{member.name}</dd>
            </div>
            <div className="rounded-lg bg-stage-dark/50 px-4 py-3">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Voice part</dt>
              <dd className="mt-1 text-base font-medium text-white">
                {displayVoicePart(member.voicePart, member.customVoicePart)}
              </dd>
            </div>
            <div className="rounded-lg bg-stage-dark/50 px-4 py-3">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Email</dt>
              <dd className="mt-1 text-base font-medium text-white">
                {member.email || "—"}
              </dd>
            </div>
          </dl>

          <Button
            className="mt-6 w-full"
            onClick={() => router.push("/profile/edit")}
          >
            Edit my account
          </Button>
        </div>
      </Card>
    </div>
  );
}
