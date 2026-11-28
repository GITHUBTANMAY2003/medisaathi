/**
 * External Adapter Layer — INTEGRATION POINT 1.
 *
 * AgentContextService is the ONLY way the AI engine reads patient data or performs the single
 * approved write. Tools and the orchestrator depend on this interface and cannot tell whether the
 * data comes from synthetic fixtures or from Member 4's Firebase-backed services.
 *
 * Rules for every implementation:
 *  - Never expose Firebase/Firestore types through this interface.
 *  - Re-check that ctx.patientId is authorized for ctx.auth (defence in depth).
 *  - executeApprovedReminderPlan must be idempotent on plan.actionId.
 *  - Use the pure calculators in domain/ so results are identical across implementations.
 *  - Must pass __tests__/contract/agentContextService.contract.ts.
 *
 * Future mapping to Member 4 (backend/Admin equivalents of the current client services):
 *  getMyMedicines              → medicineService.getMedicines(patientId)            (active only)
 *  getTodaySchedule            → getMedicines + doseService.getDoseHistory(patientId, {from,to}) → domain/schedule
 *  getAdherenceSummary         → getMedicines + getDoseHistory                        → domain/adherence
 *  getRefillStatus             → getMedicines                                         → domain/refill
 *  executeApprovedReminderPlan → NOT YET PROVIDED: write carePlans/{actionId} (doc id = idempotency key);
 *                                the patient's device then schedules via scheduleMedicineReminder() (Member 6).
 */
import type {
  AdherencePeriod,
  AdherenceSummary,
  AgentRequestContext,
  ApprovedReminderPlan,
  Medicine,
  RefillStatus,
  ReminderPlanExecutionResult,
  TodaySchedule,
} from '../core/agent.types';
// TODO(member-4-integration): Replace with real service import
import {
  MockAgentContextService,
  type MockAgentContextOptions,
} from './mock/mockAgentContextService';

export interface AgentContextService {
  /** Active medicines of ctx.patientId. Empty array when there are none. */
  getMyMedicines(ctx: AgentRequestContext): Promise<Medicine[]>;
  /** Today's doses (in ctx.timeZone) with TAKEN / SKIPPED / RECORDED_MISSED / UNCONFIRMED / UPCOMING. */
  getTodaySchedule(ctx: AgentRequestContext): Promise<TodaySchedule>;
  getAdherenceSummary(ctx: AgentRequestContext, period: AdherencePeriod): Promise<AdherenceSummary>;
  getRefillStatus(ctx: AgentRequestContext): Promise<RefillStatus[]>;
  /** The ONLY write. Called solely by agentActionService after explicit approval. Idempotent. */
  executeApprovedReminderPlan(
    ctx: AgentRequestContext,
    plan: ApprovedReminderPlan,
  ): Promise<ReminderPlanExecutionResult>;
}

export type AgentContextServiceOptions = MockAgentContextOptions;

/** Composition point used by index.ts. Swap the implementation here when Member 4 is ready. */
export function createAgentContextService(
  options: AgentContextServiceOptions = {},
): AgentContextService {
  // TODO(member-4-integration): Replace with real service import
  return new MockAgentContextService(options);
}
