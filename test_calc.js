var assert=require('assert');
var FACTORS=require('./factors.js'),C=require('./core.js'),DATA=require('./gwp.json'),CALC=require('./calc.js');
var ctx={DATA:DATA,convert:C.convert,FACTORS:FACTORS};
function close(a,b,tol,msg){assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),msg+': got '+a+' want '+b);}
var n=0;function ok(m){n++;console.log('ok',m);}
// GWPs
var g=C.convert(DATA,'ch4n','ar6','100',1,'tonne'),g2=C.convert(DATA,'n2o','ar6','100',1,'tonne');
console.log('ch4n ar6',g.ok&&g.factor,'n2o',g2.ok&&g2.factor);
// 1. diesel stationary 1000 L
var a={r_ar:'ar6',d_fuels:[{fuel:'diesel',unit:'litre',qty:1000,use:'stationary'}]};
var f=CALC.fuels(a,ctx,'ar6');var r=f.rows[0];
var mm=1000/3.785411784*0.138; close(r.co2,mm*73.96/1000,1e-9,'diesel co2 t');
close(r.co2*1000,2696.2,0.002,'diesel kg ~2696');
var want=mm*73.96/1000+mm*3/1e6*g.factor+mm*0.6/1e6*g2.factor;
console.log('diesel',r.co2e,want,'ch4/n2o g per mmBtu',FACTORS.FUELS.filter(x=>x.id==='diesel')[0]);
ok('diesel');
// 2. refrigerant
var a2={r_refrig_qty:{hfc134a:100}};var rf=CALC.refrig(a2,ctx,'ar6');close(rf.total,153,1e-12,'134a');ok('hfc134a');
var a3={r_refrig_qty:{r410a:10}};var rf3=CALC.refrig(a3,ctx,'ar6');console.log('r410a ar6 10kg',rf3.total,rf3.rows[0].gwp);
var a4={r_refrig_qty:{sf6:1}};var rf4=CALC.refrig(a4,ctx,'ar6');console.log('sf6 ar6',rf4.total,rf4.skipped);
assert(rf4.skipped.length===1&&rf4.rows.length===0);ok('sf6 held AR6');
var rf5=CALC.refrig(a4,ctx,'ar5');console.log('sf6 ar5',rf5.total);
// 3. electricity India FY2025-26: 1000 MWh
var e=CALC.electricity({c_country:'India',g_period:'FY 2025-26',d_elec:[{qty:1000,unit:'MWh'}],d_re:[{qty:200}]},ctx);
console.log(e);close(e.loc,675,1e-12,'loc');close(e.market,540,1e-12,'mkt');ok('elec');
var e2=CALC.electricity({c_country:'India',g_period:'FY 2023-24',d_elec:[{qty:1000,unit:'MWh'}]},ctx);assert(e2.ok&&e2.efStatus==='screening'&&e2.screeningEf&&Math.abs(e2.ef-0.710)<1e-12,'held year falls back to nearest year, marked screening');ok('held year uses nearest year as screening value');
var e3=CALC.electricity({c_country:'Brazil',g_period:'2025',d_elec:[{qty:1000,unit:'MWh'}]},ctx);assert(e3.ok&&e3.screeningEf&&e3.efStatus==='screening'&&Math.abs(e3.ef-0.458)<1e-12,'world average, marked screening');ok('no country factor: world average as screening value');
var e4=CALC.electricity({c_country:'Brazil',g_period:'2025',d_elec:[{qty:1000000,unit:'kWh'}],d_ef:0.1,d_ef_src:'national grid report'},ctx);close(e4.loc,100,1e-12,'user ef');
var e5=CALC.electricity({c_country:'Brazil',g_period:'2025',d_elec:[{qty:1000,unit:'MWh'}],d_ef:0.1},ctx);assert(e5.screeningEf&&e5.efIgnored&&Math.abs(e5.ef-0.458)<1e-12&&/without saying where/.test(e5.efNote),'factor w/o source is not used');ok('user ef needs source');
// 4. scope 3 travel / waste / freight
var s3=CALC.scope3({s3_c6:'activity',s3_c6_act:[{mode:'air_long',km:1000}]},ctx,'ar6');var c6=s3.cats[5];
var pm=0.163+0.0006/1000*g.factor+0.0052/1000*g2.factor;close(c6.t,1000*pm/1.609344/1000,1e-6,'air');console.log('air 1000 km t',c6.t);ok('travel');
var s3b=CALC.scope3({s3_c4:'activity',s3_c4_act:[{mode:'truck',tkm:10000}]},ctx,'ar6');
var pmile=0.186+0.0016/1000*g.factor+0.0054/1000*g2.factor;close(s3b.cats[3].t,10000*pmile/(0.90718474*1.609344)/1000,1e-6,'truck');console.log('truck 10000tkm t',s3b.cats[3].t);ok('freight');
var s3c=CALC.scope3({s3_c5:'activity',s3_c5_act:[{material:'Aluminium cans',route:'recycled',tonnes:10}]},ctx,'ar6');close(s3c.cats[4].t,10*0.06/0.90718474,1e-6,'waste');ok('waste');
var s3d=CALC.scope3({s3_c1:'spend',s3_c11:'none',s3_c2:'figures',s3_c2_fig:[{desc:'Machine',t:50,src:'supplier EPD',year:2025}]},ctx,'ar6');
assert(s3d.cats[0].t===0&&s3d.cats[0].status==='none');assert(s3d.cats[1].t===50&&s3d.cats[1].status==='reported');assert(s3d.total===50&&s3d.quantified===1);ok('figures & no spend est');
// 5. audit
var irr=CALC.irr([-1000,500,500,500]);close(irr,0.2338,0.001,'irr');
var m=CALC.measure({name:'x',invest:100000,kwh:50000,price:8,life:5},0.1,0.675);close(m.saving,400000,1e-12,'save');close(m.payback,0.25,1e-12,'pb');
var npv=-100000;for(var t=1;t<=5;t++)npv+=400000/Math.pow(1.1,t);close(m.npv,npv,1e-9,'npv');close(m.tco2,50000*0.675/1000,1e-12,'tco2');ok('audit math');
var inv=CALC.inventory({c_country:'India',g_period:'FY 2025-26',c_fy:'31 March',r_ar:'ar6',d_fuels:[{fuel:'diesel',unit:'litre',qty:1000,use:'mobile'}],d_elec:[{qty:100,unit:'MWh'}],r_refrig_qty:{hfc134a:10},d_prod_qty:1000,e_months:[{kwh:100},{kwh:200}],e_rate:10,e_measures:[]},ctx);
console.log(inv.scope1,inv.scope2loc,inv.total12,inv.intensity,inv.audit.months[0].m,inv.audit.kwh,inv.audit.peak);
close(inv.scope1,1000/3.785411784*0.138*73.96/1000+15.3,1e-9,'s1 mobile (CO2 only)');ok('inventory');
console.log(n+' passed');

/* ---- ECM calculators ---- */
(function () {
  var E = require('./ecm.js'), assert = require('assert');
  assert.strictEqual(E.CALC.lighting.run({ n: 100, w_old: 100, w_new: 40, hours: 3000 }), 18000);
  assert.strictEqual(E.CALC.sched.run({ kw: 5, hours_off: 2000 }), 10000);
  assert.strictEqual(E.CALC.solar.run({ kwp: 100, yield: 1400 }), 140000);
  assert.ok(Math.abs(E.CALC.vfd.run({ full_kw: 10, hours: 1000, cur_pct: 100, speed_pct: 80 }) - 10 * 1000 * (1 - 0.512)) < 1e-6);
  assert.ok(Math.abs(E.CALC.motor.run({ shaft_kw: 10, eff_old: 90, eff_new: 95, hours: 1000 }) - 10 * (1 / 0.9 - 1 / 0.95) * 1000) < 1e-6);
  assert.strictEqual(E.CALC.airleak.run({ comp_kw: 100, hours: 1000, leak_pct: 30, target_pct: 10 }), 20000);
  var C = require('./calc.js'), FAC = require('./factors.js'), CORE = require('./core.js'), DATA = require('./gwp.json');
  var ctx = { DATA: DATA, convert: CORE.convert, FACTORS: FAC };
  var a = { c_country: 'India', g_period: 'FY2025-26', c_fy: 'Apr-Mar', e_rate: 10, e_ecm: [
    { ecm: 'li1', n: 100, w_old: 100, w_new: 40, hours: 3000, invest: 100000, price: 8, life: 10 },
    { ecm: 'li1', n: 100, w_old: 40, w_new: 100, hours: 3000, invest: 100000, price: 8, life: 10 },
    { ecm: 'mp2', full_kw: 10, hours: 1000, cur_pct: 100, speed_pct: 80, invest: 50000, price: 8 }
  ] };
  var au = C.audit(a, ctx, { ok: true, ef: 0.675 });
  assert.strictEqual(au.ecm.rows.length, 1);
  assert.strictEqual(au.ecm.skipped.length, 2);
  assert.strictEqual(au.measures[0].kwh, 18000);
  assert.ok(Math.abs(au.measures[0].saving - 144000) < 1e-6);
  assert.ok(Math.abs(au.measures[0].tco2 - 18000 * 0.675 / 1000) < 1e-9);
  console.log('ok ecm');
})();
