import { afterEach, describe, expect, test } from "bun:test";
import { aggregateMetrics } from "./aggregate";
import { collector } from "./collector";
import { createLLMJudgeScorer, wrapAutoeval } from "./llm-scorer";
import { measure } from "./measure";
import type { TestMetrics } from "./types";

afterEach(() => {
  collector.reset();
});

function makeTestMetrics(metrics: Record<string, number | boolean>, passed = true) {
  return {
    suiteKey: "suite::key",
    suiteName: "suite",
    testName: "test",
    metrics,
    weight: 1,
    passed,
    scorerResults: [],
  };
}

describe("collector phase routing", () => {
  test("multiple token recordings accumulate correctly within each phase", () => {
    collector.beginTest("suite", "test");

    collector.recordTokens({ promptTokens: 10, completionTokens: 5 });
    collector.recordTokens({ promptTokens: 20, completionTokens: 10 });

    collector.setPhase("scoring");
    collector.recordTokens({ promptTokens: 3, completionTokens: 2 });
    collector.recordTokens({ promptTokens: 7, completionTokens: 4 });

    collector.endTest();

    const [entry] = collector.getTestResults();
    expect(entry?.metrics["tokens.input"]).toBe(30);
    expect(entry?.metrics["tokens.output"]).toBe(15);
    expect(entry?.metrics["tokens.total"]).toBe(45);
    expect(entry?.metrics["tokens.scorer.input"]).toBe(10);
    expect(entry?.metrics["tokens.scorer.output"]).toBe(6);
    expect(entry?.metrics["tokens.scorer.total"]).toBe(16);
  });
});

describe("measure taskEnd()", () => {
  test("when taskEnd() is called, latency reflects task-only time", async () => {
    await collector.runTest("suite", "suite", "task-end", async () => {
      await measure(async (m) => {
        await sleep(50);
        m.taskEnd();
        await sleep(50);
      });
    });

    const [entry] = collector.getTestResults();
    const latency = entry?.metrics.latency as number;
    const total = entry?.metrics["latency.total"] as number;

    expect(latency).toBeGreaterThan(30);
    expect(latency).toBeLessThan(total);
    expect(total).toBeGreaterThan(80);
    expect(entry?.metrics["latency.scoring"]).toBeGreaterThan(10);
  });

  test("when taskEnd() is NOT called, only single latency metric (backward compat)", async () => {
    await collector.runTest("suite", "suite", "no-task-end", async () => {
      await measure(async () => {
        await sleep(20);
      });
    });

    const [entry] = collector.getTestResults();
    expect(entry?.metrics.latency).toBeDefined();
    expect(entry?.metrics["latency.scoring"]).toBeUndefined();
    expect(entry?.metrics["latency.total"]).toBeUndefined();
  });

  test("taskEnd() called multiple times only records first timestamp", async () => {
    await collector.runTest("suite", "suite", "multi-task-end", async () => {
      await measure(async (m) => {
        await sleep(30);
        m.taskEnd();
        await sleep(50);
        m.taskEnd();
        await sleep(30);
      });
    });

    const [entry] = collector.getTestResults();
    const latency = entry?.metrics.latency as number;
    const total = entry?.metrics["latency.total"] as number;

    expect(latency).toBeLessThan(60);
    expect(total).toBeGreaterThan(80);
  });
});

describe("aggregateMetrics with new metric names", () => {
  test("latency.scoring gets latency-kind aggregations", () => {
    const tests: TestMetrics[] = [
      makeTestMetrics({ "latency.scoring": 100 }),
      makeTestMetrics({ "latency.scoring": 200 }),
    ];

    const agg = aggregateMetrics(tests);

    expect(agg["latency.scoring.sum"]).toBe(300);
    expect(agg["latency.scoring.avg"]).toBe(150);
    expect(agg["latency.scoring.min"]).toBe(100);
    expect(agg["latency.scoring.max"]).toBe(200);
    expect(agg["latency.scoring.p50"]).toBeDefined();
    expect(agg["latency.scoring.p95"]).toBeDefined();
  });

  test("existing latency and tokens.* aggregations still work", () => {
    const tests: TestMetrics[] = [
      makeTestMetrics({ latency: 100, "tokens.input": 10, "tokens.output": 5 }),
      makeTestMetrics({
        latency: 200,
        "tokens.input": 20,
        "tokens.output": 15,
      }),
    ];

    const agg = aggregateMetrics(tests);

    expect(agg["latency.sum"]).toBe(300);
    expect(agg["latency.avg"]).toBe(150);
    expect(agg["tokens.input.sum"]).toBe(30);
    expect(agg["tokens.output.sum"]).toBe(20);
  });
});

describe("createLLMJudgeScorer", () => {
  test("retries on failure (default 2 retries)", async () => {
    let attempts = 0;
    const scorer = createLLMJudgeScorer({
      name: "RetryJudge",
      retryDelayMs: 0,
      judge: async () => {
        attempts++;
        if (attempts < 3) throw new Error("fail");
        return 0.7;
      },
    });

    const result = await scorer.scorer({
      input: "x",
      output: "y",
    });

    expect(attempts).toBe(3);
    expect(result).toBe(0.7);
  });

  test("returns errorScore (default 0) with metadata when retries exhausted", async () => {
    const scorer = createLLMJudgeScorer({
      name: "FailJudge",
      retries: 1,
      retryDelayMs: 0,
      judge: async () => {
        throw new Error("always fails");
      },
    });

    const result = await scorer.scorer({
      input: "x",
      output: "y",
    });

    expect(result).toEqual({
      score: 0,
      metadata: {
        error: "always fails",
        retriesExhausted: true,
        attempts: 2,
      },
    });
  });
});

describe("wrapAutoeval", () => {
  test("calls normalizeScore when provided", async () => {
    const scorer = wrapAutoeval({
      name: "Normalized",
      retryDelayMs: 0,
      autoeval: async () => ({ score: 0.5, metadata: { choice: "B" } }),
      normalizeScore: (raw, metadata) => {
        const choice = (metadata as Record<string, unknown>)?.choice;
        return choice === "B" ? 1 : raw;
      },
    });

    const result = await scorer.scorer({
      input: "q",
      output: "a",
      expected: "a",
    });

    expect(result).toEqual({
      score: 1,
      metadata: { choice: "B" },
    });
  });

  test("handles null score from autoeval (defaults to 0)", async () => {
    const scorer = wrapAutoeval({
      name: "NullScore",
      retryDelayMs: 0,
      autoeval: async () => ({ score: null, metadata: { reason: "unclear" } }),
    });

    const result = await scorer.scorer({
      input: "q",
      output: "a",
    });

    expect(result).toEqual({
      score: 0,
      metadata: { reason: "unclear" },
    });
  });

  test("passes input/output/expected as strings", async () => {
    let capturedArgs: { input: string; output: string; expected?: string } | undefined;

    const scorer = wrapAutoeval({
      name: "StringCheck",
      retryDelayMs: 0,
      autoeval: async (args) => {
        capturedArgs = args;
        return { score: 1 };
      },
    });

    await scorer.scorer({
      input: "in",
      output: "out",
      expected: "exp",
    });

    expect(capturedArgs).toEqual({
      input: "in",
      output: "out",
      expected: "exp",
    });
  });
});

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
