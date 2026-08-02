import Link from "next/link";
import {
  Mic2,
  Music,
  Users,
  BarChart3,
  BookOpen,
  Sparkles,
  Heart,
} from "lucide-react";
import { Button } from "@/components/ui";

const features = [
  {
    icon: Mic2,
    title: "Intelligent Pitch Analysis",
    description:
      "Real-time pitch detection that identifies patterns — flat ascents, sharp drifts — not just right or wrong.",
    href: "/practice",
  },
  {
    icon: Music,
    title: "Rhythm & Timing Coach",
    description:
      "Detects early entrances, delayed attacks, and tempo instability with focused exercise suggestions.",
    href: "/practice",
  },
  {
    icon: Sparkles,
    title: "AI Vocal Coach",
    description:
      "Personalized conductor-style feedback that guides growth — educational guidance, not judgment.",
    href: "/practice",
  },
  {
    icon: Heart,
    title: "Harmony Simulation",
    description:
      "Practice your part while AI generates the remaining choir voices. Remove support as confidence grows.",
    href: "/harmony",
  },
  {
    icon: Users,
    title: "Virtual Choir",
    description:
      "Synchronize recordings from multiple singers into ensemble performances — rehearse together, remotely.",
    href: "/virtual-choir",
  },
  {
    icon: BarChart3,
    title: "Conductor Dashboard",
    description:
      "Ensemble analytics: pitch stability by section, difficult passages, and rehearsal progress over time.",
    href: "/dashboard",
  },
  {
    icon: BookOpen,
    title: "Growth Journal",
    description:
      "Progress-focused reflection summaries that celebrate improvement rather than emphasizing mistakes.",
    href: "/journal",
  },
];

export default function HomePage() {
  return (
    <div className="animate-fade-in">
      {/* Hero */}
      <section className="relative overflow-hidden px-4 py-24 md:py-32">
        <div className="absolute inset-0 bg-gradient-to-b from-choir-950/50 to-transparent" />
        <div className="absolute left-1/2 top-0 h-96 w-96 -translate-x-1/2 rounded-full bg-choir-600/20 blur-3xl" />

        <div className="relative mx-auto max-w-4xl text-center">
          <p className="mb-4 text-sm font-medium uppercase tracking-widest text-choir-400">
            AI-Powered Choir Rehearsal
          </p>
          <h1 className="font-display leading-tight">
            <span className="block text-6xl font-extrabold text-center text-white md:text-7xl">
              ChoirMind
            </span>
            <span className="text-gradient mt-3 block text-3xl font-bold md:text-4xl">
              Helping Every Singer Find Their Voice
            </span>
          </h1>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href="/practice">
              <Button size="lg">Start Practicing</Button>
            </Link>
            <Link href="/dashboard">
              <Button size="lg" variant="secondary">
                Conductor Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Our Philosophy */}
      <section className="border-y border-stage-border bg-stage-card/30 px-4 py-16">
        <div className="mx-auto max-w-4xl text-center"> 
          <h2 className="mb-4 text-center text-3xl font-display font-bold text-white">
            Our Philosophy
          </h2>
          <blockquote className="font-display text-2xl italic text-gray-300 md:text-3xl">
            "This is an AI solving problems created by generative AI music. ChoirMind
            protects authentic human voices in the AI era."
          </blockquote>
        </div>
      </section>

      {/* Features */}
      <section className="px-4 py-20">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-4 text-center text-3xl font-display font-bold text-white">
            Core Features
          </h2>
          <p className="mb-12 text-center text-2xl font-display text-gray-400">
            Seven pillars of intelligent rehearsal support
          </p>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, description, href }) => (
              <Link
                key={title}
                href={href}
                className="group rounded-xl border border-stage-border bg-stage-card p-6 transition-all hover:border-choir-600/50 hover:shadow-lg hover:shadow-choir-900/20"
              >
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-choir-600/20 text-choir-400 transition-colors group-hover:bg-choir-600/30">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mb-2 text-lg font-semibold text-white">{title}</h3>
                <p className="text-sm text-gray-400">{description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-20">
        <div className="mx-auto max-w-2xl rounded-2xl border border-choir-600/30 bg-gradient-to-br from-choir-950/80 to-stage-card p-10 text-center">
          <h2 className="text-2xl font-bold text-white">
            Ready to find your voice?
          </h2>
          <p className="mt-3 text-gray-400">
            Join singers who practice with confidence, guided by AI that celebrates
            progress over perfection.
          </p>
          <Link href="/practice" className="mt-6 inline-block">
            <Button size="lg">Begin Your Rehearsal</Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
