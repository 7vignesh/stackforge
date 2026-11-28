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
