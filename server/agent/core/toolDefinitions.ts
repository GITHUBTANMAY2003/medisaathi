/**
 * Core AI Engine — the function declarations sent to Gemini.
 *
 * Derived from the registry so the model can only be offered tools that exist and are allowlisted.
 * No declaration has a patient or user parameter: the server injects the patient from AuthContext.
 */
import type { LlmToolDeclaration } from './geminiClient';
import { registeredTools } from './toolRegistry';

export const TOOL_DECLARATIONS: readonly LlmToolDeclaration[] = Object.freeze(
  registeredTools().map((tool) => tool.declaration),
);

export const TOOL_NAMES: readonly string[] = Object.freeze(TOOL_DECLARATIONS.map((d) => d.name));

export const READ_ONLY_TOOL_NAMES: readonly string[] = Object.freeze(
  registeredTools()
    .filter((tool) => tool.kind === 'read')
    .map((tool) => tool.declaration.name),
);
