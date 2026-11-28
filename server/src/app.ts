import cors from 'cors';
import express, { type Express } from 'express';

import type { AgentModuleOptions } from '../agent/index';
import { errorHandler, notFoundHandler } from './errors';
import { createAgentRouter } from './routes/agentRoutes';
import { authRouter } from './routes/authRoutes';
import { caregiverRouter } from './routes/caregiverRoutes';
import { medicineRouter } from './routes/medicineRoutes';

export interface AppOptions {
  /** Tests only: replace parts of the AI agent (LLM, data source, auth). */
  agent?: AgentModuleOptions;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  // Outside production, any localhost / 127.0.0.1 / LAN-IP origin (Expo web on any port) is also allowed,
  // so the web app works whether it is opened as localhost:8081, 127.0.0.1:8081 or http://<LAN-IP>:8081.
  const devOrigin =
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;
  const allowDevOrigins = process.env.NODE_ENV !== 'production';
  if (origins.length > 0 || allowDevOrigins) {
    app.use(
      cors({
        origin: (origin, callback) => {
          if (!origin || origins.includes(origin) || (allowDevOrigins && devOrigin.test(origin))) {
            callback(null, true);
          } else {
            callback(null, false);
          }
        },
      }),
    );
  }

  // The AI agent is mounted BEFORE the global JSON parser on purpose: its router authenticates first
  // and then parses the body itself with a 16 KB limit and its own error format. If the global
  // 100 KB parser ran first, the agent's limit would silently never apply.
  // /api/agent is the documented path (agent INTEGRATION_NOTES §3); /agent keeps the old placeholder path working.
  app.use(['/api/agent', '/agent'], createAgentRouter(options.agent));

  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/auth', authRouter);
  app.use('/caregiver', caregiverRouter);
  app.use(medicineRouter); // /medicines, /dose-logs, /patients/:patientId/...

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
