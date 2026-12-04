import type {
  SubmissionAdapter,
  SubmissionAttempt,
  SubmissionResult,
} from "@formpath-internal/core";

/** Call once, after any required write-ahead save. Timeout never proves rejection. */
export async function executeSubmission(
  adapter: SubmissionAdapter,
  attempt: SubmissionAttempt,
  timeoutMs: number,
): Promise<SubmissionResult> {
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  )
    throw new RangeError(
      "Submission timeout must be a positive 32-bit integer",
    );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SubmissionResult>((resolve) => {
    timer = setTimeout(() => resolve({ type: "unknown" }), timeoutMs);
  });
  try {
    // Promise wrapping also handles synchronous adapter throws and late rejections.
    return await Promise.race([
      Promise.resolve().then(() => adapter(attempt)),
      timeout,
    ]);
  } catch {
    return { type: "unknown" };
  } finally {
    clearTimeout(timer);
  }
}
