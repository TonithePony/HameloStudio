"use client";

import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";
import { Card, Stat } from "@/components/ui";
import { VOICE_LABELS, formatPercent, type VoicePart } from "@/lib/utils";
import { VOICE_COLORS } from "@/lib/utils";

interface Analytics {
  choirName: string;
  memberCount: number;
  totalSessions: number;
  sectionStats: {
    part: string;
    avgPitch: number;
    avgRhythm: number;
    sessionCount: number;
  }[];
  progressOverTime: {
    date: string;
    pitch: number;
    rhythm: number;
    title: string;
  }[];
  commonErrors: { description: string; count: number }[];
  difficultPassages: { measure: string; issue: string; section: string }[];
}

export default function DashboardPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((data) => {
        setAnalytics(data.analytics);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-gray-400">
        Loading ensemble analytics…
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-bold text-white">Conductor Dashboard</h1>
        <p className="mt-4 text-gray-400">
          No choir data yet. Run <code className="text-choir-400">npm run db:seed</code> to
          load demo data, or start practicing to generate analytics.
        </p>
      </div>
    );
  }

  const sectionChartData = analytics.sectionStats.map((s) => ({
    name: VOICE_LABELS[s.part as VoicePart] ?? s.part,
    pitch: Math.round(s.avgPitch * 100),
    rhythm: Math.round(s.avgRhythm * 100),
    fill: VOICE_COLORS[s.part as VoicePart] ?? "#8b5cf6",
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Conductor Dashboard</h1>
        <p className="mt-2 text-gray-400">{analytics.choirName}</p>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-4">
        <Stat label="Members" value={analytics.memberCount} />
        <Stat label="Rehearsal Sessions" value={analytics.totalSessions} />
        <Stat
          label="Ensemble Pitch"
          value={formatPercent(
            analytics.sectionStats.reduce((s, x) => s + x.avgPitch, 0) /
              Math.max(analytics.sectionStats.length, 1)
          )}
          trend="up"
          subtext="Average across sections"
        />
        <Stat
          label="Ensemble Rhythm"
          value={formatPercent(
            analytics.sectionStats.reduce((s, x) => s + x.avgRhythm, 0) /
              Math.max(analytics.sectionStats.length, 1)
          )}
          trend="up"
          subtext="Average across sections"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Pitch Stability by Section">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={sectionChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d2440" />
              <XAxis dataKey="name" stroke="#ffffff" fontSize={15} />
              <YAxis stroke="#ffffff" fontSize={15} domain={[0, 100]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1a1229",
                  border: "1px solid #2d2440",
                  borderRadius: "8px",
                }}
              />
              <Bar dataKey="pitch" name="Pitch %" fill="#a78bfa" radius={[4, 4, 0, 0]} />
              <Bar dataKey="rhythm" name="Rhythm %" fill="#60a5fa" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Rehearsal Progress Over Time">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={analytics.progressOverTime}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d2440" />
              <XAxis dataKey="date" stroke="#ffffff" fontSize={15} />
              <YAxis stroke="#ffffff" fontSize={15} domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1a1229",
                  border: "1px solid #2d2440",
                  borderRadius: "8px",
                }}
                formatter={(value: number) => [`${Math.round(value * 100)}%`]}
              />
              <Legend />
              <Line type="monotone" dataKey="pitch" name="Pitch" stroke="#a78bfa" strokeWidth={2} dot={{ r: 4 }} />
              <Line type="monotone" dataKey="rhythm" name="Rhythm" stroke="#60a5fa" strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Difficult Passages">
          <div className="space-y-3">
            {analytics.difficultPassages.map((p, i) => (
              <div
                key={i}
                className="flex items-start gap-4 rounded-lg border border-stage-border bg-stage-dark/50 p-4"
              >
                <span className="rounded bg-choir-600/20 px-2 py-1 font-mono text-sm text-choir-400">
                  m.{p.measure}
                </span>
                <div>
                  <p className="text-sm text-white">{p.issue}</p>
                  <p className="mt-1 text-xs text-gray-500">{p.section} section</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Common Patterns Across Singers">
          {analytics.commonErrors.length > 0 ? (
            <div className="space-y-3">
              {analytics.commonErrors.map((e, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-stage-dark/50 p-3"
                >
                  <p className="text-sm text-gray-300">{e.description}…</p>
                  <span className="ml-4 shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-400">
                    {e.count}×
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              Pattern data will appear as singers complete more rehearsal sessions.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
