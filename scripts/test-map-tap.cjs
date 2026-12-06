const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const studio = process.env.DEVECO_CLI_STUDIO_PATH;
if (!studio) throw new Error('Set DEVECO_CLI_STUDIO_PATH.');
const ts = require(path.join(studio, 'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const root = path.resolve(__dirname, '..');
function compile(source, context = {}) {
  const state = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(code, { exports: state.exports, module: state, ...context });
  return state.exports;
}
const { MapTapTrigger } = compile(fs.readFileSync(path.join(root, 'entry/src/main/ets/pages/utils/MapTapTrigger.ets'), 'utf8'));
let trigger = new MapTapTrigger();
for (let i=0;i<9;i++) assert.equal(trigger.tap(i*200), false, 'nine taps must not activate');
assert.equal(trigger.tap(1800), true);
assert.equal(trigger.tap(2000), false, 'consumed sequence cannot immediately retrigger');
trigger.reset();
for (let i=0;i<9;i++) trigger.tap(i*200);
assert.equal(trigger.tap(2301), false, 'gap above 700ms restarts the sequence');
for (let i=1;i<9;i++) assert.equal(trigger.tap(2301+i*200), false);
assert.equal(trigger.tap(4101), true);
trigger.reset();
for (let i=0;i<10;i++) assert.equal(trigger.tap(i*600), false, 'total duration above five seconds does not qualify');
trigger.reset();
for (let i=0;i<9;i++) trigger.tap(10000+i*200);
assert.equal(trigger.tap(9000), false, 'backward clock resets accumulated taps');
assert.equal(trigger.tap(NaN), false);
assert.equal(trigger.tap(Infinity), false);
trigger.reset();
for (let i=0;i<9;i++) trigger.tap(i*200);
trigger.reset(); assert.equal(trigger.tap(1800), false, 'explicit interruption clears partial progress');

const source = fs.readFileSync(path.join(root, 'entry/src/main/ets/pages/Index.ets'), 'utf8').replace(/\r\n/g,'\n');
assert.ok(source.includes('.onTabBarClick((index: number) => { this.onTabBarClicked(index); })'), 'count physical taps including the selected map tab');
assert.ok(source.includes('campusMode: this.campusMode, onExitCampusMode: () => { this.exitCampusMode(); }'));
const methods=source.slice(source.indexOf('  onForegroundChanged()'),source.indexOf('  private async loadStationConfig('));
const tabChange=source.slice(source.indexOf('  private onTabChanged('),source.indexOf('  @Builder\n  destinationBuilder'));
let now=0, toasts=[];
const { Probe }=compile(`export class Probe { ${methods}\n${tabChange} }`,{ Date:{now:()=>now}, ErrorHandler:{showToast:(_ui,text)=>toasts.push(text)} });
function page() {
  return Object.assign(new Probe(),{foreground:true,tabsVisible:true,campusMode:false,mapTapTrigger:new MapTapTrigger(),
    stationConfig:{A:123},activeTab:1,mapTargetStationId:123,mapTargetOutletSerial:3,mapTargetLabel:'A',mapTargetRevision:0,mapJumpPending:false,
    getUIContext:()=>({}),network:{refresh:()=>{}}});
}
let p=page();
for(let i=0;i<9;i++){now=i*200;p.onTabBarClicked(1);}
assert.equal(p.campusMode,false);now=1800;p.onTabBarClicked(1);
assert.equal(p.campusMode,true);assert.equal(p.mapTargetStationId,0);assert.equal(p.mapTargetOutletSerial,0);assert.equal(p.mapTargetLabel,'');
assert.deepEqual(p.stationConfig,{A:123},'hidden mode never mutates user configuration');
assert.equal(toasts.length,1);
for(let i=0;i<15;i++){now+=100;p.onTabBarClicked(1);}assert.equal(toasts.length,1,'already active mode ignores repeat activation');
p.exitCampusMode();assert.equal(p.campusMode,false);p.onTabBarClicked(1);assert.equal(p.campusMode,false);
for(const interrupt of [p=>p.onTabBarClicked(0),p=>p.onTabChanged(2),p=>{p.foreground=false;p.onForegroundChanged();p.foreground=true;},p=>{p.tabsVisible=false;p.onTabBarClicked(1);p.tabsVisible=true;}]){
  p=page();for(let i=0;i<9;i++){now=i*200;p.onTabBarClicked(1);}interrupt(p);now=1800;p.onTabBarClicked(1);assert.equal(p.campusMode,false);
}
p=page();for(let i=0;i<20;i++)p.onTabChanged(1);assert.equal(p.campusMode,false,'programmatic tab callbacks cannot activate');
console.log('Map tap trigger and actual Index callbacks passed.');
