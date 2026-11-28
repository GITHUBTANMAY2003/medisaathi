/**
 * Static guard for the adapter boundary: tools and the Core AI Engine must reach data only through
 * adapters/agentContextService.ts. Fails if someone imports Firebase, mocks or fixtures into the core.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..');

function tsFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? tsFiles(join(dir, entry.name))
      : entry.name.endsWith('.ts')
        ? [join(dir, entry.name)]
        : [],
  );
}

const importsOf = (file: string) =>
  [...readFileSync(join(ROOT, file), 'utf8').matchAll(/(?:import|from)\s+['"]([^'"]+)['"]/g)].map(
    (m) => m[1]!,
  );

const FORBIDDEN = [
  /firebase/i,
  /firestore/i,
  /\/mock\//,
  /fixtures/,
  /react-native/,
  /src\/services/,
  /mockAgentAuth/,
];

describe('architecture: adapter-only data access', () => {
  for (const file of [...tsFiles('core'), ...tsFiles('domain')]) {
    it(`${file} has no Firebase / mock / frontend imports`, () => {
      for (const spec of importsOf(file)) {
        assert.ok(!FORBIDDEN.some((p) => p.test(spec)), `${file} imports ${spec}`);
      }
    });
  }

  it('no hardcoded synthetic patient/caregiver ids anywhere in core business logic', () => {
    for (const file of [...tsFiles('core'), ...tsFiles('domain')]) {
      assert.ok(!/mock-(patient|caregiver)-/.test(readFileSync(join(ROOT, file), 'utf8')), file);
    }
  });

  it('approval execution goes ONLY through executeApprovedReminderPlan(), called only by agentActionService', () => {
    const allSource = ['core', 'domain', 'controllers', 'routes', 'http', 'adapters'].flatMap(
      tsFiles,
    );
    const code = (f: string) =>
      readFileSync(join(ROOT, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
    const callers = allSource.filter((f) => /\.executeApprovedReminderPlan\(/.test(code(f)));
    assert.deepEqual(callers, [join('core', 'agentActionService.ts')]);
  });

  it('identity originates from req.user: the controller never reads headers or body identity', () => {
    const controller = readFileSync(join(ROOT, 'controllers', 'agentController.ts'), 'utf8');
    assert.ok(controller.includes('AuthContextSchema.safeParse(req.user)'));
    assert.ok(!/req\.(headers|get\(|header\()/.test(controller));
    assert.ok(!/body\.(userId|role|linkedPatientIds)/.test(controller));
  });

  it('action persistence is behind the repository interface (core never imports an implementation)', () => {
    for (const file of tsFiles('core')) {
      for (const spec of importsOf(file)) {
        assert.ok(!/inMemory/i.test(spec), `${file} imports ${spec}`);
      }
    }
    const service = readFileSync(join(ROOT, 'core', 'agentActionService.ts'), 'utf8');
    assert.match(
      service,
      /import type \{ AgentActionRepository \} from '\.\.\/persistence\/agentActionRepository'/,
    );
  });

  it('mock authentication is only wired as a fallback and refuses production', () => {
    const routes = readFileSync(join(ROOT, 'routes', 'agentRoutes.ts'), 'utf8');
    assert.match(routes, /deps\.authMiddleware\s*\?\?\s*createMockAgentAuth/);
    const auth = readFileSync(join(ROOT, 'adapters', 'mockAgentAuth.ts'), 'utf8');
    assert.match(auth, /NODE_ENV === 'production'/);
    assert.match(auth, /AGENT_AUTH_MODE !== 'mock'/);
  });

  it('tool files only use the adapter through deps (no adapter implementation imports)', () => {
    for (const file of tsFiles(join('core', 'tools'))) {
      const source = readFileSync(join(ROOT, file), 'utf8');
      assert.ok(!/mock-(patient|caregiver)-/.test(source), `${file} hardcodes a patient id`);
      for (const spec of importsOf(file)) {
        assert.ok(
          !spec.includes('adapters/') || spec.endsWith('adapters/agentContextService'),
          `${file} imports ${spec}`,
        );
      }
      assert.ok(
        !/args\.(userId|patientId|role)/.test(source),
        `${file} reads identity from model args`,
      );
    }
  });
});
