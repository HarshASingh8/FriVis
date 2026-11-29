/* FriVis sample company. Everything here is invented for demonstration and is labelled as sample data wherever it is shown. */
var DEMO = (function () {
  'use strict';
  var ANSWERS = {"cert_s3":4800,"u_name":"Demo user","u_role":"plant","u_purpose":"buyer","u_buyer":"eu","c_name":"Sample Steel Re-rolling Pvt Ltd (demo)","c_form":"Private limited company","c_country":"India","c_state":"Gujarat","c_listed":"No","c_fy":"31 March","c_turnover":"US$10\u201350 million","c_employees":"250\u2013999","c_group":"No","c_eu":"No","i_sector":"manufacturing","i_sub":"Iron and steel","i_acts":["Induction or electric arc furnace melting","Rolling or re-rolling"],"i_srcs":["combustion","process"],"i_desc":"Scrap-based induction melting, billet casting, reheating and bar rolling.","o_sites":[{"name":"Plant 1","type":"Manufacturing plant","country":"India","place":"Gujarat","held":"Owned"}],"o_energy":["Grid electricity","Diesel generator","Furnace oil"],"o_meters":"bills","o_prev":"No","o_refrig":"No","o_dg":"Yes","o_re":["None of these"],"o_st_scrap":"All or most from scrap","o_st_captive":"No","o_ccts":"Not sure","o_eu_sales":"Yes","o_cbam_goods":["steel"],"g_report":"master","g_period":"FY 2025-26","g_audience":["A customer or buyer","Our own management"],"g_deadline":"Within three months","o_dc":"Not sure","r_master":["ghg","energy","ccts","cbam","scope3","targets"],"r_ar":"ar6","r_re_buy":"No","r_base":"This reporting year (first inventory)","r_cc_base":"Partly","r_cc_mon":"Occasionally","r_cb_route":"Scrap-based electric furnace","r_cb_data":"Partly","r_cb_ver":"No","r_cb_prec":"No","r_en_goal":"Cut energy cost","r_en_loads":["Furnaces or kilns","Motors and pumps","Compressed air"],"r_en_prev":"No","r_en_currency":"INR","d_fuels_have":"yes","d_elec_have":"yes","s3_matrix":{"1":"none","2":"na","3":"none","4":"activity","5":"none","6":"activity","7":"activity","8":"na","9":"none","10":"na","11":"na","12":"na","13":"na","14":"na","15":"na"},"p_xref":["BRSR Core"],"p_reviewer":"Owner or director","p_ack":"ok","d_prod_qty":11500,"d_fuels":[{"fuel":"fo6","use":"stationary","unit":"kl","mode":"qty","qty":418,"basis":"Measured (meters or bills)"},{"fuel":"diesel","use":"stationary","unit":"litre","mode":"qty","qty":7200,"basis":"Measured (meters or bills)"},{"fuel":"diesel","use":"mobile","unit":"litre","mode":"qty","qty":3500,"basis":"From purchase records"}],"d_elec":[{"site":"Plant 1","mode":"qty","qty":9420000,"unit":"kWh","basis":"Measured (meters or bills)"}],"e_rate":12,"e_months":[{"m":"Apr","kwh":770000,"cost":6237000},{"m":"May","kwh":800000,"cost":6480000},{"m":"Jun","kwh":760000,"cost":6156000},{"m":"Jul","kwh":720000,"cost":5832000},{"m":"Aug","kwh":735000,"cost":5953500},{"m":"Sep","kwh":770000,"cost":6237000},{"m":"Oct","kwh":795000,"cost":6439500},{"m":"Nov","kwh":785000,"cost":6358500},{"m":"Dec","kwh":815000,"cost":6601500},{"m":"Jan","kwh":835000,"cost":6763500},{"m":"Feb","kwh":850000,"cost":6885000},{"m":"Mar","kwh":785000,"cost":6358500}],"e_pf":[{"kw":1250,"pf1":0.93,"pf2":0.99,"cd":2000,"md":1650}],"cb_lines":[{"product":"steel","cn":"7214","prod":11500,"exp":3200,"direct":1280,"basis":"Calculated from fuel and process data","ver":"No"}],"s3_c4_act":[{"mode":"truck","tonnes":13000,"km":120,"basis":"Measured or from records"}],"s3_c6_act":[{"mode":"air_short","km":40000,"basis":"My own estimate"}],"s3_c7_act":[{"mode":"bus","people":150,"days":280,"km":14,"basis":"My own estimate"}],"t_target":[{"base_year":2024,"base_em":21000,"tgt_year":2030,"tgt_pct":30,"cur_year":2025,"cur_em":19800}],"d_prod_unit":"tonnes of finished steel"};
  var MON = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
  var KWH = [770000, 800000, 760000, 720000, 735000, 770000, 795000, 785000, 815000, 835000, 850000, 785000];
  function bills() {
    var list = [];
    KWH.forEach(function (k, i) {
      var cal = (i + 3) % 12, pf = [0.94, 0.93, 0.93, 0.95, 0.94, 0.93, 0.92, 0.93, 0.94, 0.93, 0.92, 0.93][i];
      list.push({ id: 'd' + i, kind: 'grid', month: cal, kwh: k, kvah: Math.round(k / pf), md: 1480 + (i * 37) % 220, cd: 2000, pf: pf, amount: Math.round(k * 8.1), use: true, src: 'Sample data' });
    });
    [[4, 1200], [7, 1500], [9, 1800], [11, 1200], [1, 1500]].forEach(function (x, i) { list.push({ id: 'g' + i, kind: 'dg', month: x[0], litres: x[1], amount: x[1] * 92, use: true, src: 'Sample data' }); });
    return list;
  }
  function net(NET) {
    var n = NET.fromTemplate('steel'), by = {};
    n.nodes.forEach(function (x) { by[x.name] = x; });
    function P(name, p) { if (by[name]) Object.assign(by[name].p, p); }
    P('Grid supply (HT)', { contract_kva: 2000, md_kva: 1650, pf: 0.94, kv: '33' });
    P('DG set', { rated_kva: 500, pf: 0.8, hours: 180, litres: 7200, kwh_gen: 25000, diesel_price: 92 });
    P('Main transformer', { qty: 1, rated_kva: 2000, nll_kw: 3.2, fll_kw: 19.5, avg_kw: 1150, pf: 0.94, en_hours: 8760, load_hours: 6500 });
    P('Servo stabiliser', { qty: 1, kva: 250, load_kw: 140, eff_pct: 97, hours: 6000, v_min: 380, v_max: 440, needed: 'unsure' });
    P('Main LT panel', { loss_pct: 1 });
    P('Capacitor bank', { kvar: 600, avg_kw: 1150, pf_now: 0.93, pf_target: 0.99 });
    P('Induction melting furnace', { metal: 'steel', qty: 1, kw_rated: 2500, kwh_year: 6900000, tonnes: 11500, hold_pct: 12, pf: 0.95 });
    P('Furnace cooling water pump', { ptype: 'cw', qty: 2, rated_kw: 37, flow_m3h: 280, head_m: 32, throttle: 'part', hours: 6500, load_pct: 80 });
    P('Cooling tower', { qty: 2, fan_kw: 15, t_hot: 41, t_cold: 33, t_wb: 28, vfd: 'no', hours: 6500, load_pct: 85 });
    P('Air compressor', { ctype: 'screw', qty: 2, rated_kw: 37, fad: 6.2, pressure_bar: 7.5, req_bar: 6, unload_pct: 30, leak_pct: 28, hours: 6000, load_pct: 70 });
    P('Rolling mill drive', { drives: 'Rolling mill main drive', qty: 1, shaft_kw: 300, ie: 'ie1', variable: 'no', hours: 4500, load_pct: 65 });
    P('Reheating furnace', { duty: 'reheat', fuel: 'fo6', fuel_qty: 418, fuel_unit: 'kl', fuel_cost: 52000, tonnes: 11000, o2: 8.5, t_stack: 540, t_amb: 30, blower_kw: 30, hours: 4500 });
    P('Combustion air blower', { ftype: 'blower', qty: 1, rated_kw: 30, flow_m3s: 5.5, pressure_pa: 5000, damper: 'part', hours: 4500, load_pct: 75 });
    P('Shop-floor lighting', { tech: 'hpmv', n: 150, watts: 250, hours: 6000, area_m2: 9000, controls: 'manual' });
    P('Scrap charging and melting', { what: 'Induction melting', output: 11500, output_unit: 't' });
    P('Casting into billets', { what: 'Continuous casting', output: 11500, output_unit: 't' });
    P('Reheating', { what: 'Billet reheating', output: 11000, output_unit: 't' });
    P('Rolling', { what: 'Bar rolling', output: 11000, output_unit: 't' });
    P('Finishing and dispatch', { what: 'Cooling bed, cutting, bundling', output: 10800, output_unit: 't' });
    P('Scrap and alloys', { qty_year: 12400, unit: 't' });
    P('Finished steel', { qty_year: 10800, unit: 't' });
    return n;
  }
  function make(NET) { return { a: JSON.parse(JSON.stringify(ANSWERS)), net: net(NET), bills: bills(), stage: 'about' }; }
  return { make: make, NAME: ANSWERS.c_name };
})();
if (typeof module !== 'undefined') module.exports = DEMO;
