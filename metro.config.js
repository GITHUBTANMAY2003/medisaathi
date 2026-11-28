const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// server/ is the backend: a separate Node package with its own node_modules. Metro must never
// crawl or bundle it (it ran out of memory doing so). metro-config's exclusionList is not exported
// in this SDK, so block the folder with a RegExp on its absolute path. Escaping every special
// character also covers Windows paths (backslashes, drive letter colon).
const SERVER_DIR = path.resolve(__dirname, 'server');
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const serverBlock = new RegExp(
  `^${escapeRegExp(SERVER_DIR)}(?:[\\\\/].*)?$`,
  // Windows paths are case-insensitive (c:\ vs C:\).
  process.platform === 'win32' ? 'i' : '',
);

const existingBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlockList)
    ? existingBlockList
    : existingBlockList
      ? [existingBlockList]
      : []),
  serverBlock,
];

// Keep server/ out of the folders Metro watches.
config.watchFolders = (config.watchFolders ?? []).filter(
  (folder) => !serverBlock.test(path.resolve(folder)),
);

module.exports = withNativeWind(config, { input: './src/global.css' });
