import { describe, expect, it } from 'vitest';
import { calculateHaversineDistanceMeters } from './geo.js';

describe('Geofence Haversine Distance', () => {
  it('computes ~0 meters for identical coordinates and accurate meter distance for nearby points', () => {
    expect(calculateHaversineDistanceMeters(4.1559, 9.2632, 4.1559, 9.2632)).toBe(0);

    // ~111m per 0.001 deg latitude
    const distance = calculateHaversineDistanceMeters(4.1559, 9.2632, 4.1569, 9.2632);
    expect(distance).toBeGreaterThan(100);
    expect(distance).toBeLessThan(125);
  });
});
