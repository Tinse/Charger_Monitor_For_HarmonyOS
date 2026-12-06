const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require(path.join(process.env.DEVECO_CLI_STUDIO_PATH,'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root=path.join(__dirname,'../entry/src/main/ets/pages');
let now=100000;const timers=new Map(),requests=[],snapshots=new Map();let tid=0;
const service={getSnapshot:id=>snapshots.get(id)||null,fetchStationsForConfig:(config,progress,force,proceed,manual)=>new Promise(resolve=>requests.push({config,progress,force,proceed,manual,resolve}))};
let preference=undefined,disk=undefined,failFlush=false;
const prefStore={get:async(_key,fallback)=>preference===undefined?fallback:preference,
put:async(_key,value)=>{preference=value},flush:async()=>{if(failFlush){failFlush=false;throw Error('disk')}disk=preference}};
const modules=new Map();
function load(file){
 if(modules.has(file))return modules.get(file);
 let source=fs.readFileSync(file,'utf8');
 if(file.endsWith('MapStatusOverlay.ets'))source=source.slice(0,source.indexOf('  build() {'))+'\n}';
 source=source.replace('@Component','').replace('export struct','export class').replace(/@Watch\('[^']+'\)\s*/g,'').replace(/@(Prop|State)\s*/g,'');
 const module={exports:{}};
 const requireLocal=name=>name==='@kit.ArkData'?{preferences:{getPreferences:async()=>prefStore}}:name.endsWith('/StationService')?{StationService:service}:name.endsWith('/ThemeManager')?{ThemeManager:{getDarkColors:()=>({})}}:load(path.resolve(path.dirname(file),name+'.ets'));
 const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{exports:module.exports,module,require:requireLocal,Date:{now:()=>now},setInterval:cb=>{timers.set(++tid,cb);return tid},clearInterval:id=>timers.delete(id)});
 modules.set(file,module.exports);return module.exports;
}
const {MapPoleStatus}=load(path.join(root,'utils/MapPoleStatus.ets'));
const snap={station:{id:56924,name:'street',outlets:[{serial:1,status:1},{serial:2,status:2},{serial:3,status:3}]},fetchedAt:now,generation:1,confirmed:true,fromDisk:false};
const rows=MapPoleStatus.build([56924,56924,74677,123],[snap],now);
assert.equal(rows.length,8);assert.equal(rows[0].first,1);assert.equal(rows[0].second,2);assert.equal(rows[1].first,3);assert.equal(rows[1].second,0);
assert.equal(MapPoleStatus.build([51641],[],now)[0].angle,-69,'street station 5 follows its distinct pole arrangement');
assert.equal(rows[4].angle,-54);assert.equal(rows[0].angle,21);
for(const bad of [{...snap,fromDisk:true},{...snap,confirmed:false},{...snap,fetchedAt:now-30000},{...snap,fetchedAt:now+1}])assert.equal(MapPoleStatus.build([56924],[bad],now)[0].first,0);
assert.equal(MapPoleStatus.color(99),MapPoleStatus.color(0));
const {MapStatusOverlay}=load(path.join(root,'components/MapStatusOverlay.ets'));
async function main(){
 const {MapOverlaySettings}=load(path.join(root,'services/MapOverlaySettings.ets'));
 assert.equal(await MapOverlaySettings.load({}),45);preference='invalid';assert.equal(await MapOverlaySettings.load({}),45);
 assert.equal(MapOverlaySettings.normalize(-20),0);assert.equal(MapOverlaySettings.normalize(200),100);assert.equal(MapOverlaySettings.normalize(NaN),45);
 await MapOverlaySettings.save({},100,45);assert.equal(disk,100);assert.equal(await MapOverlaySettings.load({}),100);
 failFlush=true;await assert.rejects(MapOverlaySettings.save({},0,100));assert.equal(preference,100);assert.equal(disk,100);
 const ui=new MapStatusOverlay();ui.stationIds=[56924];snapshots.set(56924,snap);ui.aboutToAppear();assert.equal(requests.length,0);
 ui.isActive=true;ui.sync();assert.equal(requests.length,1);assert.equal(timers.size,1);assert.equal(ui.poles[0].first,1);
 assert.equal(requests[0].force,true);assert.equal(requests[0].manual,false,'automatic force-network respects retry backoff');ui.sync();assert.equal(requests.length,1);
 requests[0].progress({completed:1,failed:0});assert.equal(ui.completed,1);
 ui.isActive=false;ui.sync();assert.equal(timers.size,0);assert.equal(requests[0].proceed(),false);
 ui.isActive=true;ui.sync();assert.equal(requests.length,2);requests[0].resolve();await Promise.resolve();await Promise.resolve();assert.equal(ui.loading,true,'old completion cannot clear new loading');
 requests[1].resolve();await Promise.resolve();await Promise.resolve();assert.equal(ui.loading,false);
 now+=30000;[...timers.values()][0]();assert.equal(ui.poles[0].first,0,'cached free state expires without network success');assert.equal(requests.length,3);
 ui.stationIds=[74677];ui.sync();assert.equal(requests[2].proceed(),false);assert.equal(requests.length,4);assert.equal(ui.poles[0].stationId,74677);
 ui.aboutToDisappear();assert.equal(timers.size,0);assert.equal(requests[3].proceed(),false);
 console.log('PASS map status: separate paired sockets, region filter, stale/missing/disk states, deduplication, progressive refresh, background/config cancellation, late completion, automatic retry policy');
}
main().catch(e=>{console.error(e);process.exitCode=1});
