const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(root, relative);
  if (loaded.has(filename)) return loaded.get(filename);
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  loaded.set(filename, module.exports);
  const localRequire = name => load(path.relative(root, path.resolve(path.dirname(filename), name + '.ets')));
  new vm.Script(output, { filename }).runInNewContext({ module, exports: module.exports, require: localRequire });
  return module.exports;
}
const base = 'entry/src/main/ets/pages/';
const { CampusMapLocations: locations } = load(base + 'utils/CampusMapLocations.ets');
const { PresetConfigs } = load(base + 'PresetConfigs.ets');
const presets = PresetConfigs.create();
const street = Object.values(presets.find(config => config.id === 'preset_street').stations);
const mainC = Object.values(presets.find(config => config.id === 'preset_main_c').stations);
const allIds = [...mainC, ...street];
assert.equal(street.length, 19);
assert.equal(mainC.length, 3);
assert.equal(new Set(allIds).size, 22, 'the two default configurations contain 22 distinct station IDs');

const points = allIds.map(id => {
  const point = locations.find(id);
  assert.ok(point, `default station ${id} must have a calibrated map location`);
  assert.equal(point.stationId, id, 'lookup cannot accidentally return a neighboring station');
  assert.ok(point.name.trim().length > 0, `station ${id} needs a map label`);
  for (const axis of ['x', 'y']) {
    assert.ok(Number.isFinite(point[axis]) && point[axis] > 0 && point[axis] < 1,
      `station ${id} ${axis} must be a normalized point inside the image`);
  }
  return point;
});
for (let i = 0; i < points.length; i++) {
  for (let j = i + 1; j < points.length; j++) {
    assert.ok(points[i].x !== points[j].x || points[i].y !== points[j].y,
      `stations ${points[i].stationId} and ${points[j].stationId} must not reuse the same point`);
  }
}
// This prevents the duplicated server GPS clusters from replacing the individually calibrated points.
assert.equal(new Set(street.map(id => `${locations.find(id).x}/${locations.find(id).y}`)).size, 19);
for (const id of [0, -1, Number.MAX_SAFE_INTEGER, NaN]) {
  assert.equal(locations.find(id), undefined, 'unknown IDs must not guess a location');
}

assert.equal(locations.isStreetConfig(street), true);
for (const id of street) assert.equal(locations.isStreetConfig([id]), true, 'a one-station street subset still focuses the street');
assert.equal(locations.isStreetConfig([street[0], street[9], street[18]]), true);
const renamedCopy = { name: '常用充电站', stations: Object.fromEntries(street.map((id, index) => [`别名${index}`, id])) };
assert.equal(locations.isStreetConfig(Object.values(renamedCopy.stations)), true, 'renamed copies are recognized by station IDs');
assert.equal(locations.isStreetConfig([]), false);
assert.equal(locations.isStreetConfig(mainC), false);
assert.equal(locations.isStreetConfig([street[0], mainC[0]]), false, 'mixed configurations must not be classified as street-only');
assert.equal(locations.isStreetConfig([street[0], Number.MAX_SAFE_INTEGER]), false);

const center = locations.streetCenter();
const streetPoints = street.map(id => locations.find(id));
for (const axis of ['x', 'y']) {
  const values = streetPoints.map(point => point[axis]);
  assert.ok(center[axis] >= Math.min(...values) && center[axis] <= Math.max(...values),
    `street default center ${axis} must fall within the calibrated street extent`);
}
// Every default station has four individual physical poles, each shared by two outlets.
for (const id of allIds) {
  const located = [];
  for (let serial = 1; serial <= 8; serial++) {
    const point = locations.findOutlet(id, serial);
    assert.ok(point, `station ${id} outlet ${serial} needs a physical pole`);
    assert.equal(point.stationId, id);
    assert.equal(point.name, locations.find(id).name);
    assert.ok(Number.isFinite(point.x) && point.x > 0 && point.x < 1);
    assert.ok(Number.isFinite(point.y) && point.y > 0 && point.y < 1);
    located.push(`${point.x}/${point.y}`);
  }
  for (let serial = 0; serial < 8; serial += 2) assert.equal(located[serial], located[serial + 1]);
  assert.equal(new Set(located).size, 4, `station ${id} must have four distinct poles`);
  for (const invalid of [0, 9, -1, 1.5, NaN, Infinity]) assert.equal(locations.findOutlet(id, invalid), undefined);
}
assert.equal(locations.findOutlet(Number.MAX_SAFE_INTEGER, 1), undefined);
// Anchors are read independently from the image's white pole labels.
assert.equal(Math.round(locations.findOutlet(56924, 2).x * 5560), 2577, 'street station 2 outlet 2 targets white pole 1');
assert.equal(Math.round(locations.findOutlet(56924, 2).y * 6770), 971);
assert.equal(Math.round(locations.findOutlet(74677, 4).x * 5560), 2343, 'main C station 1 outlet 4 targets white pole 3');
assert.equal(Math.round(locations.findOutlet(74677, 4).y * 6770), 4204);
assert.ok(locations.findOutlet(74746, 1).x > locations.findOutlet(74746, 3).x, 'main C station 2 pole 1 is in the separate lower-right segment');
assert.ok(locations.findOutlet(51641, 3).y - locations.findOutlet(51641, 5).y > 80 / 6770, 'street station 5 preserves the physical gap between its two segments');

// Independent white-glyph centers measured on the original image, not extrapolated row spacing.
for (const [id, expected] of [[164998, [[2196,1401],[2231,1414],[2265,1427],[2299,1440]]],
  [165000, [[2176,1453],[2211,1466],[2245,1479],[2278,1492]]]]) {
  expected.forEach(([x,y], index) => {
    for (const serial of [index*2+1,index*2+2]) {
      const point=locations.findOutlet(id,serial);
      assert.equal(Math.round(point.x*5560),x);
      assert.equal(Math.round(point.y*6770),y);
    }
  });
}

console.log('PASS map locations: all 22 default stations, distinct normalized points, unknown-ID fallback, ID-based street subsets/copies and mixed/empty rejection; all 176 outlet-to-pole mappings and split-row anchors');
