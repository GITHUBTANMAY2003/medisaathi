/**
 * AI assistant. Owner: Member 5.
 * The real version calls the backend (POST /api/agent/chat and /api/agent/approve);
 * the Gemini key never goes in the app. MOCK: returns a canned reply.
 * Keep these function names and signatures (handbook Part 3).
 */
import { mockDelay } from './mock/mockDb';

/** Response shape from the handbook (Member 5, section F). */
export interface AgentResponse {
  message: string;
  actions: {
    actionId: string;
    type: string;
    description: string;
    status:
      | "PENDING_APPROVAL"
      | "APPROVED"
      | "REJECTED";
  }[];
  warnings: string[];
  requiresApproval: boolean;
}

export type AgentAction = AgentResponse['actions'][number];

/**
 * Owner: Member 5. Sends the user's message to the AI agent.
 * Proposed changes come back as actions with status PENDING_APPROVAL; nothing is saved yet.
 * @returns the agent's reply, proposed actions and warnings.
 */
export async function sendAgentMessage(userId: string, message: string): Promise<AgentResponse> {
  await mockDelay();
  return {
    message: `(Mock reply for ${userId}) You asked: "${message}". Here is a draft reminder plan for you to review.`,
    actions: [
      {
        actionId: 'mock-action-1',
        type: 'SCHEDULE_REMINDERS',
        description: 'Add reminders at 08:00 and 20:00 for Metformin.',
        status: 'PENDING_APPROVAL',
      },
    ],
    warnings: ['This is a draft. Check timings with your doctor before approving.'],
    requiresApproval: true,
  };
}

/**
 * Owner: Member 5. Approves or rejects one proposed action. The backend
 * re-checks the user and the action before carrying it out.
 * @returns the action with its new status.
 */
export async function approveAgentAction(actionId: string, approved: boolean = true): Promise<AgentAction> {
  await mockDelay();
  return {
    actionId,
    type: 'SCHEDULE_REMINDERS',
    description: 'Add reminders at 08:00 and 20:00 for Metformin.',
    status: approved ? 'APPROVED' : 'REJECTED',
  };
}
