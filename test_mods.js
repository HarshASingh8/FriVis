var M=require('./mods.js'),assert=require('assert');
function get(id,a,inv,ex){var m=M.LIST.filter(x=>x.id===id)[0];return m.run(a,{now:'2026-11-25'},inv||{audit:{rate:0.1,measures:[]},elec:{ok:true,ef:0.7}},ex||{});}
function txt(r){return JSON.stringify(r.blocks)}
var ok=0;function t(n,f){f();ok++;console.log('ok',n);}
t('target',function(){var r=get('target',{g_period:'FY 2025-26',t_target:[{base_year:2020,base_em:1000,tgt_year:2030,tgt_pct:42,cur_year:2025,cur_em:700}]},{total12:700});
 assert.strictEqual(r.kpis[0].v,'4.2');assert(/\+?-?\d/.test(r.kpis[1].v)); // path 2025 = 1000*(1-.42*.5)=790; gap=-90
 assert.strictEqual(r.kpis[1].v,'-90');});
t('csr',function(){var r=get('csr',{p_csr:[{nw:100,turn:1200,np1:10,np2:20,np3:30}]});assert(/2.4 ?|1\.2|0\.4/.test(txt(r)));
 assert.strictEqual(r.kpis[0].v,'0.4');}); // avg 20 *2% =0.4
t('csr none',function(){var r=get('csr',{p_csr:[{nw:100,turn:100,np1:1}]});assert.strictEqual(r.kpis[0].v,'No');});
t('safety',function(){var r=get('safety',{p_safety:[{hours:2000000,lti:4,rec:10,fatal:0,base:'1000000'}]});assert.strictEqual(r.kpis[0].v,'2');});
t('pcaf',function(){var r=get('pcaf',{f_hold:[{name:'A',cls:'Listed equity',out:50e6,den:10e9,em:2000000,dq:'2'}]});assert.strictEqual(r.kpis[0].v,'10,000');});
t('ccc',function(){var r=get('ccc',{m_ccts:[{unit:'t',base:2,tgt:1.9,ach:1.8,prod:1000}]});assert.strictEqual(r.kpis[0].v,'100');});
t('escert',function(){var r=get('escert',{m_pat:[{unit:'t',prod:1000,tgt:0.5,ach:0.4}]});assert.strictEqual(r.kpis[0].v,'100');});
t('mnv',function(){var r=get('mnv',{m_mv:[{b_e:1000,b_d:100,r_e:900,r_d:100,fix:20}]});assert.strictEqual(r.kpis[0].v,'100');});
t('mnv driver',function(){var r=get('mnv',{m_mv:[{b_e:1000,b_d:100,r_e:900,r_d:150,fix:20}]});/*adj=1000*(0.2+0.8*1.5)=1400 -> 500*/assert.strictEqual(r.kpis[0].v,'500');});
t('pf',function(){var r=get('pf',{e_pf:[{kw:100,pf1:0.8,pf2:0.95}]});/* kvar=100*(0.75-0.3287)=42.1*/assert.strictEqual(r.kpis[0].v,'42');});
t('calendar',function(){var r=get('calendar',{v_cal:[{item:'Insurance renewal',due:'2026-11-20'},{item:'Boiler or pressure vessel certificate',due:'2026-12-10'},{item:'Other',due:'bad'}]});assert.strictEqual(r.kpis[0].v,'1');assert.strictEqual(r.kpis[1].v,'1');});
t('water',function(){var r=get('water',{v_water:[{src:'Groundwater',wd:1000,dis:400,rec:100,stress:'Yes'}]});assert(/Total consumed[^]*600/.test(txt(r)));});
t('air',function(){var r=get('air',{v_air:[{poll:'Particulate matter (PM)',conc:100,limit:50,flow:10000,hours:8000}]});assert(/8,000/.test(txt(r))&&/Above/.test(txt(r)));});
t('macc',function(){var inv={audit:{rate:0.1,measures:[{name:'LED',tco2:10,invest:1000,saving:500,life:10,payback:2,npv:1},{name:'Solar',tco2:100,invest:100000,saving:5000,life:20,payback:20,npv:-1}]}};
 var r=get('macc',{},inv);assert(r.used&&/LED/.test(txt(r)));});
t('materiality',function(){var r=get('materiality',{k_mat:[{topic:'Energy use',impact:4,fin:2},{topic:'Air pollution',impact:1,fin:1}],k_thr:'3'});assert.strictEqual(r.kpis[0].v,'1');});
t('riskreg',function(){var r=get('riskreg',{k_risk:[{risk:'Flood',type:'Opportunity',horizon:'Short term (within a year)',like:4,imp:5}]});assert(/High/.test(txt(r)));});
t('pcf',function(){var r=get('pcf',{g_phead:[{product:'Bolt',fu:'1 kg',units:1000,share:50}],g_pbom:[{item:'Steel',stage:'Raw materials',qty:1.1,unit:'kg',ef:2,src:'x'}]},{total12:100});/*2.2 + 100*1000*.5/1000=50 */assert.strictEqual(r.kpis[0].v,'52.2');});
t('roadmap+target',function(){var tr=get('target',{g_period:'FY 2025-26',t_target:[{base_year:2020,base_em:1000,tgt_year:2030,tgt_pct:50}]},{total12:800});
 var r=get('roadmap',{t_road:[{action:'Solar',start:2026,end:2028,abate:300,capex:100,status:'Planned'}]},{},{target:tr});assert(/gap of 200/.test(txt(r)));});
t('suppliers',function(){var r=get('suppliers',{p_sup:[{name:'A',cat:'Raw materials',spend:75,code:'Yes',data:'No',audit:'Not checked'},{name:'B',cat:'Services',spend:25,code:'No',data:'No',audit:'Not checked'}]});assert.strictEqual(r.kpis[0].v,'75');});
t('workforce',function(){var r=get('workforce',{p_work:[{men:60,women:40,join:10,left:10}]});assert.strictEqual(r.kpis[0].v,'40');});
t('cprice',function(){var r=get('cprice',{t_cprice:[{price:1000,curr:'INR'}]},{total12:100,audit:{rate:0.1,measures:[]}});assert(/1,00,000/.test(txt(r)));});
t('waste',function(){var r=get('waste',{v_waste:[{cls:'Hazardous',stream:'Oil',gen:10,rec:5}]});assert.strictEqual(r.kpis[0].v,'10');});
console.log(ok,'module tests passed');
