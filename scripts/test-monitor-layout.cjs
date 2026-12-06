const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(path.join(process.env.DEVECO_CLI_STUDIO_PATH, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.join(__dirname, '../entry/src/main/ets/pages');
let value, disk, failRead = false, failFlush = false;
const prefs = {
  get: async (_key, fallback) => { if (failRead) throw Error('read'); return value === undefined ? fallback : value; },
  put: async (_key, next) => { value = next; },
  flush: async () => { if (failFlush) { failFlush = false; throw Error('write'); } disk = value; }
};
function compile(source, requireModule) {
  const state = { exports: {} };
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(js, { module: state, exports: state.exports, require: requireModule });
  return state.exports;
}
const { MonitorLayoutSettings: Settings } = compile(fs.readFileSync(path.join(root, 'services/MonitorLayoutSettings.ets'), 'utf8'), () => ({preferences:{getPreferences:async()=>prefs}}));
const source = fs.readFileSync(path.join(root, 'components/ChargerMonitorUI.ets'), 'utf8');
function method(name) {
  const start = source.indexOf(`  private async ${name}(`), brace = source.indexOf('{', start);
  assert.ok(start >= 0);
  let depth = 1, end = brace + 1;
  while (depth && end < source.length) { if (source[end] === '{') depth++; if (source[end] === '}') depth--; end++; }
  return source.slice(start, end);
}
let heldRead, heldSave, reads = 0, saves = [], notices = [];
const service = {
  load: async context => { reads++; return heldRead ? await heldRead : Settings.load(context); },
  save: async (context, next, previous) => { saves.push({ next, previous }); if (heldSave) await heldSave; return Settings.save(context, next, previous); }
};
const { UI } = compile(`import { MonitorLayoutSettings } from 'settings';
import { ErrorHandler } from 'errors';
export class UI {
 compactMode = false; layoutBusy = true; layoutReadError = false; layoutVersion = 0; hasAppeared = true;
 getUIContext() { return {getHostContext:()=>({})}; }
 ${method('loadLayout')}
 ${method('toggleLayout')}
}`, name => name === 'settings' ? {MonitorLayoutSettings:service} : {ErrorHandler:{showToast:(_c,message)=>notices.push(message)}});
(async () => {
 assert.equal(await Settings.load({}), false, 'fresh install keeps original single-column layout');
 value = 'true'; assert.equal(await Settings.load({}), false, 'invalid stored values do not enable compact layout');
 value = false;
 const ui = new UI(); await ui.loadLayout(); assert.equal(ui.compactMode, false); assert.equal(ui.layoutBusy, false);
 await ui.toggleLayout(); assert.equal(ui.compactMode, true); assert.equal(disk, true);
 const reopened = new UI(); await reopened.loadLayout(); assert.equal(reopened.compactMode, true, 'reopen restores two columns');
 failFlush = true; await reopened.toggleLayout(); assert.equal(reopened.compactMode, true); assert.equal(disk, true); assert.equal(value, true); assert.equal(notices.length, 1);
 let finish; heldSave = new Promise(resolve=>finish=resolve);
 const pending = reopened.toggleLayout(); assert.equal(reopened.compactMode, true, 'rendered layout changes only after durable save');
 const before = saves.length; await reopened.toggleLayout(); assert.equal(saves.length, before, 'rapid clicks do not race writes');
 finish(); await pending; heldSave = undefined; assert.equal(reopened.compactMode, false); assert.equal(disk, false);
 failRead = true; const failed = new UI(); await failed.loadLayout(); assert.equal(failed.layoutReadError, true);
 const beforeRetry = saves.length; failRead = false; await failed.toggleLayout(); assert.equal(saves.length, beforeRetry, 'read-error button retries read without writing unknown settings'); assert.equal(failed.layoutReadError, false);
 let finishRead; heldRead = new Promise(resolve=>finishRead=resolve);
 const late = new UI(); const lateRead = late.loadLayout(); late.hasAppeared=false; late.layoutVersion++; finishRead(true); await lateRead;
 assert.equal(late.compactMode,false,'a late read cannot modify a disposed component'); heldRead=undefined;
 console.log('PASS monitor layout: default, durable reopen, invalid stored data, failed-write rollback, busy guard, read retry and disposed request isolation');
})().catch(error=>{console.error(error);process.exitCode=1});
