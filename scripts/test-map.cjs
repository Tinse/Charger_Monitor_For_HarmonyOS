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
assert.equal(M.focus(400, 800, 5560, 6770, 0.5, 0.5, 99).scale, 5);
assert.equal(M.focus(400, 800, 5560, 6770, 0.5, 0.5, -1).scale, 0.5);
point = M.point(400, 800, 2000, 1000, 0.75, 0.75, 2, 0, 0);
near(point.x, 400, 'zoom preserves horizontal source position'); near(point.y, 500, 'zoom preserves vertical source position');
// First layout and malformed dimensions never inject NaN into ArkUI offsets.
view = M.focus(0, 0, 5560, 6770, 0.1, 0.2, 4);
near(view.offsetX, 0, 'pre-layout x'); near(view.offsetY, 0, 'pre-layout y');
view = M.focus(400, 800, 0, 0, NaN, Infinity, NaN);
assert.ok(Object.values(view).every(Number.isFinite));
point = M.point(400, 800, 0, 0, NaN, Infinity, NaN, NaN, Infinity);
near(point.x, 200, 'invalid dimensions x'); near(point.y, 400, 'invalid dimensions y');
console.log('PASS map viewport: contain letterboxing, portrait/landscape focus, boundary clamping, scale limits, marker alignment during zoom/pan and initial layout');
