/* Every one of the 142 industries must produce a report that builds, says what it is, and offers measures and a plant starting point where one exists. */
var FACTORS=require('./factors.js'),C=require('./core.js'),DATA=require('./gwp.json'),CALC=require('./calc.js'),F=require('./flow.js'),R=require('./report.js'),TAX=require('./taxonomy.js'),NET=require('./net.js'),DEMO=require('./demo.js'),ECM=require('./ecm.js');
var fails=0,n=0;function ok(c,m){n++;if(!c){fails++;console.log('FAIL',m);}}
var d=DEMO.make(NET),base=JSON.parse(JSON.stringify(d.a));
['d_elec','d_fuels','e_months','d_re','d_fuels_have','d_elec_have'].forEach(function(k){delete base[k];});
var count=0,withTpl=0,dcHits=0;
TAX.SECTORS.forEach(function(S){S[2].forEach(function(sub){
  count++;
  var a=Object.assign({},base,{i_sector:S[0],i_sub:sub[0],i_acts:[],c_country:'India',g_period:'FY 2025-26',g_audience:['Our own management'],g_deadline:'No fixed date'});
  var tpl=NET.templatesFor(S[0],sub[0]);
  var net=tpl.length?NET.fromTemplate(tpl[0]):null;if(net)withTpl++;
  ok(!tpl.length||NET.TEMPLATES.some(function(t){return t.id===tpl[0];}),sub[0]+': suggested template exists');
  /* give the plant some numbers so the screening route has something to work with */
  if(net){net.nodes.forEach(function(nd){var p=nd.p,fl=NET.fieldList(nd.type).map(function(f){return f.k;});
    if(nd.type==='lighting'){p.n=100;p.watts=40;p.hours=3000;return;}
    if(fl.indexOf('rated_kw')>=0){p.rated_kw=nd.type==='chiller'?80:22;if(fl.indexOf('qty')>=0)p.qty=2;if(fl.indexOf('hours')>=0)p.hours=4000;if(fl.indexOf('load_pct')>=0)p.load_pct=70;}});}
  var sug=ECM.suggest(Object.assign({},a,{r_en_loads:[]}));
  ok(sug.length>=1,sub[0]+': has energy conservation measures');
  ['ghg','energy','ccts'].forEach(function(rep){
    var a2=F.prune(Object.assign({},a,{g_report:rep}));
    var rs=NET.resolve(a2,net,null,{DATA:DATA,convert:C.convert,FACTORS:FACTORS,CALC:CALC});
    var pl=rs.an?{an:rs.an,measures:[],rate:null,ef:rs.env.gridEf,hasBills:false,cu:rs.an.cu,plantKwh:rs.screening?rs.screening.kwh:null,plantFuel:rs.screening?rs.screening.fuelRows:[]}:null;
    var r;try{r=R.buildReport(a2,{FLOW:F,DATA:DATA,convert:C.convert,FACTORS:FACTORS,CALC:CALC,TAXONOMY:TAX,today:'26 Nov 2026',PLANT:pl});}catch(e){ok(false,sub[0]+' '+rep+' threw '+e.stack.split('\n').slice(0,2).join('|'));return;}
    var t=R.toText(r),h=R.toHtml(r),csv=R.toCsv(r);
    ok(!/NaN|undefined|\[object|Infinity/.test(t+h+csv),sub[0]+' '+rep+' has NaN/undefined: '+((t.match(/.{30}(NaN|undefined|\[object|Infinity).{20}/)||[''])[0]));
    ok(r.sections[0].id==='status','status first: '+sub[0]+' '+rep);
    if(rep==='ghg'&&net&&rs.screening)ok(r.inv.elec.screening||r.inv.elec.ok,sub[0]+' screening Scope 2 present');
    if(rep==='energy'){ok(/Energy conservation measures/.test(t),sub[0]+': ECM section present');if(/Designated consumer check/.test(t))dcHits++;}
  });
});});
ok(count===142,'142 industries (found '+count+')');
console.log(count+' industries, '+withTpl+' with a suggested plant starting point, '+dcHits+' with a designated-consumer check');
console.log(n+' checks, '+fails+' failed');process.exit(fails?1:0);
