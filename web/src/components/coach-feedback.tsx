"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Pencil, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui";
import type { GoldFeedbackExample } from "@/lib/coach-gold-examples";

const BUTTON_RATINGS = ["thumbs_up", "thumbs_down", "needs_development"] as const;
type ButtonRating = (typeof BUTTON_RATINGS)[number];

function isButtonRating(value: string | null): value is ButtonRating {
  return value != null && (BUTTON_RATINGS as readonly string[]).includes(value);
}

interface CoachFeedbackPanelProps {
  feedback: string;
  sessionId?: string | null;
  memberId?: string | null;
  choirId?: string | null;
  features?: unknown;
  goldExamples?: GoldFeedbackExample[];
}

export function CoachFeedbackPanel({
  feedback,
  sessionId,
  memberId,
  choirId,
  features,
  goldExamples = [],
}: CoachFeedbackPanelProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editText, setEditText] = useState("");
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState<ButtonRating | null>(null);
  const [committed, setCommitted] = useState<string | null>(null);
  const [ratingId, setRatingId] = useState<string | null>(null);

  const chosen = pending ?? committed;

  useEffect(() => {
    setPending(null);
    setCommitted(null);
    setRatingId(null);
    setStatus(null);
    setShowEdit(false);
    setEditText("");
    setComment("");
  }, [feedback, sessionId]);

  const removeRating = async (id: string) => {
    const res = await fetch(`/api/coach/rating?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("undo failed");
  };

  const createRating = async (rating: string, extras?: { conductorEdit?: string; userComment?: string }) => {
    const res = await fetch("/api/coach/rating", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        memberId,
        choirId,
        rating,
        conductorEdit: extras?.conductorEdit,
        userComment: extras?.userComment,
        featuresJson: features ?? {},
        feedbackText: feedback,
      }),
    });
    if (!res.ok) throw new Error("save failed");
    const data = await res.json();
    return data.id as string | undefined;
  };

  const undo = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (ratingId) await removeRating(ratingId);
      setCommitted(null);
      setPending(null);
      setRatingId(null);
      setComment("");
      setStatus("Rating removed.");
    } catch {
      setStatus("Could not undo the rating. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const commitButtonRating = async (withComment: boolean) => {
    if (!pending) return;
    setBusy(true);
    setStatus(null);
    try {
      if (ratingId) {
        await removeRating(ratingId);
        setRatingId(null);
      }
      const id = await createRating(pending, {
        userComment: withComment ? comment : undefined,
      });
      setRatingId(id ?? null);
      setCommitted(pending);
      setPending(null);
      setComment("");
      setStatus(
        withComment && comment.trim()
          ? "Rating and comment saved. Click the same rating button again to undo."
          : "Rating saved. Click the same rating button again to undo."
      );
    } catch {
      setStatus("Could not save the rating. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const saveConductorEdit = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (ratingId) {
        await removeRating(ratingId);
        setRatingId(null);
      }
      const id = await createRating("conductor_edit", { conductorEdit: editText });
      setRatingId(id ?? null);
      setCommitted("conductor_edit");
      setPending(null);
      setStatus("Conductor edit saved. Click Undo conductor edit to remove it.");
    } catch {
      setStatus("Could not save the rating. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const selectButtonRating = (rating: ButtonRating) => {
    if (pending === rating) {
      setPending(null);
      setComment("");
      if (!committed) setStatus(null);
      return;
    }
    if (committed === rating && pending === null) {
      void undo();
      return;
    }
    setPending(rating);
    setStatus(null);
  };

  return (
    <div className="space-y-5">
      <div className="whitespace-pre-wrap text-gray-300 leading-relaxed">{feedback}</div>

      {goldExamples.length > 0 && (
        <div className="rounded-lg border border-stage-border bg-stage-dark/50 p-4">
          <p className="text-sm font-semibold text-white">Teacher models (few-shot library)</p>
          <p className="mt-1 text-xs text-gray-400">
            These gold examples are stored in code and given to the coach as in-context
            examples. They are not this take’s notes.
          </p>
          <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm text-gray-300">
            {goldExamples.map((example) => (
              <li key={example.id}>
                <span className="font-semibold text-white">{example.situation}.</span>{" "}
                {example.feedback.focus} {example.feedback.why} {example.feedback.exercise}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="border-t border-stage-border pt-4">
        <p className="mb-3 text-sm text-gray-400">
          Rate this coaching (human-in-the-loop). After you choose a rating, add an optional
          comment or skip. Click the same rating again to undo.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={chosen === "thumbs_up" ? "primary" : "secondary"}
            disabled={busy}
            aria-pressed={chosen === "thumbs_up"}
            aria-label={chosen === "thumbs_up" ? "Helpful, click to undo" : "Helpful"}
            onClick={() => selectButtonRating("thumbs_up")}
          >
            <ThumbsUp className="h-4 w-4" />
            Helpful
          </Button>
          <Button
            type="button"
            size="sm"
            variant={chosen === "thumbs_down" ? "primary" : "secondary"}
            disabled={busy}
            aria-pressed={chosen === "thumbs_down"}
            aria-label={chosen === "thumbs_down" ? "Not helpful, click to undo" : "Not helpful"}
            onClick={() => selectButtonRating("thumbs_down")}
          >
            <ThumbsDown className="h-4 w-4" />
            Not helpful
          </Button>
          <Button
            type="button"
            size="sm"
            variant={chosen === "needs_development" ? "primary" : "secondary"}
            disabled={busy}
            aria-pressed={chosen === "needs_development"}
            aria-label={
              chosen === "needs_development"
                ? "Features need more development, click to undo"
                : "Features need more development"
            }
            onClick={() => selectButtonRating("needs_development")}
          >
            <AlertTriangle className="h-4 w-4" />
            Features need more development
          </Button>
          <Button
            type="button"
            size="sm"
            variant={chosen === "conductor_edit" ? "primary" : "ghost"}
            disabled={busy}
            aria-pressed={chosen === "conductor_edit"}
            onClick={() => setShowEdit((open) => !open)}
          >
            <Pencil className="h-4 w-4" />
            Conductor edit
          </Button>
        </div>

        {pending && isButtonRating(pending) && (
          <div className="mt-3 space-y-2">
            <label htmlFor="rating-comment" className="text-sm text-gray-400">
              Optional comment (what worked, what missed, what to change)
            </label>
            <textarea
              id="rating-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Add text feedback, or skip."
              className="w-full rounded-lg border border-stage-border bg-stage-dark px-3 py-2 text-sm text-white placeholder:text-gray-500"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void commitButtonRating(true)}
              >
                Submit
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void commitButtonRating(false)}
              >
                Skip
              </Button>
            </div>
          </div>
        )}

        {showEdit && (
          <div className="mt-3 space-y-2">
            <label htmlFor="conductor-edit" className="text-sm text-gray-400">
              Rewrite the feedback as a teacher would
            </label>
            <textarea
              id="conductor-edit"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-stage-border bg-stage-dark px-3 py-2 text-sm text-white"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy || !editText.trim()}
                onClick={() => void saveConductorEdit()}
              >
                {committed === "conductor_edit" ? "Update conductor edit" : "Save conductor edit"}
              </Button>
              {committed === "conductor_edit" && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void undo()}
                >
                  Undo conductor edit
                </Button>
              )}
            </div>
          </div>
        )}

        {status && <p className="mt-3 text-sm text-gray-400">{status}</p>}
      </div>
    </div>
  );
}
