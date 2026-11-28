/**
 * STANDALONE DEV SERVER — for cURL/Postman testing of the agent module only.
 * Not the MediSaathi backend: Member 4's server mounts createAgentModule().router instead.
 *
 *   cd server/agent && npm run dev      (reads server/agent/.env if present)
 */
import express from 'express';

import { AgentConfigError } from '../core/errors';
import { createAgentModule } from '../index';

try {
  const agent = createAgentModule();
  const purgeTimer = setInterval(() => {
    const now = new Date();
    void agent.actionRepository.purgeExpired(now);
    void agent.conversationStore.purgeExpired(now);
  }, 60_000);
  purgeTimer.unref();

  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, llm: agent.llm.name, authMode: agent.env.AGENT_AUTH_MODE });
  });
  app.use('/api/agent', agent.router);

  app.listen(agent.env.PORT, () => {
    console.log(
      `[agent] dev server on http://localhost:${agent.env.PORT}/api/agent ` +
        `(llm=${agent.llm.name}, auth=${agent.env.AGENT_AUTH_MODE}, tz=${agent.env.AGENT_DEFAULT_TIMEZONE})`,
    );
  });
} catch (error) {
  if (error instanceof AgentConfigError) {
    console.error(`[agent] refusing to start: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
