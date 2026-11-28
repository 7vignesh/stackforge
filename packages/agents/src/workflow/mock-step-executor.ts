import type { AgentName, SSEEvent } from "@stackforge/shared";
import {
  buildApiOutput,
  buildCodegenOutput,
  buildDevopsOutput,
  buildFrontendOutput,
  buildPlannerOutput,
  buildReviewerOutput,
  buildSchemaOutput,
} from "../provider/mock.data.js";
import type { AgentStepExecutor, StepExecutionRequest, StepExecutionResult } from "./step-executor.js";

export type MockStepExecutorOptions = {
  /** Stage that throws instead of returning output. */
  failAt?: AgentName;
};

function outputFor(agent: AgentName, projectName: string): unknown {
  switch (agent) {
    case "planner": return buildPlannerOutput(projectName);
    case "schema": return buildSchemaOutput();
    case "api": return buildApiOutput();
    case "frontend": return buildFrontendOutput();
    case "devops": return buildDevopsOutput(projectName);
    case "reviewer": return buildReviewerOutput();
    case "codegen": return buildCodegenOutput(projectName);
  }
}

/**
 * Deterministic, offline AgentStepExecutor. No provider, no delays, no
 * network. Emits the same stage events as ProviderStepExecutor so job and
 * telemetry handling run as in production.
 */
export class MockStepExecutor implements AgentStepExecutor {
  readonly executedStages: AgentName[] = [];

  constructor(private readonly options: MockStepExecutorOptions = {}) {}

  async execute({ jobId, step, state, emit }: StepExecutionRequest): Promise<StepExecutionResult> {
    const now = new Date().toISOString();
    emit({ type: "agent_started", jobId, agent: step.agent, timestamp: now, payload: {} });
    this.executedStages.push(step.agent);

    if (this.options.failAt === step.agent) {
      const message = `mock failure at stage '${step.agent}'`;
      emit({ type: "agent_failed", jobId, agent: step.agent, timestamp: now, payload: { error: message } });
      throw new Error(message);
    }

    const rawOutput = outputFor(step.agent, state["projectName"] ?? "mock-project");
    const tokensUsed = 100;
    const completed: SSEEvent = {
      type: "agent_completed",
      jobId,
      agent: step.agent,
      timestamp: now,
      payload: {
        durationMs: 0,
        cached: false,
        inputTokens: 60,
        outputTokens: 40,
        totalTokens: tokensUsed,
        tokensUsed,
        estimatedInputTokens: 60,
        compressionPasses: 0,
        providerInputTokens: 60,
        providerOutputTokens: 40,
        model: "mock",
      },
    };
    emit({ type: "agent_complete", jobId, agentId: step.agent, fullOutput: rawOutput, timestamp: Date.now() });
    emit(completed);

    return { rawOutput, compressedOutput: JSON.stringify(rawOutput), tokensUsed };
  }
}
