/**
 * Core AI Engine — the single authorization rule for patient data and actions.
 *
 * A patient may act only on their own record. A caregiver may act only on patients with an
 * APPROVED link (AuthContext.linkedPatientIds). Used by chat, tools, propose, approve and reject.
 */
import type { AuthContext } from './agent.types';
import { AgentError } from './errors';

export function canActForPatient(auth: AuthContext, patientId: string): boolean {
  if (auth.role === 'patient') {
    return patientId === auth.userId;
  }
  return auth.linkedPatientIds.includes(patientId);
}

export function assertCanActForPatient(auth: AuthContext, patientId: string): void {
  if (!canActForPatient(auth, patientId)) {
    throw new AgentError('PATIENT_NOT_LINKED', 'caller is not authorized for this patient');
  }
}

/**
 * Picks the patient for a chat request. The requested id is only a selector: it must already be
 * inside the verified scope.
 */
export function resolvePatientId(auth: AuthContext, requestedPatientId?: string): string {
  if (auth.role === 'patient') {
    if (requestedPatientId !== undefined && requestedPatientId !== auth.userId) {
      throw new AgentError('PATIENT_NOT_LINKED', 'patient requested another patient');
    }
    return auth.userId;
  }

  if (requestedPatientId !== undefined) {
    assertCanActForPatient(auth, requestedPatientId);
    return requestedPatientId;
  }
  if (auth.linkedPatientIds.length === 1) {
    return auth.linkedPatientIds[0]!;
  }
  if (auth.linkedPatientIds.length === 0) {
    throw new AgentError('NO_LINKED_PATIENT', 'caregiver has no approved patient link');
  }
  throw new AgentError(
    'PATIENT_SELECTION_REQUIRED',
    'caregiver has several patients; patientId is required',
  );
}
