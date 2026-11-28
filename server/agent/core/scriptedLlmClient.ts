/* eslint-disable @typescript-eslint/no-explicit-any -- loosely-typed JSON in a test/dev double; not app code. */
/**
 * Core AI Engine — offline LLM clients (no network, no API key).
 *
 *  - ScriptedLlmClient: replays exact turns; used by unit tests to drive the orchestrator.
 *  - DemoLlmClient: tiny keyword router for AGENT_LLM_MODE=scripted, so the API can be demoed and
 *    the frontend built without Gemini. It goes through the SAME tools, validation and approval
 *    flow as Gemini. It is not an AI and only phrases what the tools returned.
 */
import type { LlmClient, LlmMessage, LlmRequest, LlmToolCall, LlmTurn } from './geminiClient';

export type ScriptStep =
  Partial<LlmTurn> | ((request: LlmRequest) => Partial<LlmTurn> | Promise<Partial<LlmTurn>>);

export class ScriptedLlmClient implements LlmClient {
  readonly name = 'scripted';
  readonly requests: LlmRequest[] = [];
  private readonly steps: ScriptStep[];

  constructor(steps: ScriptStep[]) {
    this.steps = [...steps];
  }

  async generate(request: LlmRequest): Promise<LlmTurn> {
    // Snapshot so later pushes by the orchestrator don't change what the test inspects.
    this.requests.push({ ...request, messages: structuredClone(request.messages) });
    const step = this.steps.shift();
    if (!step) {
      throw new Error('ScriptedLlmClient: no more scripted turns');
    }
    const turn = typeof step === 'function' ? await step(request) : step;
    return {
      text: turn.text ?? '',
      toolCalls: turn.toolCalls ?? [],
      blocked: turn.blocked ?? false,
      ...(turn.malformed ? { malformed: true } : {}),
    };
  }
}

// ─── Demo client ─────────────────────────────────────────────────────────────

type ToolResults = Extract<LlmMessage, { role: 'tool' }>['results'];

function lastUserText(messages: LlmMessage[]): string {
  const first = messages.find((m) => m.role === 'user');
  return first && first.role === 'user' ? first.text.toLowerCase() : '';
}

function pickTool(text: string): LlmToolCall {
  if (/remind|alarm|notif|set up|setup/.test(text)) return { name: 'get_my_medicines', args: {} };
  if (/refill|stock|run(ning)? out|left/.test(text)) return { name: 'get_refill_status', args: {} };
  if (/week|7 days|seven days/.test(text) && /adher|summar|missed|taken|how (is|was)/.test(text)) {
    return { name: 'get_adherence_summary', args: { period: 'last_7_days' } };
  }
  if (/adher|summar|missed|taken|how (is|was)/.test(text))
    return { name: 'get_adherence_summary', args: { period: 'today' } };
  if (/today|schedule|next|now/.test(text)) return { name: 'get_today_schedule', args: {} };
  return { name: 'get_my_medicines', args: {} };
}

function describeRefill(i: Record<string, any>): string {
  switch (i.state) {
    case 'OK':
      return `${i.medicineName}: enough stock (${i.stock} left).`;
    case 'LOW':
      return `${i.medicineName}: running low — ${i.stock} left, refill level is ${i.refillThreshold}.`;
    case 'OUT':
      return `${i.medicineName}: out of stock.`;
    case 'THRESHOLD_NOT_SET':
      return `${i.medicineName}: ${i.stock} left; no refill level is set.`;
    default:
      return `${i.medicineName}: stock is not recorded.`;
  }
}

function describe(results: ToolResults): string {
  const lines: string[] = [];
  for (const r of results) {
    const res = r.response as Record<string, any>;
    if (res.error) {
      lines.push('I could not read that information right now.');
    } else if (r.name === 'get_my_medicines') {
      const meds = (res.medicines ?? []) as Array<Record<string, any>>;
      lines.push(
        meds.length === 0
          ? 'There are no active medicines saved yet.'
          : `Saved medicines: ${meds.map((m) => `${m.name} ${m.dosage} at ${(m.prescribedTimes ?? []).join(', ')}`).join('; ')}.`,
      );
    } else if (r.name === 'get_today_schedule') {
      const doses = (res.doses ?? []) as Array<Record<string, any>>;
      lines.push(
        doses.length === 0
          ? 'There are no doses scheduled today.'
          : `Today: ${doses.map((d) => `${d.time} ${d.medicineName} — ${String(d.status).toLowerCase().replace('_', ' ')}`).join('; ')}.`,
      );
    } else if (r.name === 'get_adherence_summary') {
      const c = res.detail ?? {};
      lines.push(
        `${res.period === 'last_7_days' ? 'Last 7 days' : 'Today'}: taken ${c.taken ?? 0}, skipped ${c.skipped ?? 0}, ` +
          `recorded missed ${c.recordedMissed ?? 0}, not yet confirmed ${c.unconfirmed ?? 0}, upcoming ${c.upcoming ?? 0}.`,
      );
    } else if (r.name === 'get_refill_status') {
      const items = (res.items ?? []) as Array<Record<string, any>>;
      lines.push(
        items.length === 0
          ? 'There are no active medicines to check.'
          : items.map(describeRefill).join(' '),
      );
    } else if (r.name === 'propose_reminder_plan') {
      lines.push(
        res.created
          ? 'I prepared a draft reminder plan using your saved times. Please review it and tap Approve if it looks right.'
          : 'I could not prepare a reminder draft because the saved times are missing.',
      );
    }
  }
  return `${lines.join(' ')} Please confirm any changes with your doctor or pharmacist.`;
}

export class DemoLlmClient implements LlmClient {
  readonly name = 'demo';

  async generate(request: LlmRequest): Promise<LlmTurn> {
    const { messages } = request;
    const last = messages[messages.length - 1];
    const text = lastUserText(messages);

    if (!last || last.role === 'user') {
      return { text: '', toolCalls: [pickTool(text)], blocked: false };
    }
    if (last.role === 'tool') {
      const wantsReminders = /remind|alarm|notif|set up|setup/.test(text);
      const meds = last.results.find((r) => r.name === 'get_my_medicines')?.response.medicines as
        Array<{ medicineId: string }> | undefined;
      if (wantsReminders && meds && meds.length > 0) {
        return {
          text: '',
          toolCalls: [
            { name: 'propose_reminder_plan', args: { medicineIds: meds.map((m) => m.medicineId) } },
          ],
          blocked: false,
        };
      }
      return { text: describe(last.results), toolCalls: [], blocked: false };
    }
    return { text: 'How can I help with your medicines?', toolCalls: [], blocked: false };
  }
}
