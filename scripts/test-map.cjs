const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const filename = path.join(__dirname, '../entry/src/main/ets/pages/utils/MapViewport.ets');
const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;
const moduleState = { exports: {} };
new vm.Script(output, { filename }).runInNewContext({ module: moduleState, exports: moduleState.exports });
const { MapViewport: M } = moduleState.exports;
function near(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${label}: ${actual} != ${expected}`);
}
// Landscape image in a portrait viewport: vertical letterboxing is part of the marker position.
let point = M.point(400, 800, 2000, 1000, 0, 0, 1, 0, 0);
near(point.x, 0, 'fitted left edge'); near(point.y, 300, 'letterboxed top edge');
point = M.point(400, 800, 2000, 1000, 1, 1, 1, 0, 0);
near(point.x, 400, 'fitted right edge'); near(point.y, 500, 'letterboxed bottom edge');
// A target that can be centered is brought to the exact center in portrait and landscape.
for (const [w, h] of [[320, 640], [360, 600], [600, 360], [800, 800]]) {
  const view = M.focus(w, h, 5560, 6770, 0.4, 0.4, 4);
  point = M.point(w, h, 5560, 6770, 0.4, 0.4, view.scale, view.offsetX, view.offsetY);
  near(point.x, w / 2, 'focused x'); near(point.y, h / 2, 'focused y');
  const moved = M.point(w, h, 5560, 6770, 0.4, 0.4, view.scale, view.offsetX + 23, view.offsetY - 41);
  near(moved.x - point.x, 23, 'marker follows horizontal drag');
  near(moved.y - point.y, -41, 'marker follows vertical drag');
}
// Edge targets stay visible and cannot drag the image past the viewport edge.
for (const [x, y, expectedX, expectedY] of [[0, 0, 0, 0], [1, 1, 400, 400]]) {
  const view = M.focus(400, 400, 1000, 1000, x, y, 3);
  near(Math.abs(view.offsetX), 400, 'horizontal boundary');
  near(Math.abs(view.offsetY), 400, 'vertical boundary');
  point = M.point(400, 400, 1000, 1000, x, y, view.scale, view.offsetX, view.offsetY);
  near(point.x, expectedX, 'edge marker x'); near(point.y, expectedY, 'edge marker y');
}
// No pan is possible on an axis where the scaled image remains smaller than the viewport.
let view = M.focus(400, 800, 2000, 1000, 0, 0, 2);
near(view.offsetX, 200, 'wide image may pan horizontally'); near(view.offsetY, 0, 'short image remains centered vertically');
view = M.focus(400, 800, 5560, 6770, 1, 1, 0.5);
near(view.offsetX, 0, 'zoomed-out x'); near(view.offsetY, 0, 'zoomed-out y');
assert.equal(M.focus(400, 800, 5560, 6770, 0.5, 0.5, 99).scale, 10);
assert.equal(M.focus(400, 800, 5560, 6770, 0.5, 0.5, -1).scale, 0.5);
point = M.point(400, 800, 2000, 1000, 0.75, 0.75, 2, 0, 0);
near(point.x, 400, 'zoom preserves horizontal source position'); near(point.y, 500, 'zoom preserves vertical source position');
// At 1000%, markers must use the same enlarged image instead of retaining the former 500% cap.
point = M.point(400, 800, 2000, 1000, .75, .75, 10, 0, 0);
near(point.x, 1200, '1000% source x'); near(point.y, 900, '1000% source y');
for (const [x, y, expectedX, expectedY] of [[0,0,0,0],[1,1,400,800]]) {
  const edge = M.focus(400,800,2000,1000,x,y,10);
  near(Math.abs(edge.offsetX),1800,'1000% horizontal pan boundary');
  near(Math.abs(edge.offsetY),600,'1000% vertical pan boundary');
  point = M.point(400,800,2000,1000,x,y,edge.scale,edge.offsetX,edge.offsetY);
  near(point.x,expectedX,'1000% edge target x'); near(point.y,expectedY,'1000% edge target y');
}
// First layout and malformed dimensions never inject NaN into ArkUI offsets.
view = M.focus(0, 0, 5560, 6770, 0.1, 0.2, 4);
near(view.offsetX, 0, 'pre-layout x'); near(view.offsetY, 0, 'pre-layout y');
view = M.focus(400, 800, 0, 0, NaN, Infinity, NaN);
assert.ok(Object.values(view).every(Number.isFinite));
point = M.point(400, 800, 0, 0, NaN, Infinity, NaN, NaN, Infinity);
near(point.x, 200, 'invalid dimensions x'); near(point.y, 400, 'invalid dimensions y');
// A 3x display must share explicit integer-pixel image dimensions with every overlay.
// These fixtures are physical image boxes: portrait 1080x1315 px, landscape 887x1080 px.
let fitted = M.fitted(360, 600, 5560, 6770, 3);
near(fitted.width * 3, 1080, 'portrait fitted physical width');
near(fitted.height * 3, 1315, 'portrait fitted physical height');
point = M.point(360, 600, 5560, 6770, 0, 0, 1, 0, 0, 3);
near(point.x, 0, 'pixel-aligned portrait left edge');
near(point.y, 80 + 5 / 6, 'pixel-aligned portrait top letterbox');
point = M.point(360, 600, 5560, 6770, 1, 1, 1, 0, 0, 3);
near(point.x, 360, 'pixel-aligned portrait right edge');
near(point.y, 519 + 1 / 6, 'pixel-aligned portrait bottom letterbox');
fitted = M.fitted(600, 360, 5560, 6770, 3);
near(fitted.width * 3, 887, 'landscape fitted physical width');
near(fitted.height * 3, 1080, 'landscape fitted physical height');
point = M.point(600, 360, 5560, 6770, 0, 0, 1, 0, 0, 3);
near(point.x, 152 + 1 / 6, 'pixel-aligned landscape left letterbox'); near(point.y, 0, 'landscape top edge');
for (const ratio of [1, 1.25, 2, 2.625, 3, 4]) for (const [w, h] of [[360, 600], [600, 360]]) {
  fitted = M.fitted(w, h, 5560, 6770, ratio);
  near(fitted.width * ratio, Math.round(fitted.width * ratio), 'fitted width is a whole physical pixel');
  near(fitted.height * ratio, Math.round(fitted.height * ratio), 'fitted height is a whole physical pixel');
  assert.ok(fitted.width <= w + .5 / ratio && fitted.height <= h + .5 / ratio, 'fitting can exceed the view by at most half a pixel');
  view = M.focus(w, h, 5560, 6770, .4, .6, 10, ratio);
  point = M.point(w, h, 5560, 6770, .4, .6, view.scale, view.offsetX, view.offsetY, ratio);
  near(point.x, w / 2, 'pixel-aligned focus shares marker x');
  near(point.y, h / 2, 'pixel-aligned focus shares marker y');
}
// Legacy callers and unavailable/invalid density preserve the continuous fit; no NaN is introduced.
const continuous = M.fitted(360, 600, 5560, 6770);
assert.notEqual(continuous.height * 3, 1315);
for (const ratio of [0, -1, NaN, Infinity]) {
  fitted = M.fitted(360, 600, 5560, 6770, ratio);
  near(fitted.width, continuous.width, 'unavailable density preserves continuous width');
  near(fitted.height, continuous.height, 'unavailable density preserves continuous height');
}
fitted = M.fitted(0, 600, 5560, 6770, 3);
near(fitted.width, 0, 'pre-layout pixel-aligned width'); near(fitted.height, 0, 'pre-layout pixel-aligned height');
console.log('PASS map viewport: contain geometry and legacy behavior; physical-pixel aligned portrait/landscape fitting at six densities; shared focus/marker transforms through 1000%, boundary clamping, zoom/pan and invalid layout');
