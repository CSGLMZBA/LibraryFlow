import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { RatingResponse, RatingStars, RatingSummary } from "@library-flow/shared";
import { isValidRatingStars } from "../schemas/rating-schema";
import {
  ratingService,
  type BookRatingsSnapshot,
  type PendingRatingMutation,
  type RatingServicePort,
} from "../services/rating-service";
import type { AuthUser } from "../types/auth";

interface BookRatingsSectionProps {
  bookId: string;
  bookTitle: string;
  user: AuthUser | null;
  service?: RatingServicePort;
}

const STAR_VALUES: readonly RatingStars[] = [1, 2, 3, 4, 5];

function emptySummary(bookId: string): RatingSummary {
  return {
    bookId,
    count: 0,
    average: 0,
    updatedAt: new Date(0).toISOString(),
  };
}

function formatAverage(summary: RatingSummary): string {
  return summary.count > 0 ? summary.average.toFixed(2) : "0.00";
}

function formatDate(value: string): string {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleString() : "Unknown date";
}

function renderStarsText(stars: number): string {
  const clamped = Math.max(0, Math.min(5, Math.round(stars)));
  return "★".repeat(clamped) + "☆".repeat(5 - clamped);
}

export function BookRatingsSection({
  bookId,
  bookTitle,
  user,
  service = ratingService,
}: BookRatingsSectionProps) {
  const [snapshot, setSnapshot] = useState<BookRatingsSnapshot>({
    summary: emptySummary(bookId),
    ratings: [],
    fromCache: false,
    pendingMutation: null,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [conflictRefreshNeeded, setConflictRefreshNeeded] = useState(false);
  const [selectedStars, setSelectedStars] = useState<RatingStars | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  const generationRef = useRef(0);
  const starButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const myRating: RatingResponse | null = useMemo(() => {
    if (!user) {
      return null;
    }
    return snapshot.ratings.find((entry) => entry.readerUid === user.id) ?? null;
  }, [snapshot.ratings, user]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const loadRatings = useCallback(async () => {
    const started = ++generationRef.current;
    setLoading(true);
    setLoadError(null);

    const result = await service.getBookRatings(bookId, user?.id);
    if (started !== generationRef.current) {
      return;
    }

    if (result.success) {
      setSnapshot(result.data);
      const existing = user
        ? result.data.ratings.find((entry) => entry.readerUid === user.id)
        : undefined;
      setSelectedStars(existing ? existing.stars : null);
      setConflictRefreshNeeded(false);
    } else {
      setLoadError(result.error.message);
    }

    setLoading(false);
  }, [bookId, service, user]);

  useEffect(() => {
    setSnapshot({
      summary: emptySummary(bookId),
      ratings: [],
      fromCache: false,
      pendingMutation: null,
    });
    setActionError(null);
    setActionNotice(null);
    setConflictRefreshNeeded(false);
    setSelectedStars(null);
    void loadRatings();
    return () => {
      generationRef.current += 1;
    };
  }, [bookId, loadRatings]);

  async function handleSubmitRating() {
    if (!user || user.role !== "reader" || submitting) {
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setConflictRefreshNeeded(false);

    if (!isValidRatingStars(selectedStars)) {
      setActionError("Select an integer rating between 1 and 5 stars.");
      return;
    }

    setSubmitting(true);
    const result = await service.submitRating(
      bookId,
      { id: user.id, displayName: user.displayName },
      {
        stars: selectedStars,
        ...(myRating ? { revision: myRating.revision } : {}),
      },
    );

    if (!result.success) {
      setActionError(result.error.message);
      if (
        result.error.code === "REVISION_CONFLICT" ||
        result.error.code === "DUPLICATE_RESOURCE"
      ) {
        setConflictRefreshNeeded(true);
      }
      if (result.error.queuedOffline) {
        const refreshed = await service.getBookRatings(bookId, user.id);
        if (refreshed.success) {
          setSnapshot(refreshed.data);
        }
      }
      setSubmitting(false);
      return;
    }

    setActionNotice(result.message ?? "Your rating was saved.");
    await loadRatings();
    setSubmitting(false);
  }

  async function handleDeleteRating() {
    if (!user || user.role !== "reader" || !myRating || submitting) {
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setConflictRefreshNeeded(false);
    setSubmitting(true);

    const result = await service.deleteRating(bookId, user.id, {
      revision: myRating.revision,
    });

    if (!result.success) {
      setActionError(result.error.message);
      if (result.error.code === "REVISION_CONFLICT") {
        setConflictRefreshNeeded(true);
      }
      if (result.error.queuedOffline) {
        const refreshed = await service.getBookRatings(bookId, user.id);
        if (refreshed.success) {
          setSnapshot(refreshed.data);
        }
      }
      setSubmitting(false);
      return;
    }

    setSelectedStars(null);
    setActionNotice(result.message ?? "Your rating was deleted.");
    await loadRatings();
    setSubmitting(false);
  }

  async function handleRetryPendingSync() {
    if (!user || user.role !== "reader" || submitting) {
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setSubmitting(true);

    const synced = await service.syncPendingMutation(bookId, user.id);
    if (synced && synced.success) {
      setSnapshot(synced.data);
      const existing = synced.data.ratings.find(
        (entry) => entry.readerUid === user.id,
      );
      setSelectedStars(existing ? existing.stars : null);
      setActionNotice("Pending offline rating change was synced with the server.");
    } else if (synced && !synced.success) {
      setActionError(synced.error.message);
      if (
        synced.error.code === "REVISION_CONFLICT" ||
        synced.error.code === "DUPLICATE_RESOURCE"
      ) {
        setConflictRefreshNeeded(true);
      }
    }

    setSubmitting(false);
  }

  function handleStarKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      nextIndex = (index + 1) % STAR_VALUES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      nextIndex = (index - 1 + STAR_VALUES.length) % STAR_VALUES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = STAR_VALUES.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextStar = STAR_VALUES[nextIndex];
      setSelectedStars(nextStar);
      setActionError(null);
      starButtonRefs.current[nextIndex]?.focus();
    }
  }

  const pendingMutation: PendingRatingMutation | null =
    snapshot.pendingMutation ?? null;

  return (
    <section
      aria-labelledby="book-ratings-title"
      className="mt-5 border-t border-indigo-200 pt-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h4
            id="book-ratings-title"
            className="text-base font-semibold text-slate-900"
          >
            Ratings &amp; Reviews
          </h4>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span
              className="font-semibold text-amber-600"
              aria-hidden="true"
            >
              {renderStarsText(snapshot.summary.average)}
            </span>
            <span className="font-semibold text-slate-900">
              {snapshot.summary.count > 0
                ? `${formatAverage(snapshot.summary)} / 5.00`
                : "No ratings yet"}
            </span>
            <span className="text-slate-600">
              ({snapshot.summary.count}{" "}
              {snapshot.summary.count === 1 ? "rating" : "ratings"})
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadRatings()}
          disabled={loading || submitting}
          className="self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 sm:self-auto"
        >
          Refresh ratings
        </button>
      </div>

      {(!isOnline || snapshot.fromCache) && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
        >
          {snapshot.fromCache ? (
            <p>
              Offline cache: showing saved ratings from{" "}
              {snapshot.cachedAt ? formatDate(snapshot.cachedAt) : "this device"}.
            </p>
          ) : (
            <p>
              You are currently offline. New rating changes will be queued locally as unsent mutations.
            </p>
          )}
        </div>
      )}

      {pendingMutation && (
        <div
          role="status"
          className="mt-3 flex flex-col gap-2 rounded-lg border border-indigo-300 bg-white p-3 text-xs text-slate-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="min-w-0">
            Unsent local change queued (
            {pendingMutation.action === "delete"
              ? "delete rating"
              : `${pendingMutation.payload.stars} stars`}
            ) — not yet saved on the server.
          </p>
          <button
            type="button"
            onClick={() => void handleRetryPendingSync()}
            disabled={submitting}
            className="self-start rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 sm:self-auto"
          >
            Retry sync
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="mt-3 text-sm text-slate-700">
          Loading ratings...
        </p>
      ) : loadError ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="min-w-0">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadRatings()}
            className="self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:self-auto"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-lg border border-indigo-200 bg-white p-4">
            {!user ? (
              <p className="text-sm text-slate-600">
                Sign in as a reader to submit, update, or delete your rating for{" "}
                <span className="font-medium text-slate-900">{bookTitle}</span>.
              </p>
            ) : user.role !== "reader" ? (
              <p className="text-sm text-slate-600">
                Signed in as <span className="capitalize">{user.role}</span>. Only reader accounts can submit or modify book ratings.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-slate-900">
                    {myRating
                      ? `Your current rating: ${myRating.stars} / 5 (Revision ${myRating.revision})`
                      : "Rate this book (1 to 5 stars)"}
                  </p>
                  {selectedStars !== null && (
                    <span className="text-xs text-slate-600">
                      Selected: {selectedStars} {selectedStars === 1 ? "star" : "stars"}
                    </span>
                  )}
                </div>

                <div
                  role="radiogroup"
                  aria-label={`Rate ${bookTitle} from 1 to 5 stars`}
                  className="flex flex-wrap items-center gap-2"
                >
                  {STAR_VALUES.map((value, index) => {
                    const isSelected = selectedStars === value;
                    const isFilled =
                      selectedStars !== null && value <= selectedStars;
                    return (
                      <button
                        key={value}
                        ref={(element) => {
                          starButtonRefs.current[index] = element;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                        disabled={submitting}
                        onClick={() => {
                          setSelectedStars(value);
                          setActionError(null);
                        }}
                        onKeyDown={(event) => handleStarKeyDown(event, index)}
                        className={`min-h-[40px] min-w-[44px] rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 ${
                          isSelected
                            ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                            : isFilled
                              ? "border-amber-300 bg-amber-50 text-amber-700"
                              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span aria-hidden="true">{isFilled ? "★" : "☆"}</span>{" "}
                        {value}
                      </button>
                    );
                  })}
                </div>

                {actionError && (
                  <div
                    role="alert"
                    className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="min-w-0">{actionError}</p>
                    {conflictRefreshNeeded && (
                      <button
                        type="button"
                        onClick={() => void loadRatings()}
                        className="self-start rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:self-auto"
                      >
                        Reload latest
                      </button>
                    )}
                  </div>
                )}

                {actionNotice && (
                  <p
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-sm text-emerald-800"
                  >
                    {actionNotice}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSubmitRating()}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50"
                  >
                    {submitting
                      ? "Saving..."
                      : myRating
                        ? "Update rating"
                        : "Submit rating"}
                  </button>

                  {myRating && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDeleteRating()}
                      className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-50"
                    >
                      Delete rating
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <h5 className="text-sm font-semibold text-slate-900">
              Individual ratings
            </h5>
            {snapshot.ratings.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
                No ratings yet. Be the first reader to rate this book.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {snapshot.ratings.map((rating) => {
                  const isOwnRating = Boolean(user && rating.readerUid === user.id);
                  const displayName = rating.readerDisplayName?.trim();
                  return (
                    <li
                      key={rating.id}
                      className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">
                          <span
                            className="mr-1.5 text-amber-500"
                            aria-hidden="true"
                          >
                            {renderStarsText(rating.stars)}
                          </span>
                          <span>
                            {rating.stars} / 5{" "}
                            {rating.stars === 1 ? "star" : "stars"}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {displayName ? displayName : "Reader"}
                          {isOwnRating ? " (You)" : ""}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500">
                        Updated {formatDate(rating.updatedAt)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
