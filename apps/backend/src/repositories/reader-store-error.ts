export class ReaderStoreError extends Error {
  constructor() {
    super("Reader data storage is temporarily unavailable.");
    this.name = "ReaderStoreError";
  }
}

export async function readerStorage<T>(
  kind: string,
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error(`[${kind}] Storage failed: ${error instanceof Error ? error.name : typeof error}`);
    throw new ReaderStoreError();
  }
}
