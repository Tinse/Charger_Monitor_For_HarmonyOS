const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const file = path.join(__dirname, '../entry/src/main/ets/pages/utils/CampusMapProjection.ets');
const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;
const state = { exports: {} };
new vm.Script(source, { filename: file }).runInNewContext({ module: state, exports: state.exports });
const P = state.exports.CampusMapProjection;
function pixels(lat, lon) { const p = P.project(lat, lon); return { x: p.x * 5560, y: p.y * 6770, inside: p.inside }; }
// Independent OSM WGS84 geometry centers and manually observed image centers, not affine input pairs.
for (const [name, lat, lon, x, y] of [
  ['southern football field', 30.74617885, 103.9292481, 2965, 5230],
  ['eastern football field', 30.7512572, 103.9342822, 4260, 3710],
  ['Time Square', 30.7519165, 103.9274561, 2505, 3510]
]) {
  const p = pixels(lat, lon);
  assert.equal(p.inside, true, name);
  assert.ok(Math.hypot(p.x - x, p.y - y) < 20, `${name} must agree within 20 image pixels`);
}
// The two charging areas are hundreds of meters apart and must not use the charging API coordinates.
const street = pixels(30.760405194, 103.927772098);
const main = pixels(30.749604952, 103.926852465);
assert.ok(Math.hypot(street.x - 2577, street.y - 971) < .1);
assert.ok(Math.hypot(main.x - 2343, main.y - 4204) < .1);
assert.ok(street.inside && main.inside);
const outside = P.project(31, 104);
assert.equal(outside.inside, false);
assert.ok(outside.x > 1 && outside.y < 0, 'outside coordinates remain outside, never clamped to the image edge');
// Northwest gray title area is inside the rectangular image but outside the actual satellite crop.
const legend = P.project(30.761, 103.921);
assert.ok(legend.x > 0 && legend.x < 1 && legend.y > 0 && legend.y < 1);
assert.equal(legend.inside, false);
for (const [lat, lon] of [[NaN, 103], [30, Infinity], [91, 103], [30, -181], [-90, 0]]) {
  assert.equal(P.project(lat, lon), undefined);
}
function angleDifference(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }
// A projected small movement in each cardinal direction must agree with the icon orientation.
const lat = 30.753, lon = 103.928, center = pixels(lat, lon);
for (const [heading, dlat, dlon] of [[0, .0001, 0], [90, 0, .0001], [180, -.0001, 0], [270, 0, -.0001]]) {
  const q = pixels(lat + dlat, lon + dlon);
  const angle = (Math.atan2(q.x - center.x, center.y - q.y) * 180 / Math.PI + 360) % 360;
  assert.ok(angleDifference(P.headingRotation(lat, lon, heading), angle) < .001);
}
assert.ok(angleDifference(P.headingRotation(lat, lon, 359), P.headingRotation(lat, lon, -1)) < 1e-8);
assert.equal(P.headingRotation(lat, lon, NaN), undefined);
assert.ok(P.accuracyRadius(10) > 27 && P.accuracyRadius(10) < 28);
assert.ok(Math.abs(P.accuracyRadius(20) - P.accuracyRadius(10) * 2) < 1e-8);
assert.equal(P.accuracyRadius(-1), 0); assert.equal(P.accuracyRadius(Infinity), 0);
console.log('PASS map projection: independent WGS84 landmarks, both charging areas, actual map footprint, unclamped outside positions, invalid fixes, heading alignment and accuracy scale');
