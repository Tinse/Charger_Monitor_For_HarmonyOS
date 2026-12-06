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
function balanced(text, start, open, close) {
  assert.equal(text[start], open);
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return text.slice(start + 1, i);
  }
  throw new Error(`Unclosed ${open} in component source`);
}
function gestureBody(segment, event) {
  const start = segment.indexOf(`.${event}(`);
  assert.ok(start >= 0, `actual gesture ${event} must exist`);
  return balanced(segment, segment.indexOf('{', segment.indexOf('=>', start)), '{', '}');
}
const pinchSource = complete.slice(complete.indexOf('PinchGesture({'), complete.indexOf('PanGesture({'));
const panSource = complete.slice(complete.indexOf('PanGesture({'), complete.indexOf('.onAreaChange('));
const realGestures = [['Pinch', pinchSource], ['Pan', panSource]].map(([name, body]) =>
  ['Start', 'Update', 'End'].map(event => `  simulate${name}${event}(event: GestureEvent): void {` +
    gestureBody(body, `onAction${event}`) + '\n  }\n').join('')).join('');
// Keep real lifecycle/math methods, gesture callbacks and onAreaChange, excluding only ArkUI render DSL.
const areaStart = complete.indexOf('.onAreaChange((oldValue: Area, newValue: Area) => {');
assert.ok(areaStart > 0);
const areaBodyStart = complete.indexOf('{', areaStart) + 1;
const areaBodyEnd = complete.indexOf('\n      })', areaBodyStart);
assert.ok(areaBodyEnd > areaBodyStart);
let source = complete.slice(0, complete.indexOf('  build() {')) +
  '  applyArea(oldValue: Area, newValue: Area): void {' + complete.slice(areaBodyStart, areaBodyEnd) + '\n  }\n' +
  realGestures +
  complete.slice(complete.indexOf('  private calculatePinchCenterRatio('));
source = source.replace('@Component', '').replace('export struct MapViewerUI', 'export class MapViewerUI')
  .replace(/@Watch\('[^']+'\)\s*/g, '').replace(/@(Prop|State)\s*/g, '');
let nextTimer = 0;
const timers = new Map();
const locationStarts = [];
class TestLocationService {
  static initialState() { return { status:'idle',hasFix:false,latitude:0,longitude:0,accuracy:0,timestamp:0,
    precise:false,heading:0,headingSource:'unknown',message:'点击我的位置',mocked:false }; }
  constructor(onChange) { this.onChange=onChange; this.stops=0; }
  start(context,requestPermission) { locationStarts.push(requestPermission); return Promise.resolve(); }
  stop() { this.stops++; }
  emit(state) { this.onChange({...TestLocationService.initialState(),...state}); }
}
const { MapViewerUI } = compile(source, filename, name => {
  if (name.endsWith('/ThemeManager')) return { ThemeManager: { getDarkColors: () => ({}) } };
  if (name.endsWith('/MapLocationService')) return { MapLocationService: TestLocationService };
  return load(path.resolve(path.dirname(filename), name + '.ets'));
}, {
  setInterval: (callback, delay) => { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
  clearInterval: id => timers.delete(id),
  Curve: { EaseOut: 'easeOut' }
});
const ui = new MapViewerUI();
assert.equal(ui.liveLocationEnabled, false, 'fresh and upgraded installs require an explicit app opt-in');
ui.getUIContext = () => ({ animateTo: (_options, callback) => callback(), getHostContext:()=>({}), vp2px: value => value * 3 });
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
assert.equal(ui.scaleValue, 4, 'foreground resume preserves the manually chosen zoom');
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
// Live location stays separate from the station target and follows only after an explicit action.
assert.equal(locationStarts.length, 0, 'all preceding map navigation/zoom/lifecycle actions work without starting location');
ui.isActive=true;ui.targetStationId=56924;ui.targetOutletSerial=2;ui.aboutToAppear();
ui.requestMyLocation();
assert.equal(locationStarts.length, 0, 'a direct manual request cannot bypass the disabled app setting');
ui.locationService.emit({status:'tracking',hasFix:true,latitude:30.749604952,longitude:103.926852465});
assert.equal(ui.liveLocation.hasFix, false, 'disabled setting rejects even a platform-authorized fix');
assert.equal(ui.canShowMyLocation(), false);
const disabledView={x:ui.offsetX,y:ui.offsetY,scale:ui.scaleValue};
ui.liveLocationEnabled=true;ui.onLiveLocationChanged();
assert.equal(locationStarts.length, 1);
assert.deepEqual({x:ui.offsetX,y:ui.offsetY,scale:ui.scaleValue},disabledView,'enabling location preserves the station viewport');
ui.onLiveLocationChanged();
assert.equal(locationStarts.length, 1, 'repeated setting notifications cannot duplicate subscriptions');
assert.equal(locationStarts.at(-1),false,'opening a map must not request permission automatically');
const streetView={x:ui.offsetX,y:ui.offsetY};
const fix={status:'tracking',hasFix:true,latitude:30.749604952,longitude:103.926852465,
  accuracy:5,precise:true,heading:90,headingSource:'movement',timestamp:Date.now()};
ui.locationService.emit(fix);
assert.equal(ui.canShowMyLocation(),true);
assert.equal(ui.offsetX,streetView.x,'a new fix must not steal the station viewport');
assert.equal(ui.offsetY,streetView.y);
ui.requestMyLocation();assert.equal(ui.followMyLocation,true);assert.equal(ui.scaleValue,5);
assert.equal(ui.locatedStationId,56924,'centering yourself preserves the charging-pole marker');
let myPoint=ui.myLocationPosition();
assert.ok(Math.abs(myPoint.x-ui.containerWidth/2)<1);
assert.ok(Math.abs(myPoint.y-ui.containerHeight/2)<1);
const centeredX=ui.offsetX;
ui.locationService.emit({...fix,longitude:103.927169697});
assert.notEqual(ui.offsetX,centeredX,'follow mode responds to subsequent fixes');
const followX=ui.offsetX;
ui.stationIds=ui.stationIds.slice();ui.onFocusChanged();
assert.equal(ui.followMyLocation,true,'an equivalent array from parent rebuild cannot cancel follow');
assert.equal(ui.offsetX,followX);
ui.isActive=false;ui.onFocusChanged();ui.isActive=true;ui.onFocusChanged();
assert.equal(ui.followMyLocation,true,'a permission dialog or background interval preserves user follow intent');
ui.locationService.emit({...fix,longitude:103.927169697});
ui.setScale(4);assert.equal(ui.followMyLocation,false);
const browsingX=ui.offsetX;
ui.locationService.emit({...fix,longitude:103.9274});
assert.equal(ui.offsetX,browsingX,'manual zoom cancels follow without disabling location');
ui.locationService.emit({...fix,status:'stale',headingSource:'unknown'});
assert.equal(ui.myLocationTitle(),'位置已过期');assert.ok(!ui.myLocationAccessibility().includes('北向顺时针'));
ui.locationService.emit({...fix,latitude:0,longitude:0});
assert.equal(ui.canShowMyLocation(),false,'out-of-map fixes must not be clamped to a fake edge position');
assert.ok(ui.myLocationTitle().includes('范围外'));
const stoppedAt=ui.locationService.stops;
ui.isActive=false;ui.onFocusChanged();assert.ok(ui.locationService.stops>stoppedAt);
ui.locationService.emit(fix);assert.equal(ui.liveLocation.hasFix,false,'late hidden-page callbacks cannot restore the marker');
ui.isActive=true;ui.onFocusChanged();ui.requestMyLocation();
assert.equal(locationStarts.at(-1),true,'my-position action requests missing permission');
const requestingCount=locationStarts.length;ui.requestMyLocation();
assert.equal(locationStarts.length,requestingCount,'rapid repeated taps cannot duplicate an in-flight permission request');
const selectedStation=ui.locatedStationId, selectedPulse=ui.pulseTimer;
ui.liveLocationEnabled=false;ui.onLiveLocationChanged();
assert.equal(ui.locationRunning,false);assert.equal(ui.requestingMyLocation,false);
assert.equal(ui.followMyLocation,false);assert.equal(ui.liveLocation.hasFix,false);
assert.equal(ui.locatedStationId,selectedStation,'disabling personal location preserves the station destination');
assert.equal(ui.pulseTimer,selectedPulse,'disabling personal location leaves the station highlight running');
ui.locationService.emit(fix);ui.requestMyLocation();
assert.equal(ui.liveLocation.hasFix,false,'late permission/location completion cannot restore a disabled marker');
assert.equal(locationStarts.length,requestingCount);
ui.isActive=false;ui.liveLocationEnabled=true;ui.onLiveLocationChanged();
assert.equal(locationStarts.length,requestingCount,'enabling from settings does not track in the hidden map');
ui.isActive=true;ui.onFocusChanged();
assert.equal(locationStarts.length,requestingCount+1,'returning to the map restarts exactly once after opt-in');
assert.equal(locationStarts.at(-1),false,'reenabling never requests permission automatically');
ui.aboutToDisappear();
assert.match(complete,/if \(this\.liveLocationEnabled\)\s*\{\s*Button\(\)/,'the personal-location card is hidden while off');

// Evaluate the actual render bindings as well as the methods: changing a marker's width or its
// top-left subtraction must not silently move its visual center away from the image coordinate.
function expressionAfter(text, modifier) {
  const start = text.indexOf(`.${modifier}(`);
  assert.ok(start >= 0, `render binding ${modifier} must exist`);
  return balanced(text, start + modifier.length + 1, '(', ')');
}
const blueRender = complete.slice(complete.indexOf(".id('mapMyPositionMarker')"));
const orangeRender = complete.slice(complete.indexOf(".id('mapLocationMarker')"));
const imageRender = complete.slice(complete.indexOf("Image($r('app.media.map'))"), complete.indexOf('if (this.canShowMyLocation() && this.isActive)'));
assert.ok(imageRender.includes('.objectFit(ImageFit.Fill)'), 'the explicit image box must not apply a second independent Contain fit');
const accuracyRenderStart = complete.indexOf('Circle()', complete.indexOf('if (this.canShowMyLocation() && this.isActive)'));
assert.ok(accuracyRenderStart > 0);
const accuracyRender = complete.slice(accuracyRenderStart);
function renderValue(component, render, modifier) {
  return new Function(`return (${expressionAfter(render, modifier)});`).call(component);
}
function renderedBox(component, render) {
  const value = modifier => renderValue(component, render, modifier);
  const origin = value('position'), width = value('width'), height = value('height');
  return { x: origin.x + width / 2, y: origin.y + height / 2, width, height };
}
function near(a, b, message, tolerance = 0.0001) {
  assert.ok(Math.abs(a - b) <= tolerance, `${message}: ${a} != ${b}`);
}
function geometry(component, label) {
  const orange = component.markerPosition(), blue = component.myLocationPosition();
  const imageWidth = renderValue(component, imageRender, 'width'), imageHeight = renderValue(component, imageRender, 'height');
  near(imageWidth * 3, Math.round(imageWidth * 3), `${label}: actual Image width is pixel aligned`);
  near(imageHeight * 3, Math.round(imageHeight * 3), `${label}: actual Image height is pixel aligned`);
  const imageScale = renderValue(component, imageRender, 'scale');
  const imageOffset = renderValue(component, imageRender, 'translate');
  near(imageScale.x, component.scaleValue, `${label}: actual Image uses the same horizontal zoom`);
  near(imageScale.y, component.scaleValue, `${label}: actual Image uses the same vertical zoom`);
  near(imageOffset.x, component.offsetX, `${label}: actual Image uses the same horizontal pan`);
  near(imageOffset.y, component.offsetY, `${label}: actual Image uses the same vertical pan`);
  near(blue.x, orange.x, `${label}: device at pole shares the pole's x`);
  near(blue.y, orange.y, `${label}: device at pole shares the pole's y`);
  for (const [name, render] of [['blue icon', blueRender], ['orange icon', orangeRender], ['accuracy circle', accuracyRender]]) {
    const box = renderedBox(component, render);
    near(box.x, orange.x, `${label}: rendered ${name} is centered at the image point`);
    near(box.y, orange.y, `${label}: rendered ${name} is centered at the image point`);
    near(box.width, box.height, `${label}: ${name} has equal axes`);
  }
  return { x: blue.x, y: blue.y, radius: component.myAccuracyRadius(),
    blueSize: renderedBox(component, blueRender).width, orangeSize: renderedBox(component, orangeRender).width };
}
// These independent screen-coordinate fixtures describe original image pixels (2343,4204) and
// (2577,971) in the explicit centered image box: portrait 1080x1315 physical pixels, landscape
// 887x1080 physical pixels on the 3x screen, including each orientation's letterboxing.
// Off-screen results are intentional: an off-screen marker is clipped, never pinned to an edge.
const views = [
  { width: 360, height: 600, main: [[.5,165.852517986,326.513663220],[1,151.705035971,353.027326440],
    [3.2,89.456115108,469.687444609],[5,38.525179856,565.136632201],[10,-102.949640288,830.273264402]],
    street: [[.5,173.428057554,221.851058592],[1,166.856115108,143.702117184],
      [3.2,137.939568345,-200.153225012],[5,114.280575540,-481.489414082],[10,48.561151080,-1262.978828164]] },
  { width: 600, height: 360, main: [[.5,288.380725420,201.775480059],[1,276.761450839,223.550960118],
    [3.2,225.636642686,319.363072378],[5,183.807254197,397.754800591],[10,67.614508394,615.509601182]],
    street: [[.5,294.602488010,115.816838996],[1,289.204976019,51.633677991],
      [3.2,265.455923261,-230.772230428],[5,246.024880096,-461.831610044],[10,192.049760192,-1103.663220088]] }
];
const poles = [
  { name: 'main', id: 74677, serial: 4, latitude: 30.749604952, longitude: 103.926852465 },
  { name: 'street', id: 56924, serial: 2, latitude: 30.760405194, longitude: 103.927772098 }
];
function componentAt(pole, width, height) {
  const component = new MapViewerUI();
  component.getUIContext = ui.getUIContext;
  component.liveLocationEnabled = true;
  component.isActive = true; component.targetStationId = pole.id; component.targetOutletSerial = pole.serial;
  component.aboutToAppear(); component.applyArea({}, { width, height });
  assert.equal(component.renderPixelRatio, 3, 'the real component reads display density before fitting the image');
  near(renderValue(component, imageRender, 'width') * 3, width === 360 ? 1080 : 887, 'actual Image physical width matches the independent fixture');
  near(renderValue(component, imageRender, 'height') * 3, width === 360 ? 1315 : 1080, 'actual Image physical height matches the independent fixture');
  component.locationService.emit({ ...fix, ...pole, accuracy: 20 });
  assert.equal(component.canShowMyLocation(), true);
  return component;
}
// Independent spherical destinations in meters verify the accuracy circle against actual
// projected geography, instead of merely calling the radius converter again in the assertion.
function destination(latitude, longitude, bearing, metres) {
  const lat = latitude * Math.PI / 180, lon = longitude * Math.PI / 180;
  const angle = bearing * Math.PI / 180, arc = metres / 6378137;
  const outLat = Math.asin(Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(angle));
  const outLon = lon + Math.atan2(Math.sin(angle) * Math.sin(arc) * Math.cos(lat),
    Math.cos(arc) - Math.sin(lat) * Math.sin(outLat));
  return { latitude: outLat * 180 / Math.PI, longitude: outLon * 180 / Math.PI };
}
for (const view of views) for (const pole of poles) {
  const component = componentAt(pole, view.width, view.height);
  let unitRadius;
  for (const [scale, x, y] of view[pole.name]) {
    const label = `${pole.name} ${view.width}x${view.height} at ${scale * 100}%`;
    component.setScale(scale); component.offsetX = 0; component.offsetY = 0;
    component.lastOffsetX = 0; component.lastOffsetY = 0;
    const before = geometry(component, label);
    near(before.x, x, `${label}: actual pixel x`); near(before.y, y, `${label}: actual pixel y`);
    if (unitRadius === undefined) unitRadius = before.radius / scale;
    near(before.radius, unitRadius * scale, `${label}: meter circle scales with image`);
    near(before.blueSize, 40, `${label}: blue icon keeps readable size`);
    near(before.orangeSize, 52, `${label}: orange icon keeps readable size`);
    for (const bearing of [0,45,90,135,180,225,270,315]) {
      component.locationService.emit({ ...fix, ...destination(pole.latitude, pole.longitude, bearing, 20), accuracy: 20 });
      const boundary = component.myLocationPosition();
      const distance = Math.hypot(boundary.x - before.x, boundary.y - before.y);
      assert.ok(distance <= before.radius + .001, `${label}: 20 m destination fits the accuracy circle`);
      assert.ok(distance > before.radius * .98, `${label}: circle is measured in map meters, not icon pixels`);
    }
    component.locationService.emit({ ...fix, ...pole, accuracy: 20 });
    component.simulatePanStart({});
    component.simulatePanUpdate({ offsetX: 17, offsetY: -13 });
    component.simulatePanEnd({});
    const after = geometry(component, `${label} after real pan callback`);
    near(after.x - before.x, scale > 1 ? 17 : 0, `${label}: pan x is one-to-one`);
    near(after.y - before.y, scale > 1 ? -13 : 0, `${label}: pan y is one-to-one`);
    near(after.radius, before.radius, `${label}: pan does not resize uncertainty`);
  }
  component.aboutToDisappear();
}

for (const view of views) {
  const component = componentAt(poles[0], view.width, view.height);
  component.setScale(3.2);
  const start = geometry(component, 'before moving-finger pinch');
  const rotation = component.myLocationRotation();
  component.followMyLocation = true;
  component.simulatePinchStart({ pinchCenterX: start.x, pinchCenterY: start.y });
  assert.equal(component.followMyLocation, false, 'a real pinch callback stops follow mode');
  component.simulatePinchUpdate({ scale: 5 / 3.2, pinchCenterX: start.x + 23, pinchCenterY: start.y + 17 });
  const enlarged = geometry(component, 'after moving-finger pinch');
  near(component.scaleValue, 5, 'real pinch reaches 500%');
  near(enlarged.x, start.x + 23, 'the same image point follows the moving pinch center horizontally');
  near(enlarged.y, start.y + 17, 'the same image point follows the moving pinch center vertically');
  near(enlarged.radius / start.radius, 5 / 3.2, 'pinch scales the meter circle by the actual image ratio');
  near(component.myLocationRotation(), rotation, 'zoom and drag do not rotate geographic heading');
  component.simulatePanStart({});
  component.simulatePanUpdate({ offsetX: 90, offsetY: -80 });
  const overlapping = geometry(component, 'parallel pan during pinch');
  near(overlapping.x, enlarged.x, 'parallel pan cannot apply the pinch translation twice');
  near(overlapping.y, enlarged.y, 'parallel pan cannot move the icon off the pinched image point');
  component.simulatePanEnd({}); component.simulatePinchEnd({});
  component.simulatePinchStart({ pinchCenterX: enlarged.x, pinchCenterY: enlarged.y });
  component.simulatePinchUpdate({ scale: 2, pinchCenterX: enlarged.x + 13, pinchCenterY: enlarged.y - 11 });
  const maxZoom = geometry(component, 'real pinch to 1000%');
  near(component.scaleValue,10,'real pinch reaches 1000%');
  near(maxZoom.x,enlarged.x+13,'1000% keeps moving pinch center x');
  near(maxZoom.y,enlarged.y-11,'1000% keeps moving pinch center y');
  near(maxZoom.radius/enlarged.radius,2,'1000% doubles the actual meter circle from 500%');
  component.simulatePinchUpdate({ scale: 9, pinchCenterX: enlarged.x + 13, pinchCenterY: enlarged.y - 11 });
  near(component.scaleValue,10,'pinch stops at the 1000% upper bound');
  near(component.myLocationPosition().x,maxZoom.x,'over-limit pinch cannot move markers relative to the image');
  component.simulatePinchEnd({});
  for (const scale of [1, .5]) {
    const point = component.myLocationPosition();
    component.simulatePinchStart({ pinchCenterX: point.x, pinchCenterY: point.y });
    component.simulatePinchUpdate({ scale: scale / component.pinchValue, pinchCenterX: point.x, pinchCenterY: point.y });
    component.simulatePinchEnd({});
    const expected = view.main.find(row => row[0] === scale);
    const actual = geometry(component, `pinch down to ${scale * 100}%`);
    near(actual.x, expected[1], 'zooming the image below viewport bounds recenters both markers correctly');
    near(actual.y, expected[2], 'letterboxing remains in the same image-to-overlay coordinate system');
    near(component.offsetX, 0, 'fitted image has no horizontal pan');
    near(component.offsetY, 0, 'fitted image has no vertical pan');
  }
  component.requestMyLocation();
  assert.equal(component.followMyLocation, true);
  const beforeResize = geometry(component, 'following before orientation change');
  component.applyArea({}, { width: view.height, height: view.width });
  const afterResize = geometry(component, 'following after orientation change');
  near(afterResize.x, view.height / 2, 'orientation change centers the actual device/pole x');
  near(afterResize.y, view.width / 2, 'orientation change centers the actual device/pole y');
  assert.equal(component.followMyLocation, true, 'orientation changes preserve follow mode');
  const expectedRadiusRatio = view.width === 360 ? 887 / 1080 : 1080 / 887;
  near(afterResize.radius / beforeResize.radius, expectedRadiusRatio, 'accuracy circle respects the new contain fit');
  component.aboutToDisappear();
}
assert.equal(timers.size, 0, 'all geometry fixtures clean up their pulse timers');
// Toolbar zoom keeps a focused pole at the same viewport center when boundaries permit.
const zoomProbe = componentAt(poles[0], 360, 600);
const focusBeforeZoom = zoomProbe.markerPosition();
zoomProbe.setScale(3.2);
near(zoomProbe.markerPosition().x, focusBeforeZoom.x, 'toolbar zoom preserves focused x');
near(zoomProbe.markerPosition().y, focusBeforeZoom.y, 'toolbar zoom preserves focused y');
zoomProbe.setScale(5);
near(zoomProbe.markerPosition().x, focusBeforeZoom.x, 'zoom back preserves focused x');
near(zoomProbe.markerPosition().y, focusBeforeZoom.y, 'zoom back preserves focused y');
zoomProbe.setScale(99);
assert.equal(zoomProbe.maxScale,10,'toolbar maximum is 1000%');
assert.equal(zoomProbe.scaleValue,10,'toolbar clamps oversized zoom to 1000%');
near(zoomProbe.markerPosition().x,focusBeforeZoom.x,'1000% toolbar preserves focused x');
near(zoomProbe.markerPosition().y,focusBeforeZoom.y,'1000% toolbar preserves focused y');
for (const direction of [1,-1]) {
  zoomProbe.simulatePanStart({});
  zoomProbe.simulatePanUpdate({offsetX:direction*100000,offsetY:direction*100000});
  zoomProbe.simulatePanEnd({});
  near(zoomProbe.offsetX,direction*(zoomProbe.getFittedWidth()*10-360)/2,'1000% drag stays within horizontal image bounds');
  near(zoomProbe.offsetY,direction*(zoomProbe.getFittedHeight()*10-600)/2,'1000% drag stays within vertical image bounds');
  geometry(zoomProbe,'1000% boundary pan preserves all overlay centers');
}
zoomProbe.aboutToDisappear();

// An old permission request can finish after a later opt-in has started a new one.
// The full original-image schematic must fit outside the floating overlays.
for(const [width,height] of [[360,573],[600,360],[800,800]]) {
  const component=new MapViewerUI();component.getUIContext=ui.getUIContext;
  component.isActive=true;component.campusMode=true;component.containerWidth=width;component.containerHeight=height;component.renderPixelRatio=3;
  function boardBounds() {
    const fw=component.getFittedWidth()*component.scaleValue,fh=component.getFittedHeight()*component.scaleValue;
    return {left:width/2+(4400/5560-.5)*fw+component.offsetX,right:width/2+(5470/5560-.5)*fw+component.offsetX,
      top:height/2+(80/6770-.5)*fh+component.offsetY,bottom:height/2+(785/6770-.5)*fh+component.offsetY};
  }
  component.focusSchematic();const bounds=boardBounds();
  assert.ok(bounds.left>=16-1e-8 && bounds.right<=width-80+1e-8,'full schematic fits left of zoom toolbar');
  assert.ok(bounds.top>=component.focusPanelHeight+132-1e-8 && bounds.bottom<=height-100+1e-8,'full schematic fits between status and navigation panels');
  const ox=component.offsetX,oy=component.offsetY;component.clampOffset();
  near(component.offsetX,ox,'clamp retains top-right-board x reserve');near(component.offsetY,oy,'clamp retains y reserve');
  const oldY=component.offsetY;component.offsetY+=8;component.clampOffset();near(component.offsetY,oldY+8,'drag can continue slightly downward inside reserved space');
  component.resetView();assert.equal(component.schematicFocusActive,false);assert.equal(component.schematicPanTop,0);assert.equal(component.schematicPanRight,0);
  component.setScale(5);component.offsetX=-100000;component.offsetY=100000;component.clampOffset();
  near(component.offsetX,-Math.max(0,(component.getFittedWidth()*5-width)/2),'ordinary view restores original horizontal bounds');
  near(component.offsetY,Math.max(0,(component.getFittedHeight()*5-height)/2),'ordinary view restores original vertical bounds');
}
console.log('PASS schematic focus: complete board fitted beneath panels, safe pan reserve and normal bounds restored');
async function verifyLateRequestCompletion() {
  const component = new MapViewerUI();
  component.getUIContext = ui.getUIContext;
  component.isActive = true; component.liveLocationEnabled = true;
  const pending = [];
  component.locationService.start = (_context, request) => request ?
    new Promise(resolve => pending.push(resolve)) : Promise.resolve();
  component.aboutToAppear();
  const first = component.requestMyLocation();
  assert.equal(component.requestingMyLocation, true);
  component.liveLocationEnabled = false; component.onLiveLocationChanged();
  assert.equal(component.requestingMyLocation, false, 'disabling clears an outstanding request indicator');
  component.liveLocationEnabled = true; component.onLiveLocationChanged();
  const second = component.requestMyLocation();
  pending[0](); await first;
  assert.equal(component.requestingMyLocation, true, 'old request completion cannot unlock a newer request');
  pending[1](); await second;
  assert.equal(component.requestingMyLocation, false);
  component.aboutToDisappear();
  console.log('PASS map component: default-off opt-in, disabled callbacks, late request isolation; lifecycle and follow; blue/pole/rendered-circle alignment at 50/100/320/500/1000%, both areas and orientations; real pan/pinch and resize');
}
verifyLateRequestCompletion().catch(error => { console.error(error); process.exitCode = 1; });
