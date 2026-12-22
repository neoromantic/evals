import { AsyncLocalStorage } from "node:async_hooks";
import type { LanguageModel, LanguageModelMiddleware } from "ai";
import { collector } from "./collector";
import type { TraceEntry } from "./types";

const traceStorage = new AsyncLocalStorage<TraceEntry[]>();

function tokenCount(v: unknown) {
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "total" in v) return v.total as number;
  return 0;
}

export function reportTrace(entry: TraceEntry) {
  const traces = traceStorage.getStore();
  if (traces) {
    traces.push(entry);
  }

  if (entry.usage) {
    collector.recordTokens({
      promptTokens: entry.usage.inputTokens,
      completionTokens: entry.usage.outputTokens,
    });
  }
}

export function traceModel(model: LanguageModel) {
  if (process.env.EVAL_TRACE !== "1" && !process.env.EVAL_FILES) {
    return model;
  }

  try {
    const { wrapLanguageModel } = require("ai");

    return wrapLanguageModel({
      model,
      middleware: {
        wrapGenerate: async ({ doGenerate, params }) => {
          const start = performance.now();
          const result = await doGenerate();
          const end = performance.now();
          const { text, toolCalls } = result as typeof result & {
            text?: unknown;
            toolCalls?: unknown;
          };

          reportTrace({
            start,
            end,
            input: params.prompt,
            output: text ?? toolCalls,
            usage: result.usage
              ? {
                  inputTokens: tokenCount(result.usage.inputTokens),
                  outputTokens: tokenCount(result.usage.outputTokens),
                }
              : undefined,
          });

          return result;
        },
        wrapStream: async ({ doStream, params }) => {
          const start = performance.now();
          const { stream, ...rest } = await doStream();

          let inputTokens = 0;
          let outputTokens = 0;
          let text = "";

          const transformStream = new TransformStream({
            transform(chunk, controller) {
              controller.enqueue(chunk);

              if (chunk.type === "text-delta") {
                text += chunk.textDelta;
              }
              if (chunk.type === "finish") {
                if (chunk.usage) {
                  inputTokens = tokenCount(chunk.usage.inputTokens);
                  outputTokens = tokenCount(chunk.usage.outputTokens);
                }

                reportTrace({
                  start,
                  end: performance.now(),
                  input: params.prompt,
                  output: text,
                  usage: { inputTokens, outputTokens },
                });
              }
            },
          });

          return {
            stream: stream.pipeThrough(transformStream),
            ...rest,
          };
        },
      } satisfies Omit<LanguageModelMiddleware, "specificationVersion">,
    });
  } catch {
    return model;
  }
}

export function runWithTraces<T>(fn: () => T | Promise<T>) {
  const traces: TraceEntry[] = [];
  const run: Promise<{ result: T; traces: TraceEntry[] }> = traceStorage.run(traces, async () => ({
    result: await fn(),
    traces,
  }));
  return run;
}
