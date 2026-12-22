import { collector } from "./collector";
import type { MeasureContext, MeasureResult, SuiteConfig } from "./types";

export async function measure<T>(fn: (m: MeasureContext) => Promise<T>) {
  const start = performance.now();
  let error = false;
  let taskEndTimestamp: number | undefined;

  const ctx: MeasureContext = {
    metric(name, value, unit) {
      collector.recordMetric(name, value, unit);
    },
    score(name, value) {
      collector.recordScore(name, value);
    },
    tokens(usage) {
      collector.recordTokens(usage);
    },
    weight(w) {
      collector.setWeight(w);
    },
    taskEnd() {
      if (!taskEndTimestamp) {
        taskEndTimestamp = performance.now();
      }
    },
  };

  let result: T;
  let end: number;
  try {
    result = await fn(ctx);
  } catch (err) {
    error = true;
    collector.setTestPassed(false);
    throw err;
  } finally {
    end = performance.now();

    if (taskEndTimestamp) {
      collector.recordMetric("latency", taskEndTimestamp - start, "ms");
      collector.recordMetric("latency.scoring", end - taskEndTimestamp, "ms");
      collector.recordMetric("latency.total", end - start, "ms");
    } else {
      collector.recordMetric("latency", end - start, "ms");
    }

    if (error) {
      collector.recordMetric("error", 1);
    }
  }

  const measured: MeasureResult<T> = {
    result,
    metrics: {
      latency: end - start,
      error,
    },
  };
  return measured;
}

export function score(name: string, value: number) {
  collector.recordScore(name, value);
}

export function suite(name: string, config: SuiteConfig) {
  collector.configureSuite(name, config);
}
