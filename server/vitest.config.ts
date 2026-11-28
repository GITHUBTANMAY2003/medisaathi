import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The shared types live in ../src; use the backend tsconfig for them too so the root Expo tsconfig is not needed here.
  tsconfig: './tsconfig.json',
  test: {
    include: ['tests/**/*.test.ts'],
    // All tests share one Firestore/Auth emulator, so run files one at a time.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
