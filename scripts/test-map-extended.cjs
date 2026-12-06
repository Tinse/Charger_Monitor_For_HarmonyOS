const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ts=require(path.join(process.env.DEVECO_CLI_STUDIO_PATH,'sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript'));
const src=fs.readFileSync(path.join(__dirname,'../entry/src/main/ets/pages/utils/CampusMapExtended.ets'),'utf8');
const m={exports:{}};vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports});
const {CampusMapExtended}=m.exports;
const ids=[179227,179524,179510,179515,179529,179521,179223,137064,135606,88945,88936,88641,172658,172654,164722,54464,58090,135612,135640];
const centers=new Set();
for(const id of ids){const s=CampusMapExtended.find(id);assert.ok(s);assert.equal(s.stationId,id);assert.equal(s.poles.length,4);for(const p of s.poles){assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1);const k=p.x+','+p.y;assert.ok(!centers.has(k));centers.add(k)}}
assert.equal(centers.size,76);
for(const id of [56934,56924,56929,56922,51641,67951,120161,120170,88939,252437,252403,252348,252755,252339,252463,172650,165008,164998,165000,74677,74746,74719])assert.equal(CampusMapExtended.find(id),undefined,'existing calibrated sites stay owned by CampusMapLocations');
const p=CampusMapExtended.find(179227).poles[0];assert.equal(p.x*5560,1267.5);assert.equal(p.y*6770,2160.5);
assert.equal(CampusMapExtended.find(135606).poles[0].angle,-54);assert.equal(CampusMapExtended.find(135606).poles[1].angle,-54);
assert.equal(CampusMapExtended.find(54464).angle,-54);
assert.equal(CampusMapExtended.find(104495),undefined,'unidentified research station 5 must use explicit schematic, not fabricated exact poles');
for(const id of ['street','main-c','research','management','basic','liren','startup','maintenance','logistics','physics','optics','innovation','innovation-d']){const r=CampusMapExtended.area(id);assert.ok(r);assert.ok(r.x>=0&&r.y>=0&&r.width>0&&r.height>0&&r.x+r.width<=5560&&r.y+r.height<=6770)}
assert.equal(CampusMapExtended.area('street').x,2475);assert.equal(CampusMapExtended.area('street').width,165);
assert.equal(CampusMapExtended.area('unknown'),undefined);assert.equal(CampusMapExtended.area('math'),undefined);
console.log('PASS extended map: 19 identified stations, 76 distinct glyph centers, split-row orientations, 13 bounded building annotation slots and explicit unknown fallback');
