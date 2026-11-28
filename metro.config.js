const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// The app never imports the backend. Without this, Metro also crawls and watches server/
// (its own node_modules, Firebase emulator files, logs) and the big .zip files, which on
// Windows ends in "EMFILE: too many open files".
const escape = (p) => p.replace(/[/\\]/g, '[/\\\\]').replace(/\./g, '\\.');
const root = escape(path.resolve(__dirname));
config.resolver.blockList = [
  new RegExp(`^${root}[/\\\\]server[/\\\\].*`),
  new RegExp(`^${root}[/\\\\]docs[/\\\\].*`),
  new RegExp(`^${root}[/\\\\]\\.git[/\\\\].*`),
  /.*\.zip$/,
  /.*-debug\.log$/,
];

// Fewer parallel workers = fewer files open at the same time (Windows limit).
config.maxWorkers = 2;

module.exports = withNativeWind(config, { input: './src/global.css' });
