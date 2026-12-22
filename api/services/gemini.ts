/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;

export function getAIClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

/**
 * Concurrency limiter class (Semaphore pattern) to guarantee
 * at most N parallel requests are running at any point in time.
 */
class ConcurrencyLimiter {
  private activeCount = 0;
  private queue: (() => void)[] = [];
  private maxConcurrency: number;

  constructor(maxConcurrency: number) {
    this.maxConcurrency = maxConcurrency;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.activeCount >= this.maxConcurrency) {
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }
    this.activeCount++;
    try {
      return await task();
    } finally {
      this.activeCount--;
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        if (next) next();
      }
    }
  }
}

// Guarantee a maximum of 3 concurrent requests to avoid Gemini API rate limit saturation
const limiter = new ConcurrencyLimiter(3);

/**
 * Promise wrapper to enforce a timeout limit.
 */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Retries a promise-returning function with exponential backoff on transient errors.
 */
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  retries = 3,
  delayMs = 2000
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    if (retries <= 0) {
      throw error;
    }

    // Identify if the error is rate limiting or general transient server issues
    const isRateLimit = 
      error.status === 429 || 
      (error.message && (
        error.message.includes("429") || 
        error.message.includes("RESOURCE_EXHAUSTED") || 
        error.message.includes("rate limit")
      ));

    const isTransient = 
      isRateLimit || 
      error.status === 500 || 
      error.status === 503 ||
      (error.message && (
        error.message.includes("500") || 
        error.message.includes("503") || 
        error.message.includes("timeout") ||
        error.message.includes("fetch failed")
      ));

    if (!isTransient) {
      throw error;
    }

    let nextDelay = delayMs;
    // Attempt to inspect API RetryInfo details for specific delay
    if (error.details && Array.isArray(error.details)) {
      for (const detail of error.details) {
        if (detail.retryDelay) {
          const match = detail.retryDelay.match(/^([\d.]+)(s|ms)$/);
          if (match) {
            const num = parseFloat(match[1]);
            nextDelay = match[2] === "s" ? num * 1000 : num;
            console.log(`[Gemini Client] Respecting API-provided retry delay of ${nextDelay}ms`);
            break;
          }
        }
      }
    }

    console.warn(`[Gemini Client] Rate limit or transient error encountered. Retrying in ${nextDelay}ms (Attempts remaining: ${retries}). Error: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, nextDelay));
    return retryWithBackoff(fn, retries - 1, nextDelay * 2);
  }
}

/**
 * Executes a Gemini request with concurrency limits, timeouts, and automated retries.
 */
export async function callGeminiWithProtections<T>(
  task: () => Promise<T>,
  timeoutMs = 45000,
  maxRetries = 3
): Promise<T> {
  return limiter.run(() => 
    retryWithBackoff(
      () => withTimeout(task(), timeoutMs),
      maxRetries
    )
  );
}
