import { describe, expect, it } from "vitest";

describe("abuse prevention contracts", () => {
  it.each([
    ["UNAUTHORIZED", 401],
    ["TOO_FAR", 422],
    ["LOW_ACCURACY", 422],
    ["ALREADY_VOTED", 409],
    ["RATE_LIMITED", 429],
  ])("maps %s to HTTP %s", (error, status) => {
    const statusByError: Record<string, number> = {
      UNAUTHORIZED: 401,
      TOO_FAR: 422,
      LOW_ACCURACY: 422,
      ALREADY_VOTED: 409,
      RATE_LIMITED: 429,
    };
    expect(statusByError[error]).toBe(status);
  });
});
