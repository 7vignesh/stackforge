/// <reference types="bun" />
import { describe, expect, it } from "bun:test";
import { BlueprintSchema, type SSEEvent } from "@stackforge/shared";
import { AgentCache } from "../src/cache/agent.cache.js";
import { runOrchestrator } from "../src/orchestrator/index.js";
import type { LLMProvider } from "../src/provider/provider.interface.js";
import { MockStepExecutor } from "../src/workflow/mock-step-executor.js";
import { StepExecutionError } from "../src/workflow/step-executor.js";

// Any provider call means the executor boundary leaked.
const forbiddenProvider: LLMProvider = {
  name: "forbidden",
  call: () => Promise.reject(new Error("provider must not be called in offline smoke test")),
};

const SCAFFOLD_PROMPT = "Build a task management app with teams and PostgreSQL";

describe("offline v1 smoke (MockStepExecutor)", () => {
  it("runs all 7 stages and produces a schema-valid blueprint", async () => {
    const executor = new MockStepExecutor();
    const events: SSEEvent[] = [];

    const blueprint = await runOrchestrator({
      jobId: "smoke-success",
      prompt: SCAFFOLD_PROMPT,
      projectName: "smoke-app",
      emit: (event) => events.push(event),
      provider: forbiddenProvider,
      cache: new AgentCache(),
      executor,
    });

    expect(executor.executedStages).toEqual([
      "planner", "schema", "api", "frontend", "devops", "reviewer", "codegen",
    ]);
    expect(BlueprintSchema.safeParse(blueprint).success).toBe(true);
    expect(blueprint.projectName).toBe("smoke-app");
    expect(blueprint.generatedSourceFiles?.length ?? 0).toBeGreaterThan(0);
    expect(events.filter((e) => e.type === "agent_completed")).toHaveLength(7);
    expect(events.some((e) => e.type === "agent_failed")).toBe(false);
  });

  it("stops at the failing stage and reports it", async () => {
    const executor = new MockStepExecutor({ failAt: "api" });
    const events: SSEEvent[] = [];

    const error = await runOrchestrator({
      jobId: "smoke-failure",
      prompt: SCAFFOLD_PROMPT,
      projectName: "smoke-app",
      emit: (event) => events.push(event),
      provider: forbiddenProvider,
      cache: new AgentCache(),
      executor,
    }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(StepExecutionError);
    expect((error as StepExecutionError).stage).toBe("api");
    expect((error as StepExecutionError).stepId).toBe("step-3");
    expect(executor.executedStages).toEqual(["planner", "schema", "api"]);
    expect(events.filter((e) => e.type === "agent_completed").map((e) => (e as { agent: string }).agent))
      .toEqual(["planner", "schema"]);
    expect(events.filter((e) => e.type === "agent_failed")).toHaveLength(1);
  });
});
