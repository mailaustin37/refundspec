// Run after capture.cjs --print. Keep the same field selection in the test and the export.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');

const dir = process.argv[2];
const fixture = JSON.parse(fs.readFileSync(path.join(dir, 'requests.json'), 'utf8'));
assert.deepEqual(fixture, require('./cases.json'));

function transfer({ method, route, charge, amount, reverse_transfer }) {
  return { method, route, charge, amount, reverse_transfer };
}

function transferAndFee(facts) {
  return { ...transfer(facts), refund_application_fee: facts.refund_application_fee };
}

function snapshot(view, file) {
  const fields = Object.keys(view(fixture.cases[0].facts)).sort();
  const candidates = [...fixture.observe, ...fixture.candidates].filter(k => !fields.includes(k));
  for (const row of fixture.cases) {
    // This adapter models direct field equality, with no computed or optional keys.
    assert.deepEqual(view(row.facts), Object.fromEntries(fields.map(k => [k, row.facts[k]])));
  }
  fs.writeFileSync(path.join(dir, file), JSON.stringify({ ...fixture, observe: fields, candidates }, null, 2) + '\n');
}

const [defaults, explicit, keepFee, returnFee] = fixture.cases.map(row => row.facts);
assert.deepEqual(transferAndFee(defaults), transferAndFee(explicit));
assert.deepEqual(transfer(keepFee), transfer(returnFee));
assert.ok(!isDeepStrictEqual(transferAndFee(keepFee), transferAndFee(returnFee)));
snapshot(transfer, 'transfer.json');
snapshot(transferAndFee, 'transfer-and-fee.json');
console.log('Four offline Stripe requests. The transfer check alone accepts both fee decisions.');
