const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.resolve(__dirname, '..');
const modules = new Map();
function compile(source, filename, requireModule, extras = {}) {
  const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const state = { exports: {} };
  new vm.Script(output, { filename }).runInNewContext({ module: state, exports: state.exports, require: requireModule, ...extras });
  return state.exports;
}
function load(filename) {
  if (modules.has(filename)) return modules.get(filename);
  const value = compile(fs.readFileSync(filename, 'utf8'), filename, name => load(path.resolve(path.dirname(filename), name + '.ets')));
  modules.set(filename, value);
  return value;
}
const filename = path.join(root, 'entry/src/main/ets/pages/components/MapViewerUI.ets');
const complete = fs.readFileSync(filename, 'utf8').replace(/\r\n/g, '\n');
// Keep the real lifecycle/math methods and actual onAreaChange body, excluding only ArkUI render DSL.
const areaStart = complete.indexOf('.onAreaChange((oldValue: Area, newValue: Area) => {');
assert.ok(areaStart > 0);
const areaBodyStart = complete.indexOf('{', areaStart) + 1;
const areaBodyEnd = complete.indexOf('\n      })', areaBodyStart);
assert.ok(areaBodyEnd > areaBodyStart);
let source = complete.slice(0, complete.indexOf('  build() {')) +
  '  applyArea(oldValue: Area, newValue: Area): void {' + complete.slice(areaBodyStart, areaBodyEnd) + '\n  }\n' +
  complete.slice(complete.indexOf('  private calculatePinchCenterRatio('));
source = source.replace('@Component', '').replace('export struct MapViewerUI', 'export class MapViewerUI')
  .replace(/@Watch\('[^']+'\)\s*/g, '').replace(/@(Prop|State)\s*/g, '');
let nextTimer = 0;
const timers = new Map();
const { MapViewerUI } = compile(source, filename, name => {
  if (name.endsWith('/ThemeManager')) return { ThemeManager: { getDarkColors: () => ({}) } };
  return load(path.resolve(path.dirname(filename), name + '.ets'));
}, {
  setInterval: (callback, delay) => { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
  clearInterval: id => timers.delete(id),
  Curve: { EaseOut: 'easeOut' }
});
const ui = new MapViewerUI();
ui.getUIContext = () => ({ animateTo: (_options, callback) => callback() });
ui.isActive = true; ui.targetStationId = 74677; ui.targetLabel = '主楼C区1号';
ui.aboutToAppear();
assert.equal(ui.locatedStationId, 0, 'initial active mount waits for real layout before focus');
assert.equal(timers.size, 0, 'no pulse before the image viewport has dimensions');
ui.applyArea({}, { width: 360, height: 600 });
assert.equal(ui.locatedStationId, 74677, 'first nonzero layout applies the pending target');
assert.equal(ui.scaleValue, 5);
assert.equal(timers.size, 1);
assert.equal([...timers.values()][0].delay, 650);
assert.equal(ui.pulseBright, true);
[...timers.values()][0].callback();
assert.equal(ui.pulseBright, false, 'pulse alternates its highlighted state');
const initialTimer = ui.pulseTimer;
ui.targetRevision++; ui.onFocusChanged();
assert.equal(timers.size, 1, 'repeated destination replaces, rather than duplicates, the pulse');
assert.ok(!timers.has(initialTimer));
assert.equal(ui.pulseBright, true, 'a repeated target restarts visible highlight');
// The displayed marker follows real component pan and zoom state.
let position = ui.markerPosition();
const originalX = position.x, originalY = position.y;
ui.offsetX += 18; ui.offsetY -= 22;
position = ui.markerPosition();
assert.ok(Math.abs(position.x - originalX - 18) < 1e-8);
assert.ok(Math.abs(position.y - originalY + 22) < 1e-8);
ui.setScale(2);
const anchor = ui.markerPosition();
ui.calculatePinchCenterRatio(anchor.x, anchor.y);
ui.scaleValue = 4;
ui.adjustOffsetOnPinchScale(anchor.x, anchor.y);
position = ui.markerPosition();
assert.ok(Math.abs(position.x - anchor.x) < 1e-8, 'pinch anchored at a station keeps its marker under the fingers');
assert.ok(Math.abs(position.y - anchor.y) < 1e-8);
ui.isActive = false; ui.onFocusChanged();
assert.equal(timers.size, 0, 'leaving the tab stops the pulse');
ui.applyArea({}, { width: 600, height: 360 });
assert.equal(timers.size, 0, 'hidden layout changes cannot restart a pulse');
ui.isActive = true; ui.onFocusChanged();
assert.equal(timers.size, 1, 'returning to a selected target restarts one pulse');
assert.equal(ui.scaleValue, 5);
ui.aboutToDisappear();
assert.equal(timers.size, 0, 'unmount clears the interval');
ui.targetRevision++; ui.onFocusChanged();
assert.equal(timers.size, 0, 'watch callbacks after unmount do not restart the pulse');
ui.aboutToAppear();
assert.equal(timers.size, 1, 'remount focuses a selected target');
ui.targetStationId = 0; ui.stationIds = [56934, 56924]; ui.onFocusChanged();
assert.equal(ui.locatedStationId, 0);
assert.equal(ui.scaleValue, 3.2, 'ordinary street map entry opens the regional view');
assert.equal(timers.size, 0, 'regional view has no misleading station marker pulse');
ui.targetStationId = 999999; ui.stationIds = [74677]; ui.onFocusChanged();
assert.equal(ui.scaleValue, 1, 'unknown target falls back to whole-campus view for non-street configuration');
assert.equal(ui.locatedStationId, 0);
assert.equal(timers.size, 0);
ui.targetStationId = 74677; ui.onFocusChanged();
ui.resetView();
assert.equal(ui.scaleValue, 1);
assert.equal(ui.offsetX, 0); assert.equal(ui.offsetY, 0);
assert.equal(ui.pinchValue, 1);
assert.equal(ui.locatedStationId, 74677, 'reset changes viewport without losing the selected station');
ui.aboutToDisappear();
assert.equal(timers.size, 0);
// The selected outlet pair determines the physical pole, including repeated targets in one station.
ui.isActive=true; ui.targetStationId=56924; ui.targetOutletSerial=2; ui.aboutToAppear();
const pairOne=ui.markerPosition();
const firstView={x:ui.offsetX,y:ui.offsetY};
ui.targetOutletSerial=8; ui.targetRevision++; ui.onFocusChanged();
assert.ok(Math.abs(firstView.x-ui.offsetX)+Math.abs(firstView.y-ui.offsetY)>1,'another outlet pair in the same station focuses a different physical pole');
assert.equal(timers.size,1,'repeated same-station navigation cannot duplicate the pulse timer');
ui.aboutToDisappear();
console.log('PASS map component: initial layout focus, repeated destinations, actual pinch/pan marker tracking, active-tab and unmount pulse cleanup, street defaults and reset');
