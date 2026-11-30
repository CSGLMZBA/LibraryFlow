import type { Rating, RatingSummary } from "@library-flow/shared";

export interface RatingRepository {
  saveRating(rating: Rating): Promise<Rating>;
  findByReaderAndBook(readerUid: string, bookId: string): Promise<Rating | null>;
  findByBookId(bookId: string): Promise<Rating[]>;
  deleteRating(readerUid: string, bookId: string): Promise<boolean>;
  getSummary(bookId: string): Promise<RatingSummary | null>;
  saveSummary(summary: RatingSummary): Promise<RatingSummary>;
  clear(): void;
}

export class InMemoryRatingRepository implements RatingRepository {
  private readonly ratings = new Map<string, Rating>();
  private readonly summaries = new Map<string, RatingSummary>();

  async saveRating(rating: Rating): Promise<Rating> {
    const id = `${rating.readerUid}_${rating.bookId}`;
    const storedRating = { ...rating, id };
    this.ratings.set(id, storedRating);
    return { ...storedRating };
  }

  async findByReaderAndBook(
    readerUid: string,
    bookId: string,
  ): Promise<Rating | null> {
    const rating = this.ratings.get(`${readerUid}_${bookId}`);
    return rating ? { ...rating } : null;
  }

  async findByBookId(bookId: string): Promise<Rating[]> {
    return Array.from(this.ratings.values())
      .filter((rating) => rating.bookId === bookId)
      .map((rating) => ({ ...rating }));
  }

  async deleteRating(readerUid: string, bookId: string): Promise<boolean> {
    return this.ratings.delete(`${readerUid}_${bookId}`);
  }

  async getSummary(bookId: string): Promise<RatingSummary | null> {
    const summary = this.summaries.get(bookId);
    return summary ? { ...summary } : null;
  }

  async saveSummary(summary: RatingSummary): Promise<RatingSummary> {
    const storedSummary = { ...summary };
    this.summaries.set(summary.bookId, storedSummary);
    return { ...storedSummary };
  }

  clear(): void {
    this.ratings.clear();
    this.summaries.clear();
  }
}

export const ratingRepository: RatingRepository =
  new InMemoryRatingRepository();
