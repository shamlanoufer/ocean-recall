export interface FishPuzzle {
  imageBase64: string;
  fish: number;
  chest: number;
}

export interface FishPuzzleProvider {
  fetchPuzzle(): Promise<FishPuzzle>;
}

export class FishApiError extends Error {
  constructor(message: string, public readonly statusCode = 502) {
    super(message);
    this.name = 'FishApiError';
  }
}

export function normalizePuzzleImageBase64(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  return `data:image/png;base64,${trimmed}`;
}

// VIDEO T3.1 | External JSON is untrusted: validate the image and non-negative integer counts.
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

  // VIDEO T3.2 | Reject URL responses because the image filename can expose the solution.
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

export class HttpFishPuzzleProvider implements FishPuzzleProvider {
  constructor(
    private readonly apiUrl: string,
    private readonly timeoutMs: number = 5000
  ) {}

  async fetchPuzzle(): Promise<FishPuzzle> {
    // VIDEO T3.3 | Only this HTTP adapter calls the Fish API; AbortController limits request time.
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

const STUB_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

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
