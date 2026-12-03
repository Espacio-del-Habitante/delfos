import assert from 'node:assert/strict';

const FEATURES = {
  delfosSync: false,
};

function featureEnabled(flag) {
  return FEATURES[flag] === true;
}

assert.equal(featureEnabled('delfosSync'), false);
assert.equal(FEATURES.delfosSync, false);

console.log('featureFlags.check ok');
