const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require(path.join(process.env.DEVECO_CLI_STUDIO_PATH,'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root=path.join(__dirname,'../entry/src/main/ets/pages');
let now=100000;const timers=new Map(),requests=[],catalogRequests=[],snapshots=new Map();let tid=0;
const service={getSnapshot:id=>snapshots.get(id)||null,fetchStationsForConfig:(config,progress,force,proceed,manual)=>new Promise((resolve,reject)=>requests.push({config,progress,force,proceed,manual,resolve,reject}))};
let preference=undefined,disk=undefined,failFlush=false;
const prefStore={get:async(_key,fallback)=>preference===undefined?fallback:preference,
put:async(_key,value)=>{preference=value},flush:async()=>{if(failFlush){failFlush=false;throw Error('disk')}disk=preference}};
const modules=new Map();
function load(file){
 if(modules.has(file))return modules.get(file);
 let source=fs.readFileSync(file,'utf8');
 if(file.endsWith('MapStatusOverlay.ets'))source=source.slice(0,source.indexOf('  @Builder'))+source.slice(source.indexOf('  private point('),source.indexOf('  build() {'))+'\n}';
 source=source.replace('@Component','').replace('export struct','export class').replace(/@Watch\('[^']+'\)\s*/g,'').replace(/@(Prop|State)\s*/g,'');
 const module={exports:{}};
 const requireLocal=name=>name==='@kit.NetworkKit'?{http:{}}:name==='@kit.ArkData'?{preferences:{getPreferences:async()=>prefStore}}:name.endsWith('/StationService')?{StationService:service}:name.endsWith('/CampusStationCatalog')?{CampusStationCatalog:{classify:(...args)=>load(path.join(root,'services/CampusStationCatalog.ets')).CampusStationCatalog.classify(...args),load:(force,proceed,progress)=>new Promise((resolve,reject)=>catalogRequests.push({force,proceed,progress,resolve,reject}))}}:name.endsWith('/SystemMaterials')?{SystemMaterials:{overlay:()=>undefined,enabled:()=>false}}:name.endsWith('/ThemeManager')?{ThemeManager:{getDarkColors:()=>({})}}:load(path.resolve(path.dirname(file),name+'.ets'));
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
// V1 ForEach closures retain their item when the key does not change. Execute the
// actual render key expressions so each visible field change invalidates that item.
function renderContract(){
 const source=fs.readFileSync(path.join(root,'components/MapStatusOverlay.ets'),'utf8');
 const ui=new MapStatusOverlay();
 function keys(parameter,type){
  const pattern=new RegExp(String.raw`}, \(${parameter}: ${type}\) => (.+)\)\r?\n`,'g');
  const found=[...source.matchAll(pattern)];assert.ok(found.length,`actual ${type} render keys exist`);
  return found.map(match=>{
   const code=ts.transpileModule(`(function(${parameter}: ${type}) { return ${match[1]}; })`,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
   const key=vm.runInNewContext(code);return item=>key.call(ui,item);
  });
 }
 const area={areaId:'street',areaName:'商业街',stationIds:[1],free:0,occupied:0,broken:0,unknown:8,total:8,confirmedStations:0,stationCount:1,missingStations:0,staleStations:1};
 const areaKeys=keys('area','MapAreaSummaryRow');assert.equal(areaKeys.length,2,'both sheet summary and map marker use refreshing keys');
 for(const key of areaKeys){
  const initial=key(area);
  for(const field of ['free','occupied','broken','unknown','confirmedStations','stationCount'])assert.notEqual(key({...area,[field]:area[field]+1}),initial,`${field} changes rerender region`);
  assert.notEqual(key({...area,areaId:'main-c'}),initial,'distinct regions cannot share a key');
 }
 const pole={id:'one',first:0,second:0};
 for(const key of keys('pole','MapPoleState')){
  assert.notEqual(key({...pole,first:1}),key(pole),'first outlet color updates');
  assert.notEqual(key({...pole,second:2}),key(pole),'second outlet color updates');
  assert.notEqual(key({...pole,id:'two'}),key(pole));
 }
 for(const key of keys('outlet','OutletDetail')){
  assert.notEqual(key({serial:1,status:1}),key({serial:1,status:2}),'open station sheet changes existing outlet status');
  assert.notEqual(key({serial:1,status:1}),key({serial:2,status:1}));
 }
 assert.match(source,/@State now: number/,'freshness clock must participate in rendering');
 console.log('PASS map render contracts: changing summary counts, coverage and socket status invalidates V1 item closures');
}

function attachmentTests(){
 const ui=new MapStatusOverlay();
 ui.campusMode=true;ui.viewWidth=360;ui.viewHeight=573;ui.pixelRatio=3;
 const areaIds=['street','main-c','research','innovation','innovation-d','basic','liren','startup','logistics','student-dining','westgate','physics','other'];
 const roster=areaIds.map((areaId,i)=>({stationId:200000+i,stationName:areaId,areaId,areaName:areaId}));
 const {MapAreaSummary}=load(path.join(root,'utils/MapAreaSummary.ets'));
 ui.summaries=MapAreaSummary.build(roster,[],now);
 const fit=Math.min(ui.viewWidth/ui.imageWidth,ui.viewHeight/ui.imageHeight);
 const fw=Math.round(ui.imageWidth*fit*ui.pixelRatio)/ui.pixelRatio;
 const fh=Math.round(ui.imageHeight*fit*ui.pixelRatio)/ui.pixelRatio;
 const close=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-8,`${label}: ${actual} != ${expected}`);
 let checked=0;
 for(const zoom of [.5,1,3.2,10]){
  ui.zoom=zoom;
  for(const [ox,oy] of [[0,0],[-411,327],[10000,-10000]]){
   ui.offsetX=ox;ui.offsetY=oy;
   for(const id of areaIds){
    const anchor=ui.areaAnchor(id);if (!anchor) { assert.equal(ui.areaVisible(id),false,'unmatched areas must not be placed on invented map positions'); continue; }
    close(ui.areaX(id),180+(anchor.x/ui.imageWidth-.5)*fw*zoom+ox,'x uses original map transform');
    close(ui.areaY(id),286.5+(anchor.y/ui.imageHeight-.5)*fh*zoom+oy,'y uses original map transform');
    close(ui.areaWidth(id),anchor.width*fw/ui.imageWidth*zoom,'width scales with source image');
    close(ui.areaHeight(id),anchor.height*fw/ui.imageWidth*zoom,'height scales with source image');
    assert.equal(ui.areaVisible(id),true,'offscreen geometry is not relocated to screen margins');
    const x=ui.areaX(id),y=ui.areaY(id);
    ui.topOffset=300;close(ui.areaX(id),x,'top panel does not displace area');close(ui.areaY(id),y,'no screen-space collision avoidance');
    ui.topOffset=12;checked++;
   }
  }
 }
 const source=fs.readFileSync(path.join(root,'components/MapStatusOverlay.ets'),'utf8');
 const geometry=source.slice(source.indexOf('  private areaAnchor('),source.indexOf('  private unlocatedOutlets('));
 assert.doesNotMatch(geometry,/placements|clamp/,'labels never clamp or float relative to viewport');
 console.log(`PASS image-attached areas: ${checked} original-coordinate, scale, pan and offscreen cases`);
}

async function intervalTests(){
 snapshots.clear();
 for(const seconds of [5,60]){
  const ui=new MapStatusOverlay();ui.refreshSeconds=seconds;ui.stationIds=[56924];ui.isActive=true;
  const start=now;ui.aboutToAppear();const initial=requests.at(-1);const count=requests.length;
  const station={id:56924,name:'street',outlets:[{serial:1,status:1},{serial:2,status:2}]};
  initial.progress({stationId:56924,station,fetchedAt:now,completed:1,failed:0});initial.resolve();await flush();
  assert.equal(ui.validFor(),Math.max(30000,seconds*2000));
  const tick=[...timers.values()].at(-1);
  now=start+seconds*1000-1;tick();assert.equal(requests.length,count,'no request before configured boundary');
  now++;tick();assert.equal(requests.length,count+1,'configured boundary starts one refresh');
  tick();now+=seconds*1000;tick();assert.equal(requests.length,count+1,'ongoing requests never overlap');
  const second=requests.at(-1);second.resolve();await flush();
  now=start+ui.validFor()-1;ui.updatePoles();assert.equal(ui.fresh(56924),true,'state survives full configured validity');assert.equal(ui.poles[0].first,1);
  now++;ui.updatePoles();assert.equal(ui.fresh(56924),false,'validity boundary is exclusive');assert.equal(ui.poles[0].first,0);assert.equal(ui.summaries[0].free,0);
  ui.aboutToDisappear();assert.equal(timers.size,0);
 }
 const ui=new MapStatusOverlay();ui.stationIds=[56924];ui.refreshSeconds=60;ui.isActive=true;ui.aboutToAppear();const first=requests.at(-1);first.resolve();await flush();const count=requests.length;
 ui.refreshSeconds=5;now+=5000;[...timers.values()].at(-1)();assert.equal(requests.length,count+1,'new setting takes effect without remount');
 ui.aboutToDisappear();assert.equal(timers.size,0);
 console.log('PASS configured map refresh: 5s/60s boundaries, non-reentry, live changes and minimum/two-cycle validity');
}

function outletCoverageTests(){
 const ui=new MapStatusOverlay();ui.campusMode=true;
 ui.roster=[{stationId:56924,stationName:'商业街2号',areaId:'street',areaName:'商业街'},
  {stationId:990001,stationName:'未来站1号',areaId:'other',areaName:'其他'},
  {stationId:74677,stationName:'主楼C区1号',areaId:'main-c',areaName:'主楼C区'}];
 ui.readings=ui.roster.map((row,i)=>({station:{id:row.stationId,name:row.stationName,outlets:(i===0?[1,2,7,8,9,13]:i===1?[1,2,3,5,12]:[1,2,3,4,5,6,7,8]).map(serial=>({serial,status:serial%3+1}))},fetchedAt:now,generation:1,confirmed:true,fromDisk:false}));
 ui.readings.forEach(row=>ui.pendingReadings.set(row.station.id,row));
 ui.updatePoles();
 let checked=0;
 for(const reading of ui.readings){
  const id=reading.station.id;
  const exact=new Set(ui.poles.filter(row=>row.stationId===id).flatMap(row=>[row.serial,row.serial+1]));
  const schematic=ui.unlocatedOutlets(id).map(outlet=>outlet.serial);
  for(const outlet of reading.station.outlets){
   assert.equal(Number(exact.has(outlet.serial))+Number(schematic.includes(outlet.serial)),1,'every returned outlet is either calibrated or explicitly unresolved');checked++;
  }
  assert.equal(new Set(schematic).size,schematic.length);
  if(schematic.length)assert.ok(ui.unlocatedStations().some(row=>row.stationId===id),'extra and uncalibrated outlets belong to their area panel');
 }
 assert.ok(ui.unlocatedOutlets(56924).some(outlet=>outlet.serial===13),'outlets beyond old eight-socket calibration are not dropped');
 const source=fs.readFileSync(path.join(root,'components/MapStatusOverlay.ets'),'utf8');
 ui.openUnlocated(); assert.equal(ui.selectedStations().length,2,'unknown and extra sockets remain queryable'); ui.openArea('main-c'); assert.equal(ui.onlyUnlocated,false); assert.equal(ui.selectedStations().length,1);
 console.log(`PASS calibrated/unresolved ownership: ${checked} returned outlets across calibrated, mixed and new stations`);
}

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
 await campusTests();
 await batchPublicationTests();
 renderContract();
 attachmentTests();
 await intervalTests();
 outletCoverageTests();
 console.log('PASS map status: separate paired sockets, region filter, stale/missing/disk states, deduplication, progressive refresh, background/config cancellation, late completion, automatic retry policy');
}
async function flush(){for(let i=0;i<5;i++)await Promise.resolve();}
async function campusTests(){
 snapshots.clear();
 const roster=Array.from({length:127},(_,i)=>({stationId:100000+i,stationName:`清水河测试${i}`,address:'',areaId:'test',areaName:'测试区'}));
 const ui=new MapStatusOverlay();ui.campusMode=true;ui.stationIds=[56924];ui.isActive=true;ui.aboutToAppear();
 assert.equal(ui.discovering,true);assert.equal(catalogRequests.length,1);
 const directory=catalogRequests.at(-1);directory.progress(1,80);assert.equal(ui.catalogProgress,'目录第1页 · 已找到80站');
 directory.resolve(roster);await flush();
 const request=requests.at(-1);
 assert.equal(Object.values(request.config).length,127,'whole-campus requests are not filtered to the 22 calibrated stations');
 assert.ok(Object.values(request.config).includes(100126));assert.equal(ui.total,127);
 const station={id:100126,name:'清水河测试126',outlets:[{serial:1,status:1},{serial:2,status:2},{serial:3,status:3}]};
 request.progress({stationId:100126,station,fetchedAt:now,generation:1,completed:1,failed:0});
 ui.updatePoles();
 assert.equal(ui.summaries[0].free,1);assert.equal(ui.summaries[0].occupied,1);assert.equal(ui.summaries[0].broken,1);
 assert.equal(ui.summaries[0].stationCount,127);assert.equal(ui.summaries[0].confirmedStations,1);
 assert.equal(ui.reading(100126).station.id,100126,'progress is retained when shared cache does not track this custom station');
 assert.equal(ui.poles.length,0,'uncalibrated stations never fabricate physical pole coordinates');assert.equal(ui.unlocatedOutlets(100126).length,3,'uncalibrated outlets remain accessible in the unresolved list');
 request.resolve();await flush();assert.equal(ui.loading,false);
 ui.refresh(false);const retry=requests.at(-1);
 retry.progress({stationId:100126,station:null,completed:1,failed:1});
 ui.updatePoles();
 assert.equal(ui.summaries[0].free,0,'failed refresh marks former free sockets unconfirmed');assert.equal(ui.summaries[0].unknown,3);
 retry.progress({stationId:100126,station,fetchedAt:now,generation:2,completed:2,failed:1});ui.updatePoles();assert.equal(ui.fresh(100126),true);
 now+=30000;ui.updatePoles();assert.equal(ui.summaries[0].free,0);assert.equal(ui.fresh(100126),false,'sheet and region summary expire together');
 ui.isActive=false;ui.sync();assert.equal(retry.proceed(),false);const previous=JSON.stringify(ui.readings);
 retry.progress({stationId:100126,station,fetchedAt:now,generation:3,completed:127,failed:0});retry.resolve();await flush();
 assert.equal(JSON.stringify(ui.readings),previous,'background completion cannot write readings');
 ui.isActive=true;ui.sync();const resumed=requests.at(-1);assert.equal(resumed.proceed(),true);
 ui.campusMode=false;ui.sync();assert.equal(resumed.proceed(),false);assert.equal(ui.roster.length,1);
 resumed.progress({stationId:100126,station,fetchedAt:now,generation:4,completed:127,failed:0});resumed.resolve();await flush();
 assert.equal(ui.reading(100126),undefined,'leaving whole-campus scope rejects old responses');assert.equal(ui.loading,true,'old completion cannot clear the ordinary-scope refresh');
 ui.aboutToDisappear();
 const failing=new MapStatusOverlay();failing.campusMode=true;failing.isActive=true;failing.aboutToAppear();
 catalogRequests.at(-1).reject(Error('offline'));await flush();assert.equal(failing.catalogError,true);assert.equal(failing.loading,false);
 const before=catalogRequests.length;failing.refresh(true);assert.equal(catalogRequests.length,before+1);assert.equal(catalogRequests.at(-1).force,true);
 catalogRequests.at(-1).resolve(roster);await flush();assert.equal(failing.catalogError,false);assert.equal(failing.total,127);
 const fatal=requests.at(-1);
 fatal.progress({stationId:100126,station,fetchedAt:now,generation:5,completed:1,failed:0});failing.updatePoles();assert.equal(failing.summaries[0].free,1);
 fatal.reject(Error('whole refresh failed'));await flush();assert.equal(failing.failed,127);assert.equal(failing.loading,false);
 assert.equal(failing.summaries[0].free,0,'unexpected overall failure invalidates previous free readings');
 assert.equal(failing.summaries[0].unknown,3);assert.equal(failing.fresh(100126),false);
 failing.aboutToDisappear();
 const abandoned=new MapStatusOverlay();abandoned.campusMode=true;abandoned.isActive=true;abandoned.aboutToAppear();
 const late=catalogRequests.at(-1);abandoned.isActive=false;abandoned.sync();assert.equal(late.proceed(),false);
 late.progress(1,127);late.resolve(roster);await flush();assert.equal(abandoned.roster.length,0,'late directory cannot populate after background');assert.equal(abandoned.loading,false);
 abandoned.aboutToDisappear();assert.equal(timers.size,0,'all overlay timers are released');
 console.log('PASS campus map: 127 stations, uncached progress, lifecycle isolation, stale/failure state and directory retry');
}
async function batchPublicationTests(){
 snapshots.clear();
 const roster=[990010,990011,990012].map(stationId=>({stationId,stationName:String(stationId),address:'',areaId:'batch',areaName:'批量'}));
 const ui=new MapStatusOverlay();ui.campusMode=true;ui.isActive=true;ui.aboutToAppear();
 catalogRequests.at(-1).resolve(roster);await flush();const request=requests.at(-1);
 const beforeReadings=ui.readings,beforeSummaries=ui.summaries,beforePoles=ui.poles;
 for(let i=0;i<3;i++){
  const station={id:roster[i].stationId,name:roster[i].stationName,outlets:[{serial:1,status:1},{serial:2,status:2}]};
  request.progress({stationId:station.id,station,fetchedAt:now,generation:1,completed:i+1,failed:0});
 }
 assert.equal(ui.completed,3,'progress count remains immediate while geometry is batched');
 assert.equal(ui.readings,beforeReadings,'many progress events do not publish new reading arrays');
 assert.equal(ui.summaries,beforeSummaries,'many progress events do not rebuild all area summaries');
 assert.equal(ui.poles,beforePoles,'many progress events do not rebuild pole geometry');
 assert.equal(ui.pendingReadings.size,3,'all responses remain buffered');
 [...timers.values()].at(-1)();
 assert.equal(ui.readings.length,3,'one timer tick publishes the complete batch');
 assert.equal(ui.summaries[0].confirmedStations,3);assert.equal(ui.summaries[0].free,3);assert.equal(ui.summaries[0].occupied,3);
 const oldReadings=ui.readings;
 const updated={id:990010,name:'updated',outlets:[{serial:1,status:3},{serial:2,status:2}]};
 request.progress({stationId:990010,station:updated,fetchedAt:now,generation:2,completed:3,failed:0});
 assert.equal(ui.readings,oldReadings,'additional progress waits until tick or completion');
 request.resolve();await flush();assert.equal(ui.reading(990010).station.outlets[0].status,3,'completion immediately publishes remaining responses');
 assert.equal(ui.summaries[0].broken,1);
 ui.refresh(false);const late=requests.at(-1);ui.isActive=false;ui.sync();
 const pendingBefore=JSON.stringify([...ui.pendingReadings]);
 late.progress({stationId:990011,station:updated,fetchedAt:now+1000,generation:3,completed:3,failed:0});late.resolve();await flush();
 assert.equal(JSON.stringify([...ui.pendingReadings]),pendingBefore,'cancelled callbacks cannot modify the pending buffer');
 ui.isActive=true;ui.sync();const oldScope=requests.at(-1);
 ui.campusMode=false;ui.stationIds=[56924];ui.sync();assert.equal(ui.pendingReadings.size,0,'scope change clears old pending readings');
 oldScope.progress({stationId:990012,station:updated,fetchedAt:now+2000,generation:4,completed:3,failed:0});oldScope.resolve();await flush();
 assert.equal(ui.pendingReadings.has(990012),false,'late old-scope response cannot repopulate cleared buffer');
 ui.aboutToDisappear();assert.equal(timers.size,0);
 console.log('PASS map batching: immediate counts, deferred geometry, full tick/completion publication and cancelled-buffer isolation');
}
main().catch(e=>{console.error(e);process.exitCode=1});
