import { REJECTION_REASON_MAX_LENGTH } from "@library-flow/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { publisherApplicationService } from "../services/publisher-application-service";

interface RevokePublisherDialogProps {
  publisherId: string;
  publisherName: string;
  bookTitle: string;
  onCancel: () => void;
  onRevoked: (publisherId: string) => void;
}

export function RevokePublisherDialog({ publisherId, publisherName, bookTitle, onCancel, onRevoked }: RevokePublisherDialogProps) {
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
      setError(`Revocation reason must contain 1–${REJECTION_REASON_MAX_LENGTH} characters.`);
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const result = await publisherApplicationService.revokePublisher(publisherId, normalized);
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      if (result.data.uid !== publisherId || result.data.role !== "reader") {
        setError("The server returned an unexpected result. Verify the publisher's status before trying again.");
        return;
      }
      onRevoked(publisherId);
    } catch {
      setError("Could not confirm publisher revocation. Verify the publisher's status before trying again.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="revoke-publisher-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!inFlight.current) onCancel();
      }}
      className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-black/50"
    >
      <form onSubmit={(event) => void submit(event)}>
        <h3 id="revoke-publisher-title" className="text-lg font-semibold">Revoke publisher access?</h3>
        <p className="mt-2 text-sm text-slate-600">This changes the entire publisher account to a reader; it does not delete its books.</p>
        <p className="mt-3 break-all text-sm">Publisher: {publisherName}<br />Account ID: {publisherId}<br />Book: {bookTitle}</p>
        <label htmlFor="publisher-revocation-reason" className="mt-4 block text-sm font-medium">Revocation reason</label>
        <textarea
          id="publisher-revocation-reason"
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
            {submitting ? "Revoking..." : "Confirm revocation"}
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
