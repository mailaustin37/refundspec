// Synthetic request recorder. All SDK responses and identifiers stay in memory.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

if (Number(process.versions.node.split('.')[0]) < 26 ||
    !process.permission || process.permission.has('net')) {
  throw new Error('Run npm test under Node 26 or newer with network access disabled.');
}
const Stripe = require('stripe');
const recorded = [];
const client = {
  getClientName: () => 'local-receipt',
  async makeRequest(_host, _port, route, method, _headers, data) {
    assert.equal(method, 'POST');
    assert.equal(route, '/v1/refunds');
    const fields = new URLSearchParams(data);
    const flag = key => {
      const value = fields.get(key);
      assert.ok([null, 'true', 'false'].includes(value));
      assert.ok(fields.getAll(key).length <= 1);
      return value === 'true';
    };
    recorded.push({
      method, route,
      charge: fields.get('charge'),
      amount: Number(fields.get('amount')),
      reverse_transfer: flag('reverse_transfer'),
      refund_application_fee: flag('refund_application_fee'),
    });
    return {
      getStatusCode: () => 200,
      getHeaders: () => ({}),
      getRawResponse: () => ({}),
      toJSON: async () => ({object: 'refund', id: 're_fixture', status: 'pending'}),
    };
  },
};

const stripe = new Stripe('offline_fixture', {
  host: 'offline.invalid', httpClient: client, maxNetworkRetries: 0, telemetry: false,
});

// Each expected outcome describes a business instruction, before seeing the wire format.
const scenarios = [
  ['defaults', 'platform_covers_refund', {}],
  ['explicit-defaults', 'platform_covers_refund',
    {reverse_transfer: false, refund_application_fee: false}],
  ['reversal', 'reverse_transfer_keep_fee', {reverse_transfer: true}],
  ['reversal-and-fee', 'reverse_transfer_return_fee',
    {reverse_transfer: true, refund_application_fee: true}],
];
const expectedFlags = {
  platform_covers_refund: [false, false],
  reverse_transfer_keep_fee: [true, false],
  reverse_transfer_return_fee: [true, true],
};

async function main() {
  const cases = [];
  for (const [id, outcome, options] of scenarios) {
    await stripe.refunds.create({charge: 'ch_fixture', amount: 2500, ...options});
    assert.equal(recorded.length, cases.length + 1);
    const facts = recorded.at(-1);
    assert.equal(facts.charge, 'ch_fixture');
    assert.equal(facts.amount, 2500);
    assert.deepEqual([facts.reverse_transfer, facts.refund_application_fee], expectedFlags[outcome]);
    cases.push({id, outcome, facts});
  }
  const data = {
    version: 1, kind: 'cases',
    observe: ['method', 'route', 'charge', 'amount'],
    candidates: ['reverse_transfer', 'refund_application_fee'],
    cases,
  };
  if (process.argv.includes('--print')) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  assert.deepEqual(data, JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8')));
  console.log('Four SDK requests matched the fixture. No network access.');
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
