/**
 * App-wide settings read from environment variables (see .env.example).
 * Use these instead of hardcoding URLs in components (handbook Part 3, section 4).
 */

/** Base URL of the Express backend, for example http://10.0.2.2:5000 on the Android emulator. */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL;
