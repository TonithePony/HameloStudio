"use client";

import { useEffect, useState } from "react";
import { BookOpen, TrendingUp, Sparkles } from "lucide-react";
import { Card } from "@/components/ui";
import { formatPercent, formatRelativePercent } from "@/lib/utils";

interface JournalEntry {
  id: string;
  summary: string;
  highlights: string;
  pitchDelta: number | null;
  rhythmDelta: number | null;
  createdAt: string;
  session?: {
    pitchScore: number | null;
    rhythmScore: number | null;
    title: string;
  } | null;
}

export default function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const choirRes = await fetch("/api/choir");
      const choirData = await choirRes.json();
      const memberId = choirData.choir?.members?.find(
        (m: { email: string }) => m.email === "demo@hamelostudio.local"
      )?.id;

      if (memberId) {
        const res = await fetch(`/api/journal?memberId=${memberId}`);
        const data = await res.json();
        setEntries(data.entries ?? []);
      }
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-gray-400">
        Loading your growth journal…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Growth Journal</h1>
        <p className="mt-2 text-gray-400">
          Progress-focused reflections that celebrate improvement
        </p>
      </div>

      {entries.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center py-12 text-center">
            <BookOpen className="mb-4 h-12 w-12 text-gray-600" />
            <p className="text-gray-400">
              Your journal will fill with reflections after each rehearsal.
            </p>
            <p className="mt-2 text-sm text-gray-500">
              Complete a practice session to generate your first entry, or run{" "}
              <code className="text-choir-400">npm run db:seed</code> for demo data.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {entries.map((entry, index) => {
            let highlights: string[] = [];
            try {
              highlights = JSON.parse(entry.highlights);
            } catch {
              highlights = [entry.highlights];
            }

            return (
              <Card key={entry.id} className={index === 0 ? "ring-1 ring-choir-500/30" : ""}>
                <div className="mb-4 flex items-center justify-between">
                  <time className="text-sm text-gray-400">
                    {new Date(entry.createdAt).toLocaleDateString("en-US", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </time>
                  {index === 0 && (
                    <span className="rounded-full bg-choir-600/20 px-3 py-1 text-xs text-choir-400">
                      Latest
                    </span>
                  )}
                </div>

                <div className="mb-4 flex items-start gap-3">
                  <Sparkles className="mt-1 h-5 w-5 shrink-0 text-choir-400" />
                  <p className="text-lg text-gray-200 leading-relaxed">{entry.summary}</p>
                </div>

                <ul className="space-y-2">
                  {highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                      <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      {h}
                    </li>
                  ))}
                </ul>

                {(entry.pitchDelta != null || entry.rhythmDelta != null) && (
                  <div className="mt-4 flex gap-4 border-t border-stage-border pt-4">
                    {entry.pitchDelta != null && (
                      <div className="text-sm">
                        <span className="text-gray-500">Pitch </span>
                        <span
                          className={
                            entry.pitchDelta >= 0 ? "text-emerald-400" : "text-amber-400"
                          }
                        >
                          {entry.pitchDelta >= 0 ? "+" : ""}
                          {formatRelativePercent(entry.pitchDelta)}
                        </span>
                      </div>
                    )}
                    {entry.rhythmDelta != null && (
                      <div className="text-sm">
                        <span className="text-gray-500">Rhythm </span>
                        <span
                          className={
                            entry.rhythmDelta >= 0 ? "text-emerald-400" : "text-amber-400"
                          }
                        >
                          {entry.rhythmDelta >= 0 ? "+" : ""}
                          {Math.round(entry.rhythmDelta * 100)}%
                        </span>
                      </div>
                    )}
                    {entry.session && (
                      <>
                        <div className="text-sm text-gray-500">
                          Session: {formatPercent(entry.session.pitchScore ?? 0)} pitch,{" "}
                          {formatPercent(entry.session.rhythmScore ?? 0)} rhythm
                        </div>
                      </>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
