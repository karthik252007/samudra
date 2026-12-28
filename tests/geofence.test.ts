import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AP_COASTAL_SCENARIOS,
  AP_MARITIME_BOUNDARY,
  checkBoundaryStatus,
} from '../src/data/apCoastalData.ts';

describe('Maritime-boundary geofence (checkBoundaryStatus)', () => {
  it('classifies all three pilot harbor starting positions inside the SAFE corridor', () => {
    for (const scenario of AP_COASTAL_SCENARIOS) {
      const { lat, lon } = scenario.boat.currentGps;
      const result = checkBoundaryStatus(lat, lon);
      assert.equal(result.status, 'SAFE', `${scenario.id} harbor should start SAFE`);
      assert.ok(lon < result.boundaryLonAtLat, `${scenario.id} should be west of boundary`);
      assert.ok(result.distanceKm > 6, `${scenario.id} should have >6 km margin to boundary`);
      assert.ok(result.distanceNm > 0, `${scenario.id} distanceNm should be positive`);
    }
  });

  it('triggers APPROACHING within 6 km west of the boundary line', () => {
    // At lat 17.52, boundary vertex longitude is 83.62
    const approaching = checkBoundaryStatus(17.52, 83.59);
    assert.equal(approaching.status, 'APPROACHING');
    assert.ok(approaching.distanceKm > 0 && approaching.distanceKm <= 6);
  });

  it('detects CROSSED status east of the interpolated boundary with positive distances', () => {
    // Midpoint between (17.15, 83.02) and (16.82, 82.68) is approx (16.985, 82.85)
    const crossed = checkBoundaryStatus(16.985, 82.95);
    assert.equal(crossed.status, 'CROSSED');
    assert.ok(82.95 > crossed.boundaryLonAtLat);
    assert.ok(crossed.distanceKm > 0);
    assert.ok(crossed.distanceNm > 0);
  });

  it('clamps boundary longitude cleanly north and south of polyline endpoints', () => {
    const north = AP_MARITIME_BOUNDARY[0];
    const south = AP_MARITIME_BOUNDARY[AP_MARITIME_BOUNDARY.length - 1];

    const aboveNorth = checkBoundaryStatus(north[0] + 0.5, north[1] - 0.2);
    assert.equal(aboveNorth.boundaryLonAtLat, north[1]);
    assert.equal(aboveNorth.status, 'SAFE');

    const belowSouth = checkBoundaryStatus(south[0] - 0.5, south[1] + 0.15);
    assert.equal(belowSouth.boundaryLonAtLat, south[1]);
    assert.equal(belowSouth.status, 'CROSSED');
  });
});
