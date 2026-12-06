const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const triggerModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'entry/src/main/ets/pages/utils/MapTapTrigger.ets'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText, { module: triggerModule, exports: triggerModule.exports });
const source = fs.readFileSync(path.join(root, 'entry/src/main/ets/pages/Index.ets'), 'utf8').replace(/\r\n/g, '\n');
// Exercise the real page routing methods with synchronous and delayed tab notifications.
const methods = source.slice(source.indexOf('  private exitCampusMode('), source.indexOf('  private async loadStationConfig(')) +
  source.slice(source.indexOf('  private locateStation('), source.indexOf('  @Builder\n  destinationBuilder'));
assert.ok(methods.includes('private onTabChanged('));
const code = ts.transpileModule(`class NavigationProbe { ${methods} } globalThis.NavigationProbe = NavigationProbe;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;
const requests = [], toasts = [];
let notify;
const context = {
  CampusMapLocations: { find: id => id === 56934 ? { stationId: id } : undefined },
  ErrorHandler: { showToast: (_context, text) => toasts.push(text) },
  tabsController: { changeIndex: index => { requests.push(index); if (notify) notify(index); } }
};
vm.runInNewContext(code, context);
function page() {
  const result = new context.NavigationProbe();
  Object.assign(result, { mapTapTrigger: new triggerModule.exports.MapTapTrigger(), activeTab: 0, mapTargetStationId: 0, mapTargetOutletSerial: 0, mapTargetLabel: '', mapTargetRevision: 0, mapJumpPending: false, getUIContext: () => ({}) });
  return result;
}
let route = page();
route.onTabChanged(1);
assert.equal(route.mapTargetStationId, 0);
assert.equal(route.mapTargetRevision, 1, 'normal map entry requests the configuration default view');
route.onTabChanged(0);
route.locateStation(56934, '商业街1号 · 插座3', 3);
assert.equal(route.mapJumpPending, true);
assert.equal(route.mapTargetStationId, 56934);
const revision = route.mapTargetRevision;
route.onTabChanged(0);
assert.equal(route.mapJumpPending, true, 'a repeated old-index callback must not consume the pending station route');
route.onTabChanged(1);
assert.equal(route.mapTargetStationId, 56934, 'delayed map activation preserves the selected station');
assert.equal(route.mapTargetLabel, '商业街1号 · 插座3');
assert.equal(route.mapTargetOutletSerial, 3);
assert.equal(route.mapTargetRevision, revision);
assert.equal(route.mapJumpPending, false);
route.onTabChanged(1);
assert.equal(route.mapTargetStationId, 56934, 'duplicate map activation must not reset a station focus');
assert.equal(route.mapTargetRevision, revision);
route.onTabChanged(0); route.onTabChanged(1);
assert.equal(route.mapTargetStationId, 0, 'later manual map entry restores configuration framing');
assert.equal(route.mapTargetLabel, '');
assert.equal(route.mapTargetOutletSerial, 0, 'manual entry clears the previous socket focus');
route = page(); notify = index => route.onTabChanged(index);
route.campusMode = true;
route.locateStation(56934, 'Target', 8);
assert.equal(route.campusMode, false, 'explicit socket navigation exits campus overview so its target can be shown');
assert.equal(route.activeTab, 1);
assert.equal(route.mapTargetStationId, 56934, 'synchronous controller callbacks also preserve the target');
route = page(); notify = undefined;
const before = requests.length;
route.locateStation(999999, 'Unmapped', 1);
assert.equal(requests.length, before, 'unmapped stations must not switch tabs');
assert.equal(route.mapTargetRevision, 0);
assert.equal(toasts.length, 1);
route.locateStation(56934, 'Invalid socket', 0);
route.locateStation(56934, 'Invalid socket', 9);
assert.equal(requests.length, before, 'out-of-range socket numbers cannot claim a physical point');
console.log('PASS map navigation: default entry, synchronous/delayed/duplicate tab notifications, subsequent manual entry and unmapped targets');
