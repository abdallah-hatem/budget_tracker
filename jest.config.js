// Pin the timezone for every test worker (set here, in the parent process,
// before any worker or Date exists — setting it inside a test file is too
// late). Africa/Cairo is the app's home zone and is AHEAD of UTC, so tests
// that bucket by local midnight really prove local (not UTC) bucketing.
process.env.TZ = 'Africa/Cairo';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest-setup.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|nativewind|react-native-css-interop|react-native-reanimated|expo-speech-recognition|@jamsch/.*))',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
};
