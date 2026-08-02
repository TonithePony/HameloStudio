"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { Button, Card } from "@/components/ui";
import {
  VoicePartPicker,
  voiceSelectionToPayload,
  type VoiceSelection,
} from "@/components/voice-part-picker";
import type { VoicePart } from "@/lib/utils";

type Mode = "login" | "register";

interface AuthMember {
  id: string;
  name: string;
  email: string | null;
  voicePart: VoicePart;
  customVoicePart: string | null;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [voiceSelection, setVoiceSelection] = useState<VoiceSelection>({
    mode: "standard",
    voicePart: "SOPRANO",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [member, setMember] = useState<AuthMember | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (data.member) setMember(data.member);
    }
    void load();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register") {
      const voice = voiceSelectionToPayload(voiceSelection);
      if (voiceSelection.mode === "custom" && !voice.customVoicePart) {
        setError("Please enter a custom voice type.");
        return;
      }
    }

    setLoading(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const voice = voiceSelectionToPayload(voiceSelection);
      const body =
        mode === "login"
          ? { email, password }
          : {
              name,
              email,
              password,
              voicePart: voice.voicePart,
              customVoicePart: voice.customVoicePart,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }

      setMember(data.member);
      router.push("/practice");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setMember(null);
    router.refresh();
  };

  if (member) {
    return (
      <div className="mx-auto max-w-md px-4 py-8 animate-fade-in">
        <Card title="You're signed in">
          <p className="text-sm text-gray-300">
            Welcome back, <span className="font-medium text-white">{member.name}</span>.
          </p>
          <p className="mt-1 text-sm text-gray-500">{member.email}</p>
          <div className="mt-6 flex gap-3">
            <Button onClick={() => router.push("/profile")}>My Profile</Button>
            <Button variant="secondary" onClick={logout}>
              Log out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 animate-fade-in">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-white">
          {mode === "login" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-2 text-gray-400">
          {mode === "login"
            ? "Log in to continue your choir practice"
            : "Register to save your progress and rehearsal history"}
        </p>
      </div>

      <Card>
        <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg border border-stage-border bg-stage-dark/50 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === "login"
                ? "bg-choir-600/30 text-choir-300"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <LogIn className="h-4 w-4" />
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === "register"
                ? "bg-choir-600/30 text-choir-300"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Register
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <>
              <label className="block">
                <span className="mb-1.5 block text-sm text-gray-400">Name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
                  placeholder="Your name"
                />
              </label>
              <VoicePartPicker value={voiceSelection} onChange={setVoiceSelection} />
            </>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm text-gray-400">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm text-gray-400">Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-stage-border bg-stage-dark/50 px-3 py-2 text-sm text-white outline-none focus:border-choir-500"
              placeholder={mode === "register" ? "At least 6 characters" : "Your password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </label>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading
              ? mode === "login"
                ? "Signing in…"
                : "Creating account…"
              : mode === "login"
                ? "Log in"
                : "Create account"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
