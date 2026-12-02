// Exercise the real map observer against deferred permissions, native callbacks and a controllable clock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const filename = path.join(__dirname, '../entry/src/main/ets/pages/services/MapLocationService.ets');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;
const settle = async () => { for (let i=0;i<5;i++) await new Promise(resolve=>setImmediate(resolve)); };

function fixture(options = {}) {
  const events = new Map(), timers = new Map(), changes = [], offs = [], requests = [], prompts = [], compass = [];
  let now = 1800000000000, timerId = 0, enabled = options.enabled !== false, rotation = 0;
  let permission = options.permission || [0,0], permissionResult = options.permissionResult || permission;
  let pendingPermission, pendingDeclination;
  const manager = {
    async checkAccessToken(_token, name) { return permission[name.endsWith('APPROXIMATELY_LOCATION') ? 0 : 1]; },
    requestPermissionsFromUser(_context, names) {
      prompts.push(names);
      if (options.deferPermission) return new Promise(resolve=>pendingPermission=resolve);
      return Promise.resolve({authResults:permissionResult});
    }
  };
  const geoLocationManager = {
    UserActivityScenario: { NAVIGATION: 1025 },
    LocationError: {
      LOCATING_FAILED_LOCATION_PERMISSION_DENIED: -2,
      LOCATING_FAILED_BACKGROUND_PERMISSION_DENIED: -3,
      LOCATING_FAILED_LOCATION_SWITCH_OFF: -4
    },
    isLocationEnabled:()=>enabled,
    on(name, request, callback) {
      if (name==='locationChange') {
        if (options.locationThrows) throw new Error('Location unavailable');
        requests.push(request);events.set(name,callback);
      } else events.set(name,request);
    },
    off(name,callback) {
      assert.equal(typeof callback,'function','never remove other consumers with a global off');
      offs.push(name);
      if(events.get(name)===callback) events.delete(name);
    }
  };
  const sensor = {
    SensorId:{ORIENTATION:256}, SensorAccuracy:{ACCURACY_MEDIUM:2},
    on(id,callback,request) {
      assert.equal(id,256);
      assert.equal(request.interval,100000000);
      if(options.sensorThrows) throw new Error('No compass');
      compass.push(callback);
    },
    off(id,callback) { assert.equal(id,256);const index=compass.indexOf(callback);if(index>=0)compass.splice(index,1); },
    getGeomagneticInfo() {
      if(options.deferDeclination) return new Promise(resolve=>pendingDeclination=resolve);
      return Promise.resolve({deflectionAngle:3});
    }
  };
  const dependencies=name=>{
    if(name==='@kit.LocationKit')return {geoLocationManager};
    if(name==='@kit.AbilityKit')return {abilityAccessCtrl:{createAtManager:()=>manager,GrantStatus:{PERMISSION_GRANTED:0}}};
    if(name==='@kit.SensorServiceKit')return {sensor};
    if(name==='@kit.ArkUI')return {display:{getDefaultDisplaySync:()=>({orientation:rotation})}};
    throw new Error('Unexpected dependency '+name);
  };
  const module={exports:{}};
  new vm.Script(compiled,{filename}).runInNewContext({module,exports:module.exports,require:dependencies,
    Date:{now:()=>now},canIUse:capability=>!(options.noLocation&&capability.includes('Location')),
    setInterval:callback=>{timers.set(++timerId,callback);return timerId;}, clearInterval:id=>timers.delete(id)});
  const service = new module.exports.MapLocationService(state=>changes.push(state));
  const context={applicationInfo:{accessTokenId:42}};
  const fix=(values={})=>({latitude:30.75,longitude:103.92,accuracy:5,altitude:500,speed:0,direction:0,
    timeStamp:now,timeSinceBoot:100, ...values});
  return {service,context,changes,events,timers,compass,requests,prompts,offs,fix,
    latest:()=>changes.at(-1),
    tick(ms){now+=ms; for(const timer of [...timers.values()])timer();},
    orientation(alpha,accuracy=3){compass[0]?.({alpha,beta:0,gamma:0,accuracy,timestamp:100});},
    setRotation(value){rotation=value;},
    resolvePermission(authResults){pendingPermission({authResults});},
    resolveDeclination(value){pendingDeclination({deflectionAngle:value});},
    switchEnabled(value){enabled=value;events.get('locationEnabledChange')?.(value);},
    setPermission(value){permission=value;},
    send(values){events.get('locationChange')?.(fix(values));}
  };
}

async function permissionsAndRaces() {
  const passive=fixture({permission:[1,1]});
  await passive.service.start(passive.context);
  assert.equal(passive.latest().status,'permission');
  assert.equal(passive.prompts.length,0,'ordinary map entry never surprises the user with a prompt');
  assert.equal(passive.requests.length,0);
  assert.equal(passive.latest().hasFix,false,'no permission must never become a default-campus own-location fix');
  passive.service.stop();

  const approximate=fixture({permission:[1,1],permissionResult:[0,1]});
  await approximate.service.start(approximate.context,true);
  approximate.send();
  assert.equal(approximate.prompts.length,1);
  assert.equal(approximate.latest().status,'tracking');
  assert.equal(approximate.latest().precise,false);
  assert.match(approximate.latest().message,/大致位置/);
  approximate.service.stop();

  const denied=fixture({permission:[1,1]});
  await denied.service.start(denied.context,true);
  assert.equal(denied.latest().status,'permission');assert.equal(denied.requests.length,0);

  const pending=fixture({permission:[1,1],deferPermission:true});
  const task=pending.service.start(pending.context,true);await settle();
  pending.service.stop(); const count=pending.changes.length;
  pending.resolvePermission([0,0]);await task;
  assert.equal(pending.requests.length,0,'leaving while system permission dialog is open cannot start background tracking');
  assert.equal(pending.changes.length,count);

  const unsupported=fixture({noLocation:true});await unsupported.service.start(unsupported.context,true);
  assert.equal(unsupported.latest().status,'unavailable');assert.equal(unsupported.prompts.length,0);
}

async function freshnessAndRecovery() {
  const f=fixture(); await f.service.start(f.context);
  assert.equal(f.requests[0].interval,1);assert.equal(f.requests[0].locationScenario,1025);
  f.tick(13000);assert.equal(f.latest().status,'unavailable');assert.equal(f.latest().hasFix,false);
  f.send();assert.equal(f.latest().status,'tracking');
  const original=f.latest();
  f.tick(2000);f.send({timeStamp:original.timestamp,longitude:100});
  assert.equal(f.latest().longitude,original.longitude,'replayed fix cannot move marker or renew timestamp');
  f.send({latitude:Infinity});f.send({longitude:181});f.send({accuracy:NaN});f.send({timeStamp:original.timestamp-40000});
  assert.equal(f.latest().timestamp,original.timestamp);
  f.tick(29001);assert.equal(f.latest().status,'stale');assert.equal(f.latest().headingSource,'unknown');
  f.send({longitude:103.921});assert.equal(f.latest().status,'tracking');
  assert.equal(original.longitude,103.92,'published snapshots must not be mutated by later updates');
  const late=f.events.get('locationChange');const lateCompass=f.compass[0];
  f.service.stop();const count=f.changes.length;
  late(f.fix({longitude:1}));lateCompass({alpha:90,accuracy:3});f.tick(50000);
  assert.equal(f.changes.length,count);assert.equal(f.events.size,0);assert.equal(f.compass.length,0);assert.equal(f.timers.size,0);
  await f.service.start(f.context);await f.service.start(f.context);
  assert.equal(f.timers.size,1);assert.equal(f.compass.length,1);assert.equal(f.events.size,3);
  f.service.stop();f.service.stop();assert.equal(f.timers.size,0);
}

async function directionQuality() {
  const f=fixture(); await f.service.start(f.context);f.send();await settle();
  f.orientation(350,0);assert.equal(f.latest().headingSource,'unknown','uncalibrated compass never produces a confident north arrow');
  f.orientation(350,2);assert.equal(f.latest().heading,353);assert.equal(f.latest().headingSource,'compass');
  const unchanged=f.changes.length;f.orientation(350,2);f.tick(1);
  assert.equal(f.changes.length,unchanged,'identical sensor/timer reports must not trigger map layout churn');
  f.setRotation(1);f.orientation(350,3);assert.equal(f.latest().heading,263,'heading follows screen rotation and true-north declination');
  f.tick(3100);assert.equal(f.latest().headingSource,'unknown','missing sensor callbacks expire rather than leaving a frozen arrow');
  f.send({speed:1.2,direction:90});assert.equal(f.latest().headingSource,'movement');assert.equal(f.latest().heading,90);
  f.tick(1);f.send({speed:0,direction:90});assert.equal(f.latest().headingSource,'unknown','stationary location direction is not a compass');
  f.tick(1);f.send({speed:1.2,direction:90,directionAccuracy:60});assert.equal(f.latest().headingSource,'unknown');
  f.tick(1);f.send({speed:1.2,direction:180,isFromMock:true});f.orientation(0,3);
  assert.equal(f.latest().headingSource,'movement','mock locations use explicit moving bearing, not emulator default north');
  assert.equal(f.latest().heading,180);assert.equal(f.latest().mocked,true);
  f.tick(1);f.send({isFromMock:true,speed:0,direction:180});assert.equal(f.latest().headingSource,'unknown');
  f.service.stop();

  const absent=fixture({sensorThrows:true});await absent.service.start(absent.context);absent.send({speed:1,direction:270});
  assert.equal(absent.latest().heading,270);assert.equal(absent.latest().headingSource,'movement');absent.service.stop();

  const pending=fixture({deferDeclination:true});await pending.service.start(pending.context);pending.send();
  pending.service.stop();const count=pending.changes.length;pending.resolveDeclination(99);await settle();
  assert.equal(pending.changes.length,count,'a late magnetic correction cannot resume a stopped map');
}

async function switchesAndFailures() {
  const f=fixture({enabled:false});await f.service.start(f.context,true);
  assert.equal(f.latest().status,'disabled');assert.equal(f.prompts.length,0);assert.equal(f.requests.length,0);
  f.switchEnabled(true);await settle();assert.equal(f.requests.length,1);
  f.send();const queued=f.events.get('locationChange');f.switchEnabled(false);
  assert.equal(f.latest().status,'disabled');assert.equal(f.latest().hasFix,false);assert.equal(f.timers.size,0);
  const count=f.changes.length;queued(f.fix());assert.equal(f.changes.length,count,'queued fix after switch-off cannot resurrect tracking');
  f.switchEnabled(true);await settle();f.send();
  const old=f.events.get('locationChange');f.events.get('locationError')(-2);
  assert.equal(f.latest().status,'permission');assert.equal(f.latest().hasFix,false);
  old(f.fix());assert.equal(f.latest().status,'permission');f.service.stop();

  const failed=fixture({locationThrows:true});await failed.service.start(failed.context);
  assert.equal(failed.latest().status,'unavailable');assert.equal(failed.timers.size,0);assert.equal(failed.compass.length,0);
  failed.service.stop();
}

async function measuredMovementFallback() {
  const f=fixture({sensorThrows:true});await f.service.start(f.context);f.send();
  assert.equal(f.latest().headingSource,'unknown');
  f.tick(2000);f.send({longitude:103.92001});
  assert.equal(f.latest().headingSource,'unknown','GNSS jitter within the uncertainty disks is not direction');
  f.tick(2000);f.send({longitude:103.92025});
  assert.equal(f.latest().headingSource,'movement','measurable displacement works without a speed/bearing provider');
  assert.ok(Math.abs(f.latest().heading-90)<0.01);
  f.tick(2000);f.send({longitude:103.92025,latitude:30.7502});
  assert.ok(f.latest().heading<0.01,'a northbound displacement changes the inferred direction');
  f.tick(1000);f.send({longitude:103.92025,latitude:30.7502});
  assert.equal(f.latest().headingSource,'movement','a stationary/no-speed fix does not immediately erase a just-measured course');
  f.tick(2001);f.send({longitude:103.92025,latitude:30.7502});
  assert.equal(f.latest().headingSource,'unknown','stationary updates cannot renew the three-second measured course');
  f.tick(1000);f.send({longitude:120});
  assert.equal(f.latest().headingSource,'unknown','unreasonable GPS jumps are not a direction source');
  f.service.stop();

  const unknown=fixture({sensorThrows:true});await unknown.service.start(unknown.context);unknown.send({accuracy:0});
  assert.equal(unknown.latest().status,'tracking');assert.match(unknown.latest().message,/精度暂未知/);
  unknown.tick(2000);unknown.send({accuracy:0,longitude:103.92025,speed:2,direction:90});
  assert.equal(unknown.latest().headingSource,'unknown','zero accuracy is not treated as perfect accuracy');
  unknown.tick(10000);unknown.send({accuracy:0,longitude:103.922});
  assert.equal(unknown.latest().headingSource,'unknown','unknown accuracy cannot acquire a heading by crossing an invented uncertainty radius');
  unknown.tick(10000);unknown.send({accuracy:7,longitude:103.924});
  assert.equal(unknown.latest().headingSource,'unknown','unknown-accuracy fix cannot become the start of a later reliable displacement');
  unknown.tick(10000);unknown.send({accuracy:7,longitude:103.926});
  assert.equal(unknown.latest().headingSource,'movement','two subsequent bounded-accuracy fixes can resume inferred course');
  unknown.tick(1000);unknown.send({accuracy:0,longitude:103.926});
  assert.equal(unknown.latest().headingSource,'unknown','loss of accuracy clears a retained inferred course');
  unknown.service.stop();

  const compassOnly=fixture();await compassOnly.service.start(compassOnly.context);compassOnly.send({accuracy:0});await settle();
  compassOnly.orientation(90,3);
  assert.equal(compassOnly.latest().headingSource,'compass','unknown position accuracy does not invalidate an independently reliable compass');
  compassOnly.service.stop();

  const walk=fixture({sensorThrows:true});await walk.service.start(walk.context);walk.send({accuracy:7});
  for(let meters=1;meters<=15;meters++) {
    walk.tick(1000);walk.send({accuracy:7,latitude:30.75+meters/111195});
    if(meters<=13) assert.equal(walk.latest().headingSource,'unknown');
  }
  assert.equal(walk.latest().headingSource,'movement','one-meter steps accumulate against a retained anchor beyond the uncertainty disks');
  assert.ok(walk.latest().heading<0.01);
  walk.tick(31001);walk.send({accuracy:7,latitude:30.751});
  assert.equal(walk.latest().headingSource,'unknown','expired displacement anchor cannot infer direction across a long gap');
  walk.service.stop();
}

(async()=>{
  await permissionsAndRaces();await freshnessAndRecovery();await directionQuality();await switchesAndFailures();await measuredMovementFallback();
  console.log('PASS map location: permission and lifecycle races, 1s observation, invalid/replayed/stale fixes, timeout recovery, switch/revocation cleanup, compass accuracy/rotation/declination, moving-bearing fallback and mock/static distinction');
})().catch(error=>{console.error(error);process.exitCode=1;});
