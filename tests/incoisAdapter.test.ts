import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { AP_COASTAL_SCENARIOS } from '../src/data/apCoastalData.ts';
import {
  createIncoisAdapter,
  normalizeIncoisData,
  validateAdvisoryContract,
  type IncoisFeedPayload,
} from '../server/incoisAdapter.ts';

const SAMPLE_FEED: IncoisFeedPayload = {
  pfz: [
    {
      applicable_date: '2026-12-28 04:00 – 16:00 IST',
      landing_id: 'AP-VSK-01',
      landing_centre: 'Visakhapatnam Fishing Harbour',
      zone_name: 'Rushikonda Offshore Ridge',
      latitude: 17.8123,
      longitude: 83.4891,
      direction: 'NE',
      bearing_deg: 56,
      species: ['Mackerel (Bangada)', 'Seer Fish'],
    },
  ],
  osf: {
    significant_wave_height_m: 1.1,
    wind_speed_ms: 4.2,
    swell_height_m: 0.7,
    sst_c: 28.6,
    cyclone_alert: false,
  },
};

describe('INCOIS advisory schema and adapter', () => {
  it('defines all required fields and enums in contracts/advisory-schema.json', () => {
    const schemaPath = path.resolve(process.cwd(), 'contracts/advisory-schema.json');
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(schema.required, [
      'verdict',
      'harbor',
      'validWindow',
      'zone',
      'oceanState',
      'fuel',
      'summary',
      'language',
      'dataSource',
      'generatedAt',
    ]);
    assert.deepEqual(schema.properties.verdict.enum, ['GO', 'CAUTION', 'STAY']);
    assert.deepEqual(schema.properties.dataSource.enum, ['live', 'cached', 'mock']);
    assert.deepEqual(schema.properties.fuel.properties.labelType.enum, [
      'fuelEstimate',
      'fuelSaved',
    ]);
  });

  it('normalizes INCOIS PFZ and OSF fields into a valid advisory contract', () => {
    const vizag = AP_COASTAL_SCENARIOS[0];
    const contract = normalizeIncoisData(SAMPLE_FEED, vizag, {
      language: 'te',
      dataSource: 'live',
      now: new Date('2026-12-28T03:00:00.000Z'),
    });

    const check = validateAdvisoryContract(contract);
    assert.equal(check.valid, true, check.errors.join('; '));
    assert.equal(contract.verdict, 'GO');
    assert.equal(contract.language, 'te');
    assert.equal(contract.dataSource, 'live');
    assert.equal(contract.zone.name, 'Rushikonda Offshore Ridge');
    assert.equal(contract.zone.direction, 'NE');
    assert.equal(contract.zone.bearingDeg, 56);
    assert.equal(contract.oceanState.waveHeightM, 1.1);
    assert.equal(contract.oceanState.windSpeedMs, 4.2);
    assert.equal(contract.oceanState.swellHeightM, 0.7);
    assert.equal(contract.oceanState.sstC, 28.6);
    assert.equal(contract.fuel.ratePerLiterInr, 104.11);
    assert.equal(contract.fuel.labelType, 'fuelEstimate');
  });

  it('falls back to AP mock with dataSource="mock" when INCOIS_FEED_URL is missing', async () => {
    const prev = process.env.INCOIS_FEED_URL;
    delete process.env.INCOIS_FEED_URL;
    try {
      const adapter = createIncoisAdapter({ feedUrl: '' });
      const advisory = await adapter.fetchAdvisory('machilipatnam-stay', { language: 'en' });
      const check = validateAdvisoryContract(advisory);
      assert.equal(check.valid, true, check.errors.join('; '));
      assert.equal(advisory.dataSource, 'mock');
      assert.equal(advisory.verdict, 'STAY');
      assert.equal(advisory.fuel.labelType, 'fuelSaved');
    } finally {
      if (prev !== undefined) process.env.INCOIS_FEED_URL = prev;
    }
  });

  it('falls back to mock on network error, HTTP 500, timeout, and malformed JSON', async () => {
    const scenarios = [
      async () => {
        throw new Error('ECONNREFUSED');
      },
      async () => new Response('Server Error', { status: 500 }),
      async () => new Response('{not valid json', { status: 200 }),
      async () =>
        new Response(JSON.stringify({ pfz: {}, osf: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ];

    for (const fetchImpl of scenarios) {
      const adapter = createIncoisAdapter({
        feedUrl: 'https://example.invalid/incois',
        fetchImpl: fetchImpl as typeof fetch,
      });
      const advisory = await adapter.fetchAdvisory('kakinada-caution', { language: 'hi' });
      const check = validateAdvisoryContract(advisory);
      assert.equal(check.valid, true, check.errors.join('; '));
      assert.equal(advisory.dataSource, 'mock');
      assert.equal(advisory.verdict, 'CAUTION');
      assert.equal(advisory.language, 'hi');
    }

    // Timeout case
    const timeoutAdapter = createIncoisAdapter({
      feedUrl: 'https://example.invalid/slow',
      timeoutMs: 25,
      fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }) as typeof fetch,
    });
    const timedOut = await timeoutAdapter.fetchAdvisory('vizag-go');
    assert.equal(timedOut.dataSource, 'mock');
    assert.equal(validateAdvisoryContract(timedOut).valid, true);
  });

  it('serves last live advisory with dataSource="cached" when a subsequent fetch fails', async () => {
    let shouldFail = false;
    const adapter = createIncoisAdapter({
      feedUrl: 'https://example.invalid/incois',
      fetchImpl: (async () => {
        if (shouldFail) {
          throw new Error('Network unreachable');
        }
        return new Response(JSON.stringify(SAMPLE_FEED), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch,
    });

    const live = await adapter.fetchAdvisory('vizag-go', { language: 'en' });
    assert.equal(live.dataSource, 'live');
    assert.equal(live.zone.name, 'Rushikonda Offshore Ridge');

    shouldFail = true;
    const cached = await adapter.fetchAdvisory('vizag-go', { language: 'ta' });
    assert.equal(cached.dataSource, 'cached');
    assert.equal(cached.zone.name, 'Rushikonda Offshore Ridge');
    assert.equal(cached.language, 'ta');
    assert.equal(validateAdvisoryContract(cached).valid, true);
  });
});
