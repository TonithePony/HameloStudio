"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/ui";

export default function DeleteAccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    async function load() {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (!data.member) {
        router.replace("/login");
        return;
      }
      setName(data.member.name ?? "");
      setLoading(false);
    }
    void load();
  }, [router]);

  const confirmDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch("/api/auth/account", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to delete account.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-gray-400">
        Loading…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Delete my account</h1>
        <p className="mt-2 text-gray-400">
          This permanently removes your Hamelo Studio account and related practice data.
        </p>
      </div>

      <Card>
        <p className="text-sm text-gray-100">
          Are you sure you want to delete{" "}
          <span className="font-semibold text-white">{name || "your account"}</span>?
          This cannot be undone.
        </p>

        {error && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <Button
            variant="danger"
            disabled={deleting}
            onClick={confirmDelete}
            className="w-full"
          >
            {deleting ? "Deleting…" : "Confirm, delete my account"}
          </Button>
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => router.push("/profile/edit")}
            className="w-full"
          >
            Never mind
          </Button>
        </div>
      </Card>
    </div>
  );
}
