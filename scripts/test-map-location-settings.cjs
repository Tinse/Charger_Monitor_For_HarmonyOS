// Exercise the actual preference service with separate shared cache and disk state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const filename = path.join(__dirname, '../entry/src/main/ets/pages/services/MapLocationSettings.ets');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;
const KEY = 'live_location_enabled';
const STORE = 'map_location_settings';

function fixture(options = {}) {
  let disk = new Map(Object.prototype.hasOwnProperty.call(options, 'value') ? [[KEY, options.value]] : []);
  let cache = new Map(disk);
  const calls = [];
  let putCount = 0, flushCount = 0;
  let releaseFlush;
  const store = {
    async get(key, defaultValue) {
      calls.push(['get', key, defaultValue]);
      if (options.readError) throw new Error('read unavailable');
      return cache.has(key) ? cache.get(key) : defaultValue;
    },
    async put(key, value) {
      calls.push(['put', key, value]);
      ++putCount;
      if (options.putError && putCount === 1) {
        if (options.mutateBeforePutError) cache.set(key, value);
        throw new Error('put unavailable');
      }
      cache.set(key, value);
    },
    async flush() {
      calls.push(['flush']);
      ++flushCount;
      if (options.flushError && flushCount === 1) throw new Error('flush unavailable');
      if (options.deferFlush && flushCount === 1) await new Promise(resolve => { releaseFlush = resolve; });
      disk = new Map(cache);
    }
  };
  const module = { exports: {} };
  const context = { applicationInfo: { accessTokenId: 42 }, locationPermissionGranted: options.permissionGranted === true };
  new vm.Script(compiled, { filename }).runInNewContext({
    module, exports: module.exports, console,
    require(name) {
      assert.equal(name, '@kit.ArkData', 'setting must not depend on location permission or sensors');
      return { preferences: { async getPreferences(actualContext, name) {
        assert.equal(actualContext, context);
        assert.equal(name, STORE);
        calls.push(['open', name]);
        if (options.openError) throw new Error('store unavailable');
        return store;
      } } };
    }
  });
  return { settings: module.exports.MapLocationSettings, context, calls, store,
    diskValue: () => disk.get(KEY), cacheValue: () => cache.get(KEY),
    restart: () => { cache = new Map(disk); },
    releaseFlush: () => releaseFlush()
  };
}

async function defaultsAndReads() {
  for (const permissionGranted of [false, true]) {
    const f = fixture({ permissionGranted });
    assert.equal(await f.settings.load(f.context), false, 'new and existing authorized users must opt in');
    assert.equal(f.diskValue(), undefined, 'loading defaults must not write preferences');
  }
  for (const value of [false, true, 'true', 'false', 1, 0, null, undefined, [], {}]) {
    const f = fixture({ value });
    assert.equal(await f.settings.load(f.context), value === true, 'only a boolean true enables location');
  }
  for (const options of [{ readError: true }, { openError: true }]) {
    const f = fixture(options);
    await assert.rejects(f.settings.load(f.context), /unavailable/, 'storage failures remain retryable');
    assert.equal(f.calls.some(call => call[0] === 'put'), false);
  }
}

async function persistence() {
  const f = fixture();
  await f.settings.save(f.context, true, false);
  f.restart();
  assert.equal(await f.settings.load(f.context), true);
  await f.settings.save(f.context, false, true);
  f.restart();
  assert.equal(await f.settings.load(f.context), false);
  assert.equal(f.calls.filter(call => call[0] === 'put').length, 2);
  assert.equal(f.calls.filter(call => call[0] === 'flush').length, 2);

  const deferred = fixture({ deferFlush: true });
  let saved = false;
  const pending = deferred.settings.save(deferred.context, true, false).then(() => { saved = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved, false, 'saving must wait for the durable flush');
  assert.equal(deferred.diskValue(), undefined);
  deferred.releaseFlush();
  await pending;
  assert.equal(deferred.diskValue(), true);
}

async function failedSavesRestorePrevious() {
  for (const previous of [false, true]) {
    for (const options of [{ putError: true }, { putError: true, mutateBeforePutError: true }, { flushError: true }]) {
      const f = fixture({ ...options, value: previous });
      await assert.rejects(f.settings.save(f.context, !previous, previous), /实时定位设置保存失败/);
      assert.equal(f.cacheValue(), previous, 'failed save must restore shared cache');
      await f.store.flush();
      f.restart();
      assert.equal(await f.settings.load(f.context), previous, 'later flush must not persist failed toggle');
    }
  }
  const inaccessible = fixture({ openError: true });
  await assert.rejects(inaccessible.settings.save(inaccessible.context, true, false), /实时定位设置保存失败/);
  assert.equal(inaccessible.calls.length, 1, 'failed store open must not attempt a write');
}

(async () => {
  await defaultsAndReads();
  await persistence();
  await failedSavesRestorePrevious();
  console.log('Map location settings: defaults, persistence, read errors and failed-save rollback passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
