/// <reference types="bun" />
import { describe, expect, it } from "bun:test";
import { MockStepExecutor } from "@stackforge/agents";
import { BlueprintSchema } from "@stackforge/shared";
import { generateProject } from "../src/services/generate.service.js";
import { getJob, type StoredJob } from "../src/store/job.store.js";

async function waitForTerminal(jobId: string, timeoutMs = 5000): Promise<StoredJob> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const job = getJob(jobId);
    if (job !== undefined && (job.status === "completed" || job.status === "failed")) {
      return job;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`job ${jobId} did not finish within ${timeoutMs}ms`);
}

describe("offline v1 smoke through the API job store", () => {
  it("completes a full run and records every stage", async () => {
    const job = generateProject("Build a task management app with teams", "smoke-api", {
      executor: new MockStepExecutor(),
    });
    expect(job.status).toBe("queued");

    const done = await waitForTerminal(job.id);
    expect(done.status).toBe("completed");
    expect(done.agentsCompleted).toEqual([
      "planner", "schema", "api", "frontend", "devops", "reviewer", "codegen",
    ]);
    expect(done.currentStage).toBeUndefined();
    expect(done.failure).toBeUndefined();
    expect(BlueprintSchema.safeParse(done.blueprint).success).toBe(true);
    expect(done.events.some((e) => e.type === "job_completed")).toBe(true);
  });

  it("records a structured step failure when a mid-pipeline stage fails", async () => {
    const job = generateProject("Build a task management app with teams", "smoke-api-fail", {
      executor: new MockStepExecutor({ failAt: "api" }),
    });

    const done = await waitForTerminal(job.id);
    expect(done.status).toBe("failed");
    expect(done.agentsCompleted).toEqual(["planner", "schema"]);
    expect(done.currentStage).toBe("api");
    expect(done.failure).toEqual({ stage: "api", stepId: "step-3", message: "mock failure at stage 'api'" });
    expect(done.error).toBe("mock failure at stage 'api'");
    expect(done.blueprint).toBeUndefined();

    const failedEvent = done.events.find((e) => e.type === "job_failed");
    expect(failedEvent).toBeDefined();
    expect(failedEvent?.type === "job_failed" && failedEvent.payload.failure?.stage).toBe("api");
  });
});
