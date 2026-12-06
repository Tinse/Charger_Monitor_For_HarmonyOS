const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.join(__dirname, '../entry/src/main/ets/pages');
const serviceSource = fs.readFileSync(path.join(root, 'services/MapRefreshSettings.ets'), 'utf8');
function compile(source, sandbox) {
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText, sandbox);
}
const source = fs.readFileSync(path.join(root, 'Index.ets'), 'utf8');
const block = source.slice(source.indexOf('  @State mapRefreshSeconds:'), source.indexOf('  // 系统深色模式变化回调'));
assert.ok(block.includes('saveMapRefresh'));
function deferred() { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; }
async function main() {
  let memory, disk, failRead=false, failFlush=false, puts=[];
  const store = { get: async (_key,fallback) => { if(failRead)throw Error('read'); return memory === undefined ? fallback : memory; },
    put: async (_key,value) => { puts.push(value); memory=value; }, flush: async () => { if(failFlush){ failFlush=false; throw Error('flush'); } disk=memory; } };
  const module = {exports:{}};
  compile(serviceSource, {exports:module.exports,module,require:name => name === '@kit.ArkData' ? {preferences:{getPreferences:async()=>store}} : {}});
  const service = module.exports.MapRefreshSettings;
  assert.equal(await service.load({}),15);
  for(const value of [5,10,15,30,60]) { assert.equal(service.normalize(value),value); await service.save({},value,15); assert.equal(disk,value); assert.equal(await service.load({}),value); }
  for(const value of [0,-5,3,7,600,NaN,Infinity]) assert.equal(service.normalize(value),15);
  for(const value of ['60',null,{},20]) { memory=value; assert.equal(await service.load({}),15); }
  memory=30;disk=30;failFlush=true;await assert.rejects(service.save({},5,30));assert.equal(memory,30);assert.equal(disk,30);
  failRead=true;await assert.rejects(service.load({}));failRead=false;
  function fixture() {
    const reads=[],writes=[],toasts=[];const host={};const ui={getHostContext:()=>host};
    const sandbox={MapRefreshSettings:{normalize:service.normalize.bind(service),load:context=>{assert.equal(context,host);const d=deferred();reads.push(d);return d.promise;},
      save:(context,value,previous)=>{assert.equal(context,host);const d=deferred();writes.push({value,previous,...d});return d.promise;}},
      ErrorHandler:{showToast:(context,message)=>{assert.equal(context,ui);toasts.push(message);}}};
    compile('class RefreshProbe {'+block.replace(/@State /g,'')+'} globalThis.RefreshProbe=RefreshProbe;',sandbox);
    const page=new sandbox.RefreshProbe();page.getUIContext=()=>ui;return {page,reads,writes,toasts};
  }
  const f=fixture();assert.equal(f.page.mapRefreshSeconds,15);
  await f.page.saveMapRefresh(5);assert.equal(f.writes.length,0,'blocked during initial read');
  let pending=f.page.loadMapRefresh();f.reads[0].reject(Error('read'));await pending;
  assert.equal(f.page.mapRefreshReadError,true);assert.equal(f.page.mapRefreshBusy,false);
  await f.page.saveMapRefresh(10);assert.equal(f.writes.length,0,'unknown stored value is not overwritten');
  pending=f.page.loadMapRefresh();f.reads[1].resolve(30);await pending;assert.equal(f.page.mapRefreshSeconds,30);assert.equal(f.page.mapRefreshReadError,false);
  pending=f.page.saveMapRefresh(5);assert.equal(f.page.mapRefreshSeconds,30,'effective interval changes only after flush');assert.equal(f.page.mapRefreshBusy,true);
  await f.page.saveMapRefresh(60);assert.equal(f.writes.length,1,'ignore concurrent writes');
  f.writes[0].reject(Error('write'));await pending;assert.equal(f.page.mapRefreshSeconds,30);assert.equal(f.toasts.length,1);
  pending=f.page.saveMapRefresh(10);assert.equal(f.writes[1].previous,30);f.writes[1].resolve();await pending;assert.equal(f.page.mapRefreshSeconds,10);
  await f.page.saveMapRefresh(10);assert.equal(f.writes.length,2,'unchanged selection does not write');
  pending=f.page.loadMapRefresh();const newer=f.page.loadMapRefresh();f.reads[3].resolve(60);await newer;f.reads[2].resolve(5);await pending;assert.equal(f.page.mapRefreshSeconds,60,'late read cannot revert newer choice');
  pending=f.page.saveMapRefresh(15);f.page.mapRefreshVersion++;f.writes[2].resolve();await pending;assert.equal(f.page.mapRefreshSeconds,60,'destroyed owner does not apply stale completion');
  assert.match(source,/this\.loadMapRefresh\(\);/);assert.match(source,/this\.mapRefreshVersion\+\+;/);
  assert.match(source,/mapRefreshSeconds: this\.mapRefreshSeconds, mapTransparency:/,'MapViewer receives setting');
  const settings=fs.readFileSync(path.join(root,'components/SettingsUI.ets'),'utf8');
  assert.match(settings,/ForEach\(MapRefreshSettings\.OPTIONS/);assert.match(settings,/enabled\(!this\.mapRefreshBusy && !this\.mapRefreshReadError\)/);
  assert.match(settings,/onClick\(\(\) => this\.onMapRefreshChange\(seconds\)\)/);assert.match(settings,/retryMapRefreshSettings/);
  console.log('PASS map refresh settings: allowed intervals, durable values, rollback, read retry, busy guards, stale promises and page wiring');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
