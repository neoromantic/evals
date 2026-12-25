import { describe, expect, spyOn, test } from "bun:test";
import { classifyScorerScore, printSuiteReport } from "./reporter";
import type { SuiteReport, VerboseTestReport } from "./types";

describe("reporter verbose helpers", () => {
  test("classifies score states against pass threshold", () => {
    expect(classifyScorerScore(0.49, 0.5)).toBe("fail");
    expect(classifyScorerScore(0.5, 0.5)).toBe("low");
    expect(classifyScorerScore(0.9, 0.5)).toBe("low");
    expect(classifyScorerScore(1, 0.5)).toBe("pass");
  });
});

describe("reporter verbose scorer diagnostics", () => {
  test("prints verbose block only for tests with non-perfect scores", () => {
    const report = createReport([
      createVerboseTest("perfect", [1]),
      createVerboseTest("low-only", [0.95]),
      createVerboseTest("failing", [0.3, 1]),
    ]);

    const output = stripAnsi(
      captureLogs(() => printSuiteReport(report, undefined, { verbose: true })),
    );

    expect(output).toContain("SCORER DETAILS (2 of 3)");
    expect(output).toContain("low-only");
    expect(output).toContain("failing");
    const scorerDetails = output.split("SCORER DETAILS")[1]!;
    expect(scorerDetails).not.toContain("perfect");
    expect(output).toContain("no hard failures");
    expect(output).toContain("1 below threshold");
    expect(output).toContain("LOW");
    expect(output).toContain("FAIL");
    expect(output).toContain("PASS");
  });
});

function createVerboseTest(name: string, scores: number[]) {
  const test: VerboseTestReport = {
    testName: name,
    displayName: name,
    passed: true,
    metrics: {},
    scorerResults: scores.map((score, idx) => ({
      name: `Scorer${idx + 1}`,
      score,
    })),
  };
  return test;
}

function createReport(tests: VerboseTestReport[]) {
  const report: SuiteReport = {
    suiteName: "verbose suite",
    testCount: tests.length,
    passRate: 1,
    passThreshold: 0.8,
    aggregates: {
      "score.main.avg": 1,
    },
    comparisons: [],
    perTestComparisons: {},
    tests,
  };
  return report;
}

function captureLogs(fn: () => void) {
  const log = spyOn(console, "log");
  try {
    fn();
    return log.mock.calls.map((args) => args.join(" ")).join("\n");
  } finally {
    log.mockRestore();
  }
}

function stripAnsi(value: string) {
  let output = "";
  let insideAnsiSequence = false;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    const nextChar = value[index + 1];

    if (!insideAnsiSequence && char === "\u001b" && nextChar === "[") {
      insideAnsiSequence = true;
      continue;
    }

    if (insideAnsiSequence) {
      if (char === "m") {
        insideAnsiSequence = false;
      }
      continue;
    }

    output += char;
  }

  return output;
}
