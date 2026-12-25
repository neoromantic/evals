import { describe, expect, test } from "bun:test";
import { parseReleaseArgs } from "./release-args";

describe("parseReleaseArgs", () => {
  test("parses release flags", () => {
    expect(
      parseReleaseArgs(["--dry-run", "--skip-push", "--bump", "patch", "--from-ref", "v0.7.0"]),
    ).toEqual({
      dryRun: true,
      skipPush: true,
      bump: "patch",
      fromRef: "v0.7.0",
    });
  });

  test.each(["--nope"])("rejects %s", (flag) => {
    expect(() => parseReleaseArgs([flag])).toThrow(`Unknown argument: ${flag}`);
  });
});
