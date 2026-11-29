/* Does each report carry what its standard says a report must contain? Checks the generated text of the sample company. */
var FACTORS=require('./factors.js'),C=require('./core.js'),DATA=require('./gwp.json'),CALC=require('./calc.js'),F=require('./flow.js'),R=require('./report.js'),TAX=require('./taxonomy.js'),NET=require('./net.js'),DEMO=require('./demo.js'),BILLS=require('./bills.js');
var fails=0,n=0;function ok(c,m){n++;if(!c){fails++;console.log('FAIL',m);}}
var d=DEMO.make(NET),a0=d.a;
function text(rep,over,pl){
  var a=F.prune(Object.assign({},a0,{g_report:rep,g_period:'FY 2025-26',g_audience:['Our own management'],g_deadline:'No fixed date'},over||{}));
  var r=R.buildReport(a,{FLOW:F,DATA:DATA,convert:C.convert,FACTORS:FACTORS,CALC:CALC,TAXONOMY:TAX,today:'26 Nov 2026',PLANT:pl||null});
  return R.toText(r);
}
var order=CALC.monthOrder(a0.c_fy||'31 March'),sum=BILLS.summarise(d.bills,order);
var rs=NET.resolve(a0,d.net,sum,{DATA:DATA,convert:C.convert,FACTORS:FACTORS,CALC:CALC});
var pl={an:rs.an,measures:[],rate:null,ef:rs.env.gridEf,hasBills:true,cu:rs.an.cu,plantKwh:null,plantFuel:[]};
var CHECKS={
  ghg:[ /* GHG Protocol Corporate Standard, chapter 9 (required information), and the Scope 2 Guidance */
    ['company description and boundary',/Company and boundary/i],['reporting period stated',/Reporting period/i],
    ['Scope 3 inclusion stated',/Scope 3[^\n]{0,120}(included|not included|separate part|left out|not part)/i],
    ['totals independent of credits and offsets',/do not deduct[^\n]{0,60}(credits|offsets|allowances)/i],
    ['each scope separately',/Scope 1[^\n]*\n[\s\S]*Scope 2/i],
    ['each greenhouse gas separately, in tonnes and CO2e',/Emissions by gas/i],
    ['gas table names CO2, CH4 and N2O',/CO2[\s\S]{0,400}CH4[\s\S]{0,400}N2O/i],
    ['fluorinated gases accounted for',/HFC|fluorinated|PFC|SF6/i],
    ['base year and its emissions',/Base-year emissions/i],
    ['methods and factor references',/Method:[\s\S]*Sources/i],
    ['exclusions with reasons',/Exclusions/i],
    ['location-based Scope 2',/location-based/i],['market-based Scope 2 addressed (dual reporting)',/market-based/i],
    ['biogenic carbon reported apart from scopes',/biogenic/i],
    ['assumptions listed',/Assumptions register/i],['status of draft stated',/Status of this draft/i]
  ],
  energy:[ /* ISO 50002 energy audit content, BEE audit practice */
    ['audit scope and basis stated',/desk-based energy audit/i],['energy by source',/Energy by source/i],['specific energy consumption',/Specific energy consumption/i],
    ['energy baseline stated',/baseline/i],['biggest energy uses identified',/Energy by process step|biggest loads|How each utility is working/i],
    ['measures with payback',/payback/i],['measures with cost and saving',/Saving per year|Saved a year/i],['emissions avoided',/tCO2/i],
    ['assumptions and limits',/Assumptions register[\s\S]*Open items and limits/i],['action plan',/What to do next/i],
    ['designated consumer status handled',/designated consumer/i],['not a replacement for an accredited auditor',/accredited energy auditor|accredited/i]
  ],
  cbam:[ /* Regulation (EU) 2023/956 and Implementing Regulation (EU) 2023/1773: data an installation gives its EU importer */
    ['CN code',/CN code|CN/i],['quantity of goods',/t sold to EU|tonnes/i],['direct embedded emissions',/direct/i],['indirect embedded emissions',/indirect/i],
    ['precursors',/precursor/i],['production route or installation',/production route|installation/i],['carbon price paid',/carbon price/i],
    ['verification',/verif/i],['not the official template stated',/does not reproduce|not the official/i]
  ],
  brsr:[ /* SEBI BRSR and BRSR Core */
    ['nine attributes',/nine attributes/i],['greenhouse gas footprint',/Greenhouse gas footprint/i],['energy footprint',/Energy footprint/i],['assurance',/assur/i],['readiness only, not the format',/readiness only|does not fill in the BRSR format/i]
  ],
  ccts:[ /* Indian carbon market */
    ['obligated entity screening',/Carbon market|CCTS|Carbon Credit/i],['baseline year',/baseline/i],['verification',/verif/i],['credits',/credit/i]
  ],
  csrd:[ ['ESRS or CSRD named',/ESRS|CSRD/i],['readiness, not a filing',/draft|readiness|not been filed|has not been reviewed/i] ]
};
Object.keys(CHECKS).forEach(function(rep){
  var t=text(rep,null,pl);
  CHECKS[rep].forEach(function(c){ok(c[1].test(t),rep+': '+c[0]);});
});
/* a company with no data must still be told plainly what it is */
var bare=JSON.parse(JSON.stringify(a0));['d_elec','d_fuels','e_months','d_re','d_fuels_have','d_elec_have'].forEach(function(k){delete bare[k];});
a0=bare;var t0=text('ghg',null,null);
ok(/Status of this draft/i.test(t0)&&/Outline only|Screening draft/.test(t0),'empty company: honest status');
console.log(n+' checks, '+fails+' failed');process.exit(fails?1:0);
