/// <reference types="bun" />
import { describe, expect, it } from "bun:test";
import type { SSEEvent } from "@stackforge/shared";
import { AgentCache } from "../src/cache/agent.cache.js";
import { MockProvider } from "../src/provider/mock.provider.js";
import { runOrchestrator } from "../src/orchestrator/index.js";
import type { AgentStepExecutor } from "../src/workflow/step-executor.js";
import {
  buildApiOutput,
  buildCodegenOutput,
  buildDevopsOutput,
  buildFrontendOutput,
  buildPlannerOutput,
  buildReviewerOutput,
  buildSchemaOutput,
} from "../src/provider/mock.data.js";

describe("AgentStepExecutor boundary", () => {
  it("runOrchestrator uses a supplied executor instead of the provider", async () => {
    const calledAgents: string[] = [];
    const executor: AgentStepExecutor = {
      async execute({ step }) {
        calledAgents.push(step.agent);
        const outputs: Record<string, unknown> = {
          plan: buildPlannerOutput("exec-test"),
          schema: buildSchemaOutput(),
          api: buildApiOutput(),
          frontend: buildFrontendOutput(),
          devops: buildDevopsOutput("exec-test"),
          reviewer: buildReviewerOutput(),
          codegen: buildCodegenOutput("exec-test"),
        };
        return { rawOutput: outputs[step.stateKey], compressedOutput: "{}", tokensUsed: 1 };
      },
    };

    const provider = new MockProvider();
    let providerCalls = 0;
    const originalCall = provider.call.bind(provider);
    provider.call = (input) => {
      providerCalls += 1;
      return originalCall(input);
    };

    const events: SSEEvent[] = [];
    const blueprint = await runOrchestrator({
      jobId: "job-exec",
      prompt: "Build a task tracker",
      projectName: "exec-test",
      emit: (event) => events.push(event),
      provider,
      cache: new AgentCache(),
      executor,
    });

    expect(calledAgents).toEqual(["planner", "schema", "api", "frontend", "devops", "reviewer", "codegen"]);
    expect(providerCalls).toBe(0);
    expect(blueprint.projectName).toBe("exec-test");
  });

  it("propagates executor failures", async () => {
    const executor: AgentStepExecutor = {
      async execute({ step }) {
        if (step.agent === "api") throw new Error("api stage exploded");
        return { rawOutput: {}, compressedOutput: "{}", tokensUsed: 0 };
      },
    };

    await expect(
      runOrchestrator({
        jobId: "job-fail",
        prompt: "Build a task tracker",
        projectName: "x",
        emit: () => {},
        provider: new MockProvider(),
        cache: new AgentCache(),
        executor,
      }),
    ).rejects.toThrow("api stage exploded");
  });
});
