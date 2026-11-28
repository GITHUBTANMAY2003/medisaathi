import 'dotenv/config';

import { createApp } from './app';

const port = Number(process.env.PORT ?? 5000);

createApp().listen(port, () => {
  console.log(`MediSaathi backend listening on http://localhost:${port}`);
  const authEmu = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const fsEmu = process.env.FIRESTORE_EMULATOR_HOST;
  console.log(
    authEmu || fsEmu
      ? `Using Firebase emulators: auth=${authEmu ?? 'NOT SET'} firestore=${fsEmu ?? 'NOT SET'} project=${process.env.FIREBASE_PROJECT_ID ?? 'demo-medisaathi'}`
      : `Using real Firebase project: ${process.env.FIREBASE_PROJECT_ID ?? 'NOT SET'}`,
  );
});
