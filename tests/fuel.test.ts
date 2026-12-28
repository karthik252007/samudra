import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AP_COASTAL_SCENARIOS,
  estimateFuel,
  getFuelLabelType,
} from '../src/data/apCoastalData.ts';
import { UI_STRINGS } from '../src/lib/i18n.ts';
import { buildMockAdvisoryContract } from '../server/incoisAdapter.ts';

describe('Round-trip fuel estimation and STAY fuelSaved labeling', () => {
  it('uses ₹104.11/L diesel rate across all Andhra Pradesh pilot scenarios', () => {
    for (const scenario of AP_COASTAL_SCENARIOS) {
      assert.equal(scenario.boat.dieselPriceInrPerLiter, 104.11);
    }
  });

  it('computes round-trip fuel at ₹104.11/L with sea-state multipliers (1.0x, 1.2x, 1.45x)', () => {
    const boat = AP_COASTAL_SCENARIOS[0].boat; // 16 km/h, 7.5 L/h, ₹104.11/L

    const calm = estimateFuel(20, 0.9, boat);
    assert.equal(calm.roundTripKm, 40);
    assert.equal(calm.seaStateFactor, 1.0);
    // (40 / 16) * 1.0 * 7.5 * 1.15 = 21.5625 -> 21.6 L
    assert.equal(calm.liters, 21.6);
    assert.equal(calm.estimatedCostInr, Math.round(calm.liters * 104.11));

    const choppy = estimateFuel(20, 2.1, boat);
    assert.equal(choppy.seaStateFactor, 1.2);
    assert.ok(choppy.liters > calm.liters);
    assert.equal(choppy.estimatedCostInr, Math.round(choppy.liters * 104.11));

    const storm = estimateFuel(20, 3.8, boat);
    assert.equal(storm.seaStateFactor, 1.45);
    assert.ok(storm.liters > choppy.liters);
    assert.equal(storm.estimatedCostInr, Math.round(storm.liters * 104.11));
  });

  it('labels STAY cards as fuelSaved and GO/CAUTION cards as fuelEstimate', () => {
    assert.equal(getFuelLabelType('GO'), 'fuelEstimate');
    assert.equal(getFuelLabelType('CAUTION'), 'fuelEstimate');
    assert.equal(getFuelLabelType('STAY'), 'fuelSaved');

    const stayScenario = AP_COASTAL_SCENARIOS.find((s) => s.id === 'machilipatnam-stay')!;
    const stayContract = buildMockAdvisoryContract(stayScenario);
    assert.equal(stayContract.verdict, 'STAY');
    assert.equal(stayContract.fuel.labelType, 'fuelSaved');
    assert.equal(stayContract.fuel.ratePerLiterInr, 104.11);
    assert.equal(
      stayContract.fuel.costInr,
      Math.round(stayContract.fuel.liters * 104.11)
    );

    const goScenario = AP_COASTAL_SCENARIOS.find((s) => s.id === 'vizag-go')!;
    const goContract = buildMockAdvisoryContract(goScenario);
    assert.equal(goContract.verdict, 'GO');
    assert.equal(goContract.fuel.labelType, 'fuelEstimate');
  });

  it('defines distinct fuelSaved and fuelEstimate labels in all 5 languages without stray English sample tags', () => {
    const langs = ['en', 'te', 'ta', 'ml', 'hi'] as const;
    for (const lang of langs) {
      const s = UI_STRINGS[lang];
      assert.ok(s.fuelSavedAshore.trim().length > 0, `${lang} missing fuelSavedAshore`);
      assert.ok(s.fuelEstimate.trim().length > 0, `${lang} missing fuelEstimate`);
      assert.notEqual(
        s.fuelSavedAshore,
        s.fuelEstimate,
        `${lang} fuelSavedAshore must differ from fuelEstimate`
      );
      if (lang !== 'en') {
        assert.ok(
          !s.sampleMackerel.includes('(Mackerel)'),
          `${lang} sampleMackerel still has English parenthetical`
        );
        assert.ok(
          !s.sampleSeer.includes('(Seer Fish)'),
          `${lang} sampleSeer still has English parenthetical`
        );
      }
    }
  });
});
