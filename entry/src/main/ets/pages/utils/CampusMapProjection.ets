export interface CampusMapPosition {
  x: number;
  y: number;
  inside: boolean;
}

interface ImagePoint {
  x: number;
  y: number;
}

// WGS84 -> Web Mercator -> the current 5560 x 6770 campus image.
// Derived from georeferenced imagery, not the charging API's displaced coordinates.
// Sources, independent checks and limitations: docs/map-georeference.md.
const RADIUS: number = 6378137;
const REFERENCE_LATITUDE: number = 30.753;
const REFERENCE_LONGITUDE: number = 103.928;
const IMAGE_WIDTH: number = 5560;
const IMAGE_HEIGHT: number = 6770;
const MERCATOR_TO_X_EAST: number = 2.3220282910224426;
const MERCATOR_TO_X_NORTH: number = -0.0026540586548363847;
const MERCATOR_TO_Y_EAST: number = 0.005647393473842388;
const MERCATOR_TO_Y_NORTH: number = -2.3112911957279327;
const REFERENCE_X: number = 2638.4556873269835;
const REFERENCE_Y: number = 3188.2875257937385;

// The satellite footprint is cropped diagonally; the gray title/legend is not map coverage.
const COVERAGE: ImagePoint[] = [
  { x: 2834, y: 174 }, { x: 0, y: 3835 }, { x: 0, y: 4129 },
  { x: 671, y: 4724 }, { x: 1424, y: 5312 }, { x: 4549, y: 6620 },
  { x: 4672, y: 5884 }, { x: 4866, y: 5159 }, { x: 5094, y: 4506 },
  { x: 5422, y: 3852 }, { x: 5485, y: 3594 }, { x: 5495, y: 3074 },
  { x: 5421, y: 2778 }, { x: 5304, y: 2536 }, { x: 4580, y: 1685 }
];

export class CampusMapProjection {
  private static valid(latitude: number, longitude: number): boolean {
    return Number.isFinite(latitude) && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 85.0511287798 && Math.abs(longitude) <= 180;
  }

  private static northing(latitude: number): number {
    return RADIUS * Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360));
  }

  private static covered(x: number, y: number): boolean {
    let inside = false;
    for (let i = 0, j = COVERAGE.length - 1; i < COVERAGE.length; j = i++) {
      const a = COVERAGE[i];
      const b = COVERAGE[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) {
        inside = !inside;
      }
    }
    return inside;
  }

  static project(latitude: number, longitude: number): CampusMapPosition | undefined {
    if (!CampusMapProjection.valid(latitude, longitude)) return undefined;
    const east = RADIUS * (longitude - REFERENCE_LONGITUDE) * Math.PI / 180;
    const north = CampusMapProjection.northing(latitude) - CampusMapProjection.northing(REFERENCE_LATITUDE);
    const x = REFERENCE_X + MERCATOR_TO_X_EAST * east + MERCATOR_TO_X_NORTH * north;
    const y = REFERENCE_Y + MERCATOR_TO_Y_EAST * east + MERCATOR_TO_Y_NORTH * north;
    // Intentionally do not clamp: an off-map device must not appear at an invented edge position.
    return { x: x / IMAGE_WIDTH, y: y / IMAGE_HEIGHT, inside: CampusMapProjection.covered(x, y) };
  }

  // Input: clockwise degrees from geographic north. Output: clockwise rotation of an up-pointing icon.
  static headingRotation(latitude: number, longitude: number, heading: number): number | undefined {
    if (!CampusMapProjection.valid(latitude, longitude) || !Number.isFinite(heading)) return undefined;
    const radians = heading * Math.PI / 180;
    const east = Math.sin(radians);
    const north = Math.cos(radians);
    const dx = MERCATOR_TO_X_EAST * east + MERCATOR_TO_X_NORTH * north;
    const dy = MERCATOR_TO_Y_EAST * east + MERCATOR_TO_Y_NORTH * north;
    return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  }

  // Conservative circle radius in ORIGINAL IMAGE pixels, before contain fitting and user zoom.
  // 2.323446... is the largest singular value of the Mercator-to-image affine matrix.
  static accuracyRadius(accuracyMeters: number, latitude: number = REFERENCE_LATITUDE): number {
    if (!Number.isFinite(accuracyMeters) || accuracyMeters <= 0 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 85.0511287798) return 0;
    return accuracyMeters * 2.323446229389574 / Math.cos(latitude * Math.PI / 180);
  }
}
