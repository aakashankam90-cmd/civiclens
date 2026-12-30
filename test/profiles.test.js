import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, getProfile, signIn, signOut } from '../js/profiles.js';
test('demo profiles can be selected and signed out', () => {
  assert.equal(PROFILES.length, 3);
  signIn('coordinator');
  assert.equal(getProfile().name, 'Ward Coordinator');
  assert.throws(() => signIn('unknown'));
  signOut();
  assert.equal(getProfile(), null);
});
