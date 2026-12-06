// Execute the real page controller methods with controllable preference I/O.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const filename = path.join(__dirname, '../entry/src/main/ets/pages/Index.ets');
const source = fs.readFileSync(filename, 'utf8').replace(/\r\n/g, '\n');
const firstMethod = source.indexOf('  private async loadLocationSettings(');
const endMethods = source.indexOf('  @State mapTransparency:', firstMethod);
assert.ok(firstMethod > 0 && endMethods > firstMethod, 'locate actual location controller methods');
const methods = source.slice(firstMethod, endMethods);
assert.ok(methods.includes('private async setLiveLocationEnabled('));
const fields = ['liveLocationEnabled', 'locationSettingsBusy', 'locationSettingsReadError', 'locationSettingsRevision', 'locationSettingsVersion']
  .map(name => {
    const match = source.match(new RegExp(`(?:@State |private )${name}: (?:boolean|number) = [^;]+;`));
    assert.ok(match, `controller field ${name} exists`);
    return match[0].replace('@State ', '');
  }).join('\n');
const compiled = ts.transpileModule(`class LocationProbe { ${fields}\n${methods} } globalThis.LocationProbe = LocationProbe;`, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fixture() {
  const reads = [], writes = [], toasts = [];
  const host = {}, ui = { getHostContext: () => host };
  const sandbox = {
    MapLocationSettings: {
      load(context) {
        assert.equal(context, host);
        const request = deferred();
        reads.push(request);
        return request.promise;
      },
      save(context, enabled, previous) {
        assert.equal(context, host);
        const request = deferred();
        writes.push({ enabled, previous, ...request });
        return request.promise;
      }
    },
    ErrorHandler: { showToast(context, message) { assert.equal(context, ui); toasts.push(message); } }
  };
  vm.runInNewContext(compiled, sandbox, { filename });
  const page = new sandbox.LocationProbe();
  page.getUIContext = () => ui;
  return { page, reads, writes, toasts };
}

function state(page) {
  return [page.liveLocationEnabled, page.locationSettingsBusy, page.locationSettingsReadError];
}

async function loadsAndRetry() {
  for (const enabled of [false, true]) {
    const f = fixture();
    assert.deepEqual(state(f.page), [false, true, false], 'startup is disabled while loading');
    assert.equal(f.page.locationSettingsRevision, 0);
    await f.page.setLiveLocationEnabled(true);
    assert.equal(f.writes.length, 0, 'initial loading blocks toggles');
    assert.equal(f.page.locationSettingsRevision, 0, 'ignored toggles do not rebuild the switch');
    const loading = f.page.loadLocationSettings();
    assert.deepEqual(state(f.page), [false, true, false]);
    f.reads[0].resolve(enabled);
    await loading;
    assert.deepEqual(state(f.page), [enabled, false, false]);
  }

  const f = fixture();
  f.page.liveLocationEnabled = true;
  const failed = f.page.loadLocationSettings();
  assert.deepEqual(state(f.page), [false, true, false], 'reloading immediately closes the location gate');
  f.reads[0].reject(new Error('read unavailable'));
  await failed;
  assert.deepEqual(state(f.page), [false, false, true], 'a storage error is distinct from an unset preference');
  await f.page.setLiveLocationEnabled(true);
  assert.equal(f.writes.length, 0, 'failed reads cannot overwrite unknown stored consent');
  const retry = f.page.loadLocationSettings();
  assert.deepEqual(state(f.page), [false, true, false], 'retry clears the error while keeping location off');
  f.reads[1].resolve(true);
  await retry;
  assert.deepEqual(state(f.page), [true, false, false]);
}

async function savesAndBusyGuard() {
  for (const previous of [false, true]) {
    const f = fixture();
    f.page.locationSettingsBusy = false;
    f.page.liveLocationEnabled = previous;
    await f.page.setLiveLocationEnabled(previous);
    assert.equal(f.writes.length, 0, 'unchanged switches do not write');
    assert.equal(f.page.locationSettingsRevision, 0);

    const saving = f.page.setLiveLocationEnabled(!previous);
    assert.deepEqual(state(f.page), [previous, true, false], 'state changes only after the preference flush resolves');
    assert.equal(f.page.locationSettingsRevision, 0, 'pending save does not rebuild the switch');
    assert.equal(f.writes[0].enabled, !previous);
    assert.equal(f.writes[0].previous, previous, 'save receives the rollback value');
    await f.page.setLiveLocationEnabled(!previous);
    await f.page.setLiveLocationEnabled(previous);
    assert.equal(f.writes.length, 1, 'busy controller serializes both repeated and opposite requests');
    assert.equal(f.page.locationSettingsRevision, 0, 'busy guard does not consume a revision');
    f.writes[0].resolve();
    await saving;
    assert.deepEqual(state(f.page), [!previous, false, false]);
    assert.equal(f.page.locationSettingsRevision, 1, 'successful save rebuilds the switch using saved state');

    const failed = f.page.setLiveLocationEnabled(previous);
    f.writes[1].reject(new Error('flush failed'));
    await failed;
    assert.deepEqual(state(f.page), [!previous, false, false], 'failed save retains the last saved switch value');
    assert.equal(f.page.locationSettingsRevision, 2, 'failed save rebuilds the native switch to undo its optimistic visual change');
    assert.equal(f.toasts.length, 1);
    assert.match(f.toasts[0], /保存失败.*重试/);
  }
}

async function staleOperations() {
  for (const fail of [false, true]) {
    const f = fixture();
    const first = f.page.loadLocationSettings();
    const latest = f.page.loadLocationSettings();
    const before = state(f.page);
    if (fail) f.reads[0].reject(new Error('stale read failure'));
    else f.reads[0].resolve(true);
    await first;
    assert.deepEqual(state(f.page), before, 'old read cannot update the value, error or busy state of a newer read');
    assert.equal(f.page.locationSettingsRevision, 0, 'stale read cannot rebuild a switch');
    f.reads[1].resolve(false);
    await latest;
    assert.deepEqual(state(f.page), [false, false, false]);
  }
  // A stale read arriving after the latest read must not overwrite its result either.
  const reordered = fixture();
  const oldRead = reordered.page.loadLocationSettings();
  const newRead = reordered.page.loadLocationSettings();
  reordered.reads[1].resolve(false);
  await newRead;
  reordered.reads[0].resolve(true);
  await oldRead;
  assert.deepEqual(state(reordered.page), [false, false, false]);

  for (const operation of ['read', 'save']) {
    for (const fail of [false, true]) {
      const f = fixture();
      f.page.locationSettingsBusy = false;
      const pending = operation === 'read' ? f.page.loadLocationSettings() : f.page.setLiveLocationEnabled(true);
      f.page.locationSettingsVersion++; // aboutToDisappear invalidates in-flight work.
      const before = state(f.page);
      const beforeRevision = f.page.locationSettingsRevision;
      const request = operation === 'read' ? f.reads[0] : f.writes[0];
      if (fail) request.reject(new Error('operation finished after disposal'));
      else request.resolve(true);
      await pending;
      assert.deepEqual(state(f.page), before, 'disposed page ignores old promise completion');
      assert.equal(f.page.locationSettingsRevision, beforeRevision, 'disposed page ignores old switch rebuilds');
      assert.equal(f.toasts.length, 0, 'disposed page does not display stale failure toasts');
    }
  }
  for (const fail of [false, true]) {
    const f = fixture();
    f.page.locationSettingsBusy = false;
    const saving = f.page.setLiveLocationEnabled(true);
    const loading = f.page.loadLocationSettings();
    if (fail) f.writes[0].reject(new Error('stale write failure'));
    else f.writes[0].resolve();
    await saving;
    assert.deepEqual(state(f.page), [false, true, false], 'new read supersedes an old write without clearing its busy state');
    assert.equal(f.page.locationSettingsRevision, 0, 'superseded save must not rebuild a newer switch');
    assert.equal(f.toasts.length, 0);
    f.reads[0].resolve(false);
    await loading;
    assert.deepEqual(state(f.page), [false, false, false]);
  }
}

function wiring() {
  const map = source.slice(source.indexOf('MapViewerUI({'), source.indexOf(".tabBar(this.tabBuilder(1, '地图'))"));
  assert.match(map, /liveLocationEnabled:\s*this\.liveLocationEnabled/);
  const settings = source.slice(source.indexOf('SettingsUI({'), source.indexOf(".tabBar(this.tabBuilder(2, '设置'))"));
  for (const prop of ['liveLocationEnabled', 'locationSettingsBusy', 'locationSettingsReadError', 'locationSettingsRevision']) {
    assert.match(settings, new RegExp(`${prop}:\\s*this\\.${prop}`), `SettingsUI receives ${prop}`);
  }
  assert.match(settings, /onLiveLocationChange:[\s\S]*?this\.setLiveLocationEnabled\(enabled\)/);
  assert.match(settings, /onRetryLocationSettings:[\s\S]*?this\.loadLocationSettings\(\)/);
  const appear = source.slice(source.indexOf('  aboutToAppear()'), source.indexOf('  aboutToDisappear()'));
  assert.match(appear, /this\.loadLocationSettings\(\)/, 'page startup loads persisted consent');
  const disappear = source.slice(source.indexOf('  aboutToDisappear()'), source.indexOf('  onForegroundChanged()'));
  assert.match(disappear, /this\.locationSettingsVersion\+\+/, 'page disposal invalidates async location settings callbacks');
}

function switchRevisionKeys() {
  const settingsSource = fs.readFileSync(path.join(__dirname, '../entry/src/main/ets/pages/components/SettingsUI.ets'), 'utf8');
  assert.match(settingsSource, /@Param locationSettingsRevision:\s*number\s*=\s*0/);
  const loop = settingsSource.match(/ForEach\(\[this\.locationSettingsRevision\][\s\S]*?\}, \(revision: number\) => String\(revision\)\)/);
  assert.ok(loop, 'location toggle uses the passed revision as its ForEach identity');
  assert.match(loop[0], /Toggle\(\{\s*type: ToggleType\.Switch, isOn: this\.liveLocationEnabled\s*\}\)/,
    'rebuilt toggle receives the persisted enabled state');
  const renderCode = ts.transpileModule(`globalThis.renderLocationToggle = function() { ${loop[0]}; };`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
  }).outputText;
  const nodes = new Map();
  let created = 0, currentKey;
  const sandbox = {
    ToggleType: { Switch: 'switch' },
    SystemMaterials: { control: () => undefined },
    ForEach(values, build, keyOf) {
      const nextKeys = new Set();
      for (const value of values) {
        const key = keyOf(value);
        nextKeys.add(key);
        if (!nodes.has(key)) { currentKey = key; build(value); }
      }
      for (const key of nodes.keys()) if (!nextKeys.has(key)) nodes.delete(key);
    },
    Toggle(options) {
      const node = { isOn: options.isOn, instance: ++created };
      nodes.set(currentKey, node);
      const chain = {};
      for (const method of ['systemMaterial', 'id', 'accessibilityText', 'responseRegion', 'enabled', 'selectedColor', 'onChange']) {
        chain[method] = () => chain;
      }
      return chain;
    }
  };
  vm.runInNewContext(renderCode, sandbox);
  const props = { locationSettingsRevision: 0, liveLocationEnabled: false, locationSettingsBusy: false,
    locationSettingsReadError: false, theme: { accent: '#000000' }, onLiveLocationChange() {} };
  sandbox.renderLocationToggle.call(props);
  const original = nodes.get('0');
  original.isOn = true; // Native switch changes visually before async persistence completes.
  sandbox.renderLocationToggle.call(props);
  assert.equal(created, 1, 'the same identity keeps the native switch instance');
  props.locationSettingsRevision++;
  sandbox.renderLocationToggle.call(props);
  assert.equal(created, 2, 'new revision gives ForEach a new native switch identity');
  assert.equal(nodes.has('0'), false, 'old switch identity is removed');
  assert.equal(nodes.get('1').isOn, false, 'failed save rebuilds from persisted false and clears optimistic true');
  props.liveLocationEnabled = true;
  props.locationSettingsRevision++;
  sandbox.renderLocationToggle.call(props);
  assert.equal(created, 3);
  assert.equal(nodes.get('2').isOn, true, 'successful save rebuilds from persisted true');
}

(async () => {
  wiring();
  switchRevisionKeys();
  await loadsAndRetry();
  await savesAndBusyGuard();
  await staleOperations();
  console.log('PASS map location controller: defaults, retry, durable toggles, revision-based switch restoration, busy guards, stale promises and UI/lifecycle wiring');
})().catch(error => { console.error(error); process.exitCode = 1; });
