import type { AgentName } from "@stackforge/shared";
import type { WorkflowDefinition, WorkflowEmit, WorkflowState, WorkflowStep } from "./types.js";

export type StepExecutionRequest = {
  jobId: string;
  goal: string;
  workflow: WorkflowDefinition;
  step: WorkflowStep;
  /** Compressed outputs of previously completed steps, keyed by stateKey. */
  state: WorkflowState;
  /** The executor is responsible for emitting this step's SSE events. */
  emit: WorkflowEmit;
};

export type StepExecutionResult = {
  /** Structured output used to assemble the blueprint. */
  rawOutput: unknown;
  /** Compact form handed to later steps as context. */
  compressedOutput: string;
  tokensUsed: number;
};

/**
 * Executes a single pipeline stage (planner, schema, api, frontend, devops,
 * reviewer, codegen). Implementations throw on failure after emitting
 * `agent_failed`. WorkflowEngine owns ordering and state; it knows nothing
 * about providers, prompts, or caching.
 */
export interface AgentStepExecutor {
  execute(request: StepExecutionRequest): Promise<StepExecutionResult>;
}

/**
 * Thrown by WorkflowEngine when a stage fails. Keeps the original message so
 * job errors read the same as before, and adds which stage failed.
 */
export class StepExecutionError extends Error {
  readonly stage: AgentName;
  readonly stepId: string;

  constructor(step: WorkflowStep, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = "StepExecutionError";
    this.stage = step.agent;
    this.stepId = step.id;
  }
}
