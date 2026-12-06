const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(path.join(process.env.DEVECO_CLI_STUDIO_PATH, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const file = path.join(__dirname, '../entry/src/main/ets/pages/services/CampusStationCatalog.ets');
let now = 1000000, destroyed = 0;
const requests = [], pages = [];
const api = { DEFAULT_LATITUDE: 30.751, DEFAULT_LONGITUDE: 103.925, HTTP_CONFIG: { CONNECT_TIMEOUT: 10000, READ_TIMEOUT: 15000 },
  buildNearbyStationsUrl: () => 'https://example.invalid/catalog', getHeaders: () => ({}) };
const http = { RequestMethod: { POST: 'POST' }, createHttp: () => ({
  request: async (url, options) => { requests.push(JSON.parse(options.extraData)); const page = pages.shift(); if (page instanceof Error) throw page; return typeof page === 'function' ? page() : page; },
  destroy: () => destroyed++
}) };
const moduleValue = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(code, { module: moduleValue, exports: moduleValue.exports, require: name => name === '@kit.NetworkKit' ? { http } : { ApiConfig: api }, Date: { now: () => now } });
const { CampusStationCatalog: Catalog } = moduleValue.exports;
const row = (id, name = '清水河商业街1号电站', address = '') => ({ stationId: id, stationName: name, address });
const response = (rows, totalRows) => ({ responseCode: 200, result: JSON.stringify({ code: '1', data: { elecStationData: rows, totalRows } }) });
async function main() {
  assert.equal(Catalog.classify(1, '清水河校区主楼C 区停车场1号充电桩').areaId, 'main-c');
  assert.equal(Catalog.classify(1, '清水河成电国际创新中心D区1号充电桩').areaId, 'innovation-d');
  assert.equal(Catalog.classify(1, '电子科大清水河校区西门1号电站', '西双版纳机场').areaId, 'westgate', 'misplaced API address must not change campus identity');
  assert.equal(Catalog.classify(1, '清水河新区域1号充电桩', '电子科技大学清水河校区').areaId, 'other');
  for (const name of ['附近便利店', '清水河小区充电站', '沙河校区1号桩', '成都大学商业街']) assert.equal(Catalog.classify(1, name), null);
  assert.equal(Catalog.classify(0, '清水河商业街1号电站'), null);
  pages.push(response([row(1), row(2, '附近便利店')], 3), response([row(3, '清水河校区主楼C区1号电站')], 3));
  const progress = [];
  let list = await Catalog.load(true, () => true, (page, count) => progress.push([page, count]));
  assert.deepEqual(Array.from(list, item => item.stationId), [1, 3]);
  assert.deepEqual(progress, [[1, 1], [2, 2]]);
  assert.deepEqual(requests.map(r => r.page), [1, 2]);
  assert.ok(requests.every(r => r.pageSize === 200 && r.scale === 3));
  list[0].stationName = 'local mutation';
  assert.notEqual((await Catalog.load())[0].stationName, 'local mutation');
  assert.equal(requests.length, 2, 'cache avoids repeated directory traffic');
  pages.push(new Error('offline'));
  await assert.rejects(Catalog.load(true), /offline/);
  assert.equal((await Catalog.load()).length, 2, 'failed refresh preserves last complete directory');
  let active = true;
  pages.push(() => { active = false; return response([row(99)], 1); });
  await assert.rejects(Catalog.load(true, () => active), /取消/);
  assert.equal((await Catalog.load())[0].stationId, 1, 'late canceled response cannot replace cache');
  pages.push(response([row(1)], 3), response([row(1)], 3));
  await assert.rejects(Catalog.load(true), /未推进/);
  pages.push(response([], 0));
  await assert.rejects(Catalog.load(true), /未找到/);
  pages.push({ responseCode: 503, result: '' });
  await assert.rejects(Catalog.load(true), /网络/);
  pages.push({ responseCode: 200, result: '{"code":"1","data":{}}' });
  await assert.rejects(Catalog.load(true), /无效/);
  now += 600001;
  pages.push(response([row(9)], 1));
  assert.equal((await Catalog.load())[0].stationId, 9, 'expired cache fetches directory again');
  assert.equal(destroyed, requests.length, 'every HTTP handle is released');
  await assert.rejects(Catalog.load(false, () => false), /取消/);
  console.log('Campus catalog: filtering, region identities, paging, cache, failures and cancellation passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
