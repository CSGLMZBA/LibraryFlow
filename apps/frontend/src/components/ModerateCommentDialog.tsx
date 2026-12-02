import { REJECTION_REASON_MAX_LENGTH, type BookComment } from "@library-flow/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { commentService } from "../services/comment-service";
import type { AuthUser } from "../types/auth";

interface ModerateCommentDialogProps {
  comment: BookComment;
  moderator: AuthUser;
  onCancel: () => void;
  onRemoved: (commentId: string) => void;
}

export function ModerateCommentDialog({ comment, moderator, onCancel, onRemoved }: ModerateCommentDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const normalized = reason.trim();
    if (!normalized || normalized.length > REJECTION_REASON_MAX_LENGTH) {
      setError(`Removal reason must contain 1–${REJECTION_REASON_MAX_LENGTH} characters.`);
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const result = await commentService.moderateComment(moderator, comment.id, normalized);
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      onRemoved(comment.id);
    } catch {
      setError("Could not remove the comment. Try again.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="remove-comment-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!inFlight.current) onCancel();
      }}
      className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-black/50"
    >
      <form onSubmit={(event) => void submit(event)}>
        <h3 id="remove-comment-title" className="text-lg font-semibold">Delete this comment?</h3>
        <p className="mt-2 text-sm text-slate-600">The comment will be removed from view.</p>
        <p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-800">{comment.content}</p>
        <label htmlFor="comment-removal-reason" className="mt-4 block text-sm font-medium">
          Removal reason
        </label>
        <textarea
          id="comment-removal-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          required
          maxLength={REJECTION_REASON_MAX_LENGTH}
          disabled={submitting}
          autoFocus
          className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm"
        />
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" disabled={submitting}
            className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50">
            {submitting ? "Deleting..." : "Confirm deletion"}
          </button>
          <button type="button" disabled={submitting} onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
