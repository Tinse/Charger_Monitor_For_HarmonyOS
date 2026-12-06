// Exercise the actual material gate with independent platform capability outcomes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.join(__dirname, '../entry/src/main/ets/pages');
function compile(relative, requireModule, extras = {}) {
  const filename = path.join(root, relative);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  }).outputText;
  const state = { exports: {} };
  new vm.Script(output, { filename }).runInNewContext({ module: state, exports: state.exports, require: requireModule, ...extras });
  return state.exports;
}
function fixture(supported, throws = false) {
  let probes = 0;
  const created = [];
  const empty = Object.freeze({ kind: 'empty' });
  const thick = Symbol('ULTRA_THICK');
  class ImmersiveMaterial {
    constructor(options) { this.options = options; created.push(this); }
  }
  const uiMaterial = {
    Material: { empty }, ImmersiveMaterial, ImmersiveStyle: { ULTRA_THICK: thick },
    isImmersiveMaterialSupported() { probes++; if (throws) throw new Error('probe unavailable'); return supported; }
  };
  const { SystemMaterials: material } = compile('theme/SystemMaterials.ets', name => {
    assert.equal(name, '@kit.ArkUI'); return { uiMaterial };
  });
  return { material, created, empty, thick, probes: () => probes };
}
for (const [supported, throws] of [[false,false],[false,true],[true,false]]) {
  const f = fixture(supported, throws);
  assert.equal(f.material.enabled(false), false);
  assert.equal(f.material.control(false), f.empty);
  assert.equal(f.material.overlay(false), f.empty);
  assert.equal(f.probes(), 0, 'an off switch never probes or constructs a system material');
  assert.equal(f.created.length, 0);
  assert.equal(f.material.enabled(true), supported && !throws);
  assert.equal(f.probes(), 1);
  if (!supported || throws) {
    for (let i = 0; i < 3; i++) {
      assert.equal(f.material.control(true), f.empty, 'unsupported controls use the native empty material');
      assert.equal(f.material.overlay(true), f.empty, 'unsupported sheets/menus use the native empty material');
      assert.equal(f.material.enabled(true), false);
    }
    assert.equal(f.probes(), 1, 'unsupported/failed capability probes are cached');
    assert.equal(f.created.length, 0, 'unsupported or throwing platforms cannot instantiate immersive materials');
  } else {
    const control = f.material.control(true), overlay = f.material.overlay(true);
    assert.notEqual(control, overlay, 'control and overlay material caches are distinct');
    assert.equal(control.options, undefined, 'controls use the native default style');
    assert.equal(overlay.options.style, f.thick, 'overlay surfaces explicitly use ULTRA_THICK');
    assert.equal(f.created.length, 2);
    for (let i = 0; i < 3; i++) {
      assert.equal(f.material.control(true), control);
      assert.equal(f.material.overlay(true), overlay);
      assert.equal(f.material.control(false), f.empty);
      assert.equal(f.material.overlay(false), f.empty);
    }
    assert.equal(f.probes(), 1, 'capability is cached across repeated access and setting toggles');
    assert.equal(f.created.length, 2, 'toggling off/on reuses successful material instances');
  }
}
// Reverse creation order must not contaminate the independent control and popup caches.
const reverse = fixture(true);
const firstOverlay = reverse.material.overlay(true), secondControl = reverse.material.control(true);
assert.notEqual(firstOverlay, secondControl);
assert.equal(firstOverlay.options.style, reverse.thick);
assert.equal(secondControl.options, undefined);
assert.equal(reverse.material.overlay(true), firstOverlay);
assert.equal(reverse.material.control(true), secondControl);
assert.equal(reverse.probes(), 1);

const BlurStyle = Object.freeze({ COMPONENT_THIN: Symbol('thin'), NONE: Symbol('none') });
const ThemeColorMode = Object.freeze({ DARK: Symbol('dark'), LIGHT: Symbol('light') });
const { FloatingSurface } = compile('theme/FloatingSurface.ets', name => {
  throw new Error(`Unexpected runtime dependency ${name}`);
}, { BlurStyle, ThemeColorMode });
for (const [background, mode] of [['#000000',ThemeColorMode.DARK],['#F1F3F5',ThemeColorMode.LIGHT]]) {
  const theme = Object.freeze({ background });
  const opaqueMode = FloatingSurface.color(theme, false), blurredMode = FloatingSurface.color(theme, true);
  for (const color of [opaqueMode, blurredMode]) {
    assert.match(color, /^#[0-9a-f]{8}$/i, 'surface color uses an ARGB background alpha');
    const alpha = parseInt(color.slice(1,3),16);
    assert.ok(alpha > 0 && alpha < 255, 'both settings retain a visible translucent background');
  }
  assert.equal(opaqueMode.slice(3), blurredMode.slice(3), 'setting changes alpha, not the theme surface tint');
  assert.ok(parseInt(blurredMode.slice(1,3),16) < parseInt(opaqueMode.slice(1,3),16), 'blurred mode exposes more of its backdrop');
  assert.equal(FloatingSurface.mode(theme), mode, 'backdrop uses the explicit matching color mode');
}
assert.equal(FloatingSurface.blur(false), BlurStyle.NONE, 'off fully disables the backdrop blur');
assert.equal(FloatingSurface.blur(true), BlurStyle.COMPONENT_THIN);
// Verify that map panels apply alpha only to the backdrop, preserving legible foreground content.
for (const [file,id] of [['components/MapViewerUI.ets','mapFocusPanel'],['components/MapStatusOverlay.ets','mapStatusPanel']]) {
  const source = fs.readFileSync(path.join(root,file),'utf8');
  const at = source.indexOf(`.id('${id}')`);
  assert.ok(at >= 0);
  const tail = source.slice(at), end = tail.search(/\n\s*}/);
  assert.ok(end > 0);
  const panel = tail.slice(0,end);
  assert.match(panel,/\.backgroundColor\(FloatingSurface\.color\(this\.theme, this\.hdsImmersiveEnabled\)\)/);
  assert.match(panel,/\.backgroundBlurStyle\(FloatingSurface\.blur\(this\.hdsImmersiveEnabled\)/);
  assert.ok(!panel.includes('.opacity('), `${id} must not fade its text and controls with the background`);
}
console.log('PASS system materials: opt-in gates, supported/unsupported/throwing platform probes, per-style cached materials, empty fallback, translucent themed backdrops and blur-off behavior');
