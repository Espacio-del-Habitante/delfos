const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);
const previous = config.resolver.resolveRequest;

// Android nombra los recursos sin extensión: un PNG y un WebP con el mismo nombre chocan.
// Android 7 o posterior (minSdk 24) admite WebP; la web conserva su alternativa PNG.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  let name = moduleName;
  if (
    platform === 'android' &&
    moduleName.startsWith('.') &&
    /assets\/(3d\/.*|brand\/.*)\.png$/.test(moduleName)
  ) {
    const webp = moduleName.replace(/\.png$/, '.webp');
    if (fs.existsSync(path.resolve(path.dirname(context.originModulePath), webp))) name = webp;
  }
  return (previous || context.resolveRequest)(context, name, platform);
};

module.exports = config;
