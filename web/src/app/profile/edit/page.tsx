"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/ui";
import {
  VoicePartPicker,
  voiceSelectionToPayload,
  type VoiceSelection,
} from "@/components/voice-part-picker";
import type { VoicePart } from "@/lib/utils";

export default function EditProfilePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [voiceSelection, setVoiceSelection] = useState<VoiceSelection>({
    mode: "standard",
    voicePart: "SOPRANO",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (!data.member) {
        router.replace("/login");
        return;
      }

      setName(data.member.name ?? "");
      setEmail(data.member.email ?? "");
      if (data.member.customVoicePart) {
        setVoiceSelection({
          mode: "custom",
          customVoicePart: data.member.customVoicePart,
        });
      } else {
        setVoiceSelection({
          mode: "standard",
          voicePart: data.member.voicePart as VoicePart,
        });
      }
      setLoading(false);
    }
    void load();
  }, [router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const voice = voiceSelectionToPayload(voiceSelection);
    if (voiceSelection.mode === "custom" && !voice.customVoicePart) {
      setError("Please enter a custom voice type.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password: password || undefined,
          voicePart: voice.voicePart,
          customVoicePart: voice.customVoicePart,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to update account.");
        return;
      }

      setPassword("");
      setSuccess("Account updated.");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-gray-400">
        Loading account…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Edit my account</h1>
        <p className="mt-2 text-gray-400">
          Update the same details you provided when registering
        </p>
      </div>

      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm text-gray-400">Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
            />
          </label>

          <VoicePartPicker value={voiceSelection} onChange={setVoiceSelection} />

          <label className="block">
            <span className="mb-1.5 block text-sm text-gray-400">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
              autoComplete="email"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm text-gray-400">
              Password <span className="text-gray-500">(leave blank to keep current)</span>
            </span>
            <input
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
              placeholder="New password"
              autoComplete="new-password"
            />
          </label>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}
          {success && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              {success}
            </p>
          )}

          <div className="flex gap-3">
            <Button type="submit" disabled={saving} className="flex-1">
              {saving ? "Saving…" : "Save changes"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push("/profile")}
            >
              Back
            </Button>
          </div>
        </form>
      </Card>

      <Card className="mt-6">
        <p className="mb-4 text-sm text-gray-100">
          Permanently remove your account and practice history from Hamelo Studio.
        </p>
        <Button
          type="button"
          variant="danger"
          className="w-full"
          onClick={() => router.push("/profile/delete")}
        >
          Delete my account
        </Button>
      </Card>
    </div>
  );
}
