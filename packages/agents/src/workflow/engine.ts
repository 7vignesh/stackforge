import type { AgentName } from "@stackforge/shared";
import { ProviderStepExecutor, type ProviderStepExecutorOptions } from "./provider-step-executor.js";
import { StepExecutionError, type AgentStepExecutor } from "./step-executor.js";
import type { WorkflowDefinition, WorkflowEmit, WorkflowState } from "./types.js";

export type WorkflowRunMeta = {
  rawOutputsByStateKey: Record<string, unknown>;
  totalTokensUsed: number;
  tokensByAgent: Partial<Record<AgentName, number>>;
};

/**
 * Pass `executor` to supply your own step execution, or pass
 * `provider` + `cache` + `skillRegistry` to use the default ProviderStepExecutor.
 */
export type WorkflowEngineOptions = {
  jobId: string;
  userGoal: string;
  emit: WorkflowEmit;
} & ({ executor: AgentStepExecutor } | ProviderStepExecutorOptions);

export class WorkflowEngine {
  private lastRunMeta: WorkflowRunMeta | undefined;
  private readonly executor: AgentStepExecutor;

  constructor(private readonly options: WorkflowEngineOptions) {
    this.executor = "executor" in options ? options.executor : new ProviderStepExecutor(options);
  }

  getLastRunMeta(): WorkflowRunMeta | undefined {
    return this.lastRunMeta;
  }

  async run(workflow: WorkflowDefinition, initialState: WorkflowState): Promise<WorkflowState> {
    const state: WorkflowState = { ...initialState };
    const rawOutputsByStateKey: Record<string, unknown> = {};
    const tokensByAgent: Partial<Record<AgentName, number>> = {};
    let totalTokensUsed = 0;

    for (const step of workflow.steps) {
      let stepResult;
      try {
        stepResult = await this.executor.execute({
          jobId: this.options.jobId,
          goal: this.options.userGoal,
          workflow,
          step,
          state,
          emit: this.options.emit,
        });
      } catch (error) {
        throw new StepExecutionError(step, error);
      }
      state[step.stateKey] = stepResult.compressedOutput;
      rawOutputsByStateKey[step.stateKey] = stepResult.rawOutput;

      totalTokensUsed += stepResult.tokensUsed;
      tokensByAgent[step.agent] = (tokensByAgent[step.agent] ?? 0) + stepResult.tokensUsed;
    }

    this.lastRunMeta = {
      rawOutputsByStateKey,
      totalTokensUsed,
      tokensByAgent,
    };

    return state;
  }
}
