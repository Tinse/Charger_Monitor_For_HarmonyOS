const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(path.join(process.env.DEVECO_CLI_STUDIO_PATH,
  'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.join(__dirname, '../entry/src/main/ets/pages');
function load(relative) {
  const file = path.join(root, relative);
  const module = { exports: {} };
  const source = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS
  } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports,
    require: name => load(path.relative(root, path.resolve(path.dirname(file), name + '.ets'))) });
  return module.exports;
}
const { MapAreaSummary } = load('utils/MapAreaSummary.ets');
const now = 100000;
const station = (id, area = 'street') => ({ stationId: id, stationName: `station ${id}`, areaId: area, areaName: area });
const snapshot = (id, statuses, overrides = {}) => ({ station: { id, name: `station ${id}`,
  outlets: statuses.map((status, i) => ({ serial: i + 1, outletNo: `${id}-${i + 1}`, status })) },
  fetchedAt: now, generation: 1, confirmed: true, fromDisk: false, ...overrides });
const plain = value => JSON.parse(JSON.stringify(value));

// Mixed snapshot coverage: a failed known station, one never loaded station,
// an unrecognized socket state and non-eight-socket hardware.
let result = MapAreaSummary.build([station(3), station(1), station(1), station(2), station(4, 'main-c')], [
  snapshot(1, [1, 1, 2, 3, 99]), snapshot(2, [1, 2], { confirmed: false }),
  snapshot(4, [2, 2, 2])
], now);
assert.deepEqual(plain(result.map(r => r.areaId)), ['main-c', 'street']);
assert.deepEqual(plain(result[1]), { areaId: 'street', areaName: 'street', stationIds: [1, 2, 3],
  free: 2, occupied: 1, broken: 1, unknown: 3, total: 7,
  confirmedStations: 1, stationCount: 3, missingStations: 1, staleStations: 1 });
assert.equal(result[0].total, 3, 'socket count must come from the response');
for (const row of result) {
  assert.equal(row.free + row.occupied + row.broken + row.unknown, row.total);
  assert.equal(row.confirmedStations + row.missingStations + row.staleStations, row.stationCount);
}

// Freshness uses the same strict 30-second confirmation boundary as the map.
for (const overrides of [{ fetchedAt: now - 30000 }, { fetchedAt: now + 1 }, { fetchedAt: NaN },
  { fromDisk: true }, { confirmed: false }]) {
  const row = MapAreaSummary.build([station(1)], [snapshot(1, [1, 2, 3], overrides)], now)[0];
  assert.equal(row.free, 0); assert.equal(row.occupied, 0); assert.equal(row.broken, 0);
  assert.equal(row.unknown, 3); assert.equal(row.total, 3);
  assert.equal(row.confirmedStations, 0); assert.equal(row.staleStations, 1);
}
assert.equal(MapAreaSummary.build([station(1)], [snapshot(1, [1], { fetchedAt: now - 29999 })], now)[0].free, 1);
const missing = MapAreaSummary.build([station(1)], [], now)[0];
assert.equal(missing.total, 0); assert.equal(missing.unknown, 0); assert.equal(missing.missingStations, 1);

// Duplicate catalog records never double-count a station, even across regions;
// duplicate snapshots use the newest response, regardless of input order.
result = MapAreaSummary.build([station(1), station(1, 'elsewhere')], [
  snapshot(1, [1], { fetchedAt: now - 1 }), snapshot(1, [2]),
  snapshot(1, [1, 1], { fetchedAt: now - 2 })
], now);
assert.equal(result.length, 1); assert.equal(result[0].occupied, 1); assert.equal(result[0].free, 0);
assert.equal(result[0].total, 1); assert.equal(result[0].stationCount, 1);
assert.deepEqual(plain(MapAreaSummary.build([], [snapshot(1, [1])], now)), []);
console.log('PASS map area summaries: deduplicated stations, stable regions, real socket counts, partial coverage, missing/stale separation and freshness boundaries');
