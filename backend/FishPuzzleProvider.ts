/**
 * @fileoverview External service adapter for Marc Conrad's Fish Game API.
 * Demonstrates the Interoperability theme: isolates third-party HTTP communication,
 * schema validation, timeout handling, and data normalization behind a clean interface
 * (`FishPuzzleProvider`) so the browser never directly contacts the external API or sees answers.
 */

/** Normalized internal puzzle representation returned by any puzzle provider. */
export interface FishPuzzle {
  imageBase64: string;
  fish: number;
  chest: number;
}

/** Provider abstraction enabling seamless swapping between live HTTP and deterministic test stubs. */
export interface FishPuzzleProvider {
  fetchPuzzle(): Promise<FishPuzzle>;
}

/** Domain-specific error representing upstream API failures, invalid payloads, or timeouts. */
export class FishApiError extends Error {
  constructor(message: string, public readonly statusCode = 502) {
    super(message);
    this.name = 'FishApiError';
  }
}

/**
 * Ensures Base64 image payloads from Marc Conrad's Fish Game API are valid browser data URIs.
 * The raw API (`?out=json&base64=yes`) returns PNG bytes in Base64 without the `data:image/png;base64,` prefix.
 */
export function normalizePuzzleImageBase64(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  return `data:image/png;base64,${trimmed}`;
}

/**
 * Validates and transforms untrusted JSON from the external Fish Game API into a safe `FishPuzzle`.
 * Prevents answer leakage by rejecting remote image URLs (`base64=no`), whose filenames embed object counts.
 */
export function validateFishApiPayload(data: unknown): FishPuzzle {
  if (!data || typeof data !== 'object') {
    throw new FishApiError('Fish Game API returned a non-object response.');
  }

  const record = data as Record<string, unknown>;
  const rawQuestion = record.question;
  const fish = record.fish;
  const chest = record.chest;

  if (typeof rawQuestion !== 'string' || rawQuestion.trim().length < 16) {
    throw new FishApiError('Fish Game API response is missing a valid puzzle image.');
  }

  // Reject URL responses (base64=no) because filenames encode the solution (e.g., *_001x009.png).
  if (/^https?:\/\//i.test(rawQuestion.trim())) {
    throw new FishApiError('Fish Game API returned a remote URL instead of Base64 image data.');
  }

  if (typeof fish !== 'number' || !Number.isInteger(fish) || fish < 0) {
    throw new FishApiError('Fish Game API response contains an invalid fish count.');
  }

  if (typeof chest !== 'number' || !Number.isInteger(chest) || chest < 0) {
    throw new FishApiError('Fish Game API response contains an invalid chest count.');
  }

  return {
    imageBase64: normalizePuzzleImageBase64(rawQuestion),
    fish,
    chest,
  };
}

/**
 * Production HTTP adapter that fetches puzzles from Marc Conrad's Fish Game API
 * with an AbortController-enforced request timeout.
 */
export class HttpFishPuzzleProvider implements FishPuzzleProvider {
  constructor(
    private readonly apiUrl: string,
    private readonly timeoutMs: number = 5000
  ) {}

  async fetchPuzzle(): Promise<FishPuzzle> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(this.apiUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new FishApiError(`Fish Game API responded with HTTP ${response.status}.`);
      }

      const json = await response.json();
      return validateFishApiPayload(json);
    } catch (err) {
      if (err instanceof FishApiError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new FishApiError('Fish Game API request timed out.', 504);
      }
      throw new FishApiError('Unable to reach the Fish Game API.', 502);
    } finally {
      clearTimeout(timer);
    }
  }
}

// 1x1 transparent PNG stub payload for isolated automated testing
const STUB_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/**
 * Deterministic in-memory puzzle provider used by Vitest integration tests
 * to avoid live network calls while verifying full backend round/scoring behavior.
 */
export class StubFishPuzzleProvider implements FishPuzzleProvider {
  private index = 0;

  constructor(
    private readonly sequence: Array<{ fish: number; chest: number }> = [
      { fish: 5, chest: 2 },
      { fish: 7, chest: 3 },
      { fish: 4, chest: 1 },
      { fish: 8, chest: 2 },
      { fish: 6, chest: 4 },
    ]
  ) {}

  async fetchPuzzle(): Promise<FishPuzzle> {
    const item = this.sequence[this.index % this.sequence.length];
    this.index += 1;
    return {
      imageBase64: normalizePuzzleImageBase64(STUB_PNG_BASE64),
      fish: item.fish,
      chest: item.chest,
    };
  }
}
