/* FriVis report assembly. Pure functions: answers in, structured report out, then text or HTML (and PDF in pdf.js).
   buildReport(answers, ctx) where ctx = { FLOW, DATA, convert, FACTORS, CALC, TAXONOMY, today }.
   No number is made up here: every figure comes from the user's answers or from a sourced library. */
var REPORT = (function () {
  var APPR_NAME = { equity: 'Equity share', financial: 'Financial control', operational: 'Operational control' };
  var APPR_DESC = {
    equity: 'Each entity counts in proportion to the share you own.',
    financial: 'An entity counts 100% if you control it financially, and 0% if you do not.',
    operational: 'An entity counts 100% if you or a subsidiary run its day-to-day operating policies, and 0% if not.'
  };
  var STATES = ['Generated draft', 'Draft', 'Internally reviewed', 'Approved', 'Independently assured', 'Filed'];
  var REPORT_NAME = { ghg: 'GHG emissions inventory', scope3: 'Scope 3 value-chain screening and estimate', brsr: 'BRSR and BRSR Core readiness report', ccts: 'Carbon market and energy scheme screening', cbam: 'EU carbon border (CBAM) data pack', csrd: 'EU requirements and buyer data readiness', energy: 'Energy audit report', fw: 'Framework readiness checks', master: 'ESG master report' };
  (typeof MODS !== 'undefined' ? MODS : require('./mods.js')).NEW_PARTS.forEach(function (p) { REPORT_NAME[p] = (typeof MODS !== 'undefined' ? MODS : require('./mods.js')).PARTS[p]; });
  var GHG_REQUIRED = [
    'A description of the company and the boundary of the inventory',
    'The reporting period covered',
    'Which activities in Scope 3 are included, if any',
    'Total Scope 1 and Scope 2 emissions, shown independently of any trading of credits',
    'Emissions data separately for each scope',
    'Emissions of each greenhouse gas separately, in tonnes of the gas and in tonnes of carbon dioxide equivalent (CO2e)',
    'The base year, its emissions, and context for any significant change that triggers a recalculation',
    'The methods used to calculate or measure emissions, with references to the emission factors used',
    'Any sources, sites or operations left out, and the reason'
  ];

  function fmt(n, d) { return Number(n).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 2 : d }); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function plural1(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function statusWord(s) { return s === 'verified' ? 'Two sources agree' : s === 'single' ? 'One source' : s === 'yours' ? 'Your factor' : s === 'definition' ? 'By definition' : s === 'screening' ? 'Screening value, not specific to your grid or year' : s; }

  /* Assumption types, shown in the register. */
  var A_TYPE = { yours: 'Your input', derived: 'Worked out from your figures', screening: 'FriVis screening estimate', method: 'Method simplification', source: 'Outside source or date' };
  var A_DEFAULT_REPLACE = {
    yours: 'Replace with an invoiced or metered figure, or keep it and keep your reasoning on file for the verifier.',
    derived: 'Replace with the bill or record that the figure is worked out from.',
    screening: 'FriVis filled this gap from other data you gave. Replace it with measured data and the line turns into a record-based figure.',
    method: 'A simplification of the standard method. A verifier may ask for the fuller method.',
    source: 'Check the source named under Sources. Replace it if your regulator or buyer names another.'
  };
  /* Specific effect and replacement text for the assumptions that matter most. First match wins. */
  var AREG_RULES = [
    [/^Fuel factors come from the US EPA/, 'source', 'Small for gas and liquid fuels. For coal and other solid fuels it can move either way.', 'Use the calorific value on your supplier\'s fuel analysis and tell the verifier.'],
    [/only carbon dioxide is counted/, 'method', 'Understates Scope 1 slightly.', 'Add vehicle methane and nitrous oxide using factors for your vehicle types, outside FriVis.'],
    [/^Fuel quantity for .* is your own estimate/, 'yours', 'Either direction. Moves one-for-one with the quantity.', 'Enter litres, kg or cubic metres from invoices, fuel-card statements or tank logs.'],
    [/^Fuel quantity for .* worked out as amount spent/, 'derived', 'Moves with the price you gave.', 'Enter the quantity printed on the invoice.'],
    [/^Fuel quantities were taken from the plant map/, 'screening', 'Either direction. Rests on the quantities typed into each furnace, boiler or generator.', 'File fuel invoices or tank logs in the data step. They take over from the map.'],
    [/^Refrigerant leakage is taken to equal/, 'method', 'Understates in a year with a first fill. Overstates when stock is topped up for later use.', 'Use the equipment charge and a measured leak rate.'],
    [/^Market-based Scope 2 treats/, 'method', 'The market-based figure may differ from one built on the residual-mix factor.', 'Load the residual-mix factor for your country when your grid authority publishes it.'],
    [/^The grid factor is for carbon dioxide only/, 'source', 'Understates Scope 2 slightly.', 'Use a CO2e grid factor if your grid authority publishes one.'],
    [/^You supplied the grid factor/, 'yours', 'Depends on your factor.', 'Keep the source document for the verifier.'],
    [/^Electricity was not billed in the data you filed/, 'screening', 'Either direction. Rests on rating, load factor and running hours of each machine.', 'File 12 months of electricity bills. They take over from the map.'],
    [/^The grid factor is a screening value/, 'screening', 'A world average can sit well above or below the factor for your own grid.', 'Enter the factor your grid authority publishes, with its source.'],
    [/^Some electricity quantities are estimates/, 'derived', 'Either direction.', 'Enter kWh from 12 months of bills.'],
    [/^Plant analysis: where no measured power/, 'derived', 'Either direction. Large motors and long running hours dominate the result.', 'Put a meter or a clamp reading on the largest items and enter measured kW or kWh.'],
    [/^Saving measures assume/, 'method', 'Overstates the saving of measures with maintenance cost, tax or price rises.', 'Run your own cash-flow model for large investments.']
  ];
  var SENS = 25;   /* percent, for the illustration of what an estimate could change */

  function buildReport(a, ctx) {
    var F = ctx.FLOW, C = ctx.CALC, FAC = ctx.FACTORS, TAX = ctx.TAXONOMY, today = ctx.today || F.CHECKED;
    var parts = F.partsOf(a);
    var ar = a.r_ar || 'ar6';
    var inv = C.inventory(a, { DATA: ctx.DATA, convert: ctx.convert, FACTORS: FAC, plantKwh: ctx.PLANT ? ctx.PLANT.plantKwh : null, plantFuel: ctx.PLANT ? ctx.PLANT.plantFuel : [] });
    var findings = F.rulesForParts(a);
    var FWX = ctx.FRAMEWORKS || (typeof FRAMEWORKS !== 'undefined' ? FRAMEWORKS : require('./frameworks.js'));
    function srcOf(id) { return F.SRC[id] || FWX.SRC[id]; }
    var fwEval = (parts.indexOf('fw') >= 0 ? (a.r_fw || []) : []).map(function (id) { return FWX.get(id); }).filter(Boolean).map(function (fw) { return { fw: fw, ap: fw.applies(a, F), rd: FWX.readiness(fw, a, inv) }; });
    fwEval.forEach(function (x) { findings.push({ id: 'fw_' + x.fw.id, title: x.fw.name, src: x.fw.src, st: x.ap.st, why: x.ap.why }); });
    var MODX = ctx.MODS || (typeof MODS !== 'undefined' ? MODS : require('./mods.js'));
    var modRes = MODX.run(a, { FACTORS: FAC, now: ctx.now }, inv, parts);
    var actions = [], open = [], sections = [], assumptions = [];
    function act(partKey, what, why) { actions.push({ part: partKey, what: what, why: why }); }
    var areg = [];   /* the same assumptions with a type, the effect on the result and how to replace them */
    function assume(t, type, effect, replace) {
      if (assumptions.indexOf(t) >= 0) return;
      assumptions.push(t);
      var m = AREG_RULES.filter(function (r) { return r[0].test(t); })[0];
      var ty = type || (m && m[1]) || (/your own estimate|you supplied|you entered|you gave|you chose/i.test(t) ? 'yours' : /worked out|estimated from|divided by|taken from the plant map/i.test(t) ? 'derived' : /come from|were read from|factor/i.test(t) ? 'source' : 'method');
      areg.push({ type: ty, text: t, effect: effect || (m && m[2]) || '', replace: replace || (m && m[3]) || A_DEFAULT_REPLACE[ty] });
    }
    function lab(id) { var q = F.qById(id); return q && F.isShown(q, a) ? F.labelOf(q, a) : ''; }
    var sectorLabel = ((F.optionsOf(F.qById('i_sector'), a).filter(function (o) { return o.v === a.i_sector; })[0]) || {}).label || '';

    /* ----- components, for "how close can this report get" ----- */
    var comps = [];   // {scope, item, st: done|estimate|gap|notcalc|na, note, submit}
    function comp(scope, item, st, note, submit) { comps.push({ scope: scope, item: item, st: st, note: note || '', submit: submit || '' }); }
    var f = inv.fuels, r = inv.refrig, e = inv.elec;
    var s1known = f.rows.length > 0 || r.rows.length > 0 || a.d_fuels_have === 'nofuel';
    var fuelEst = f.rows.some(function (x) { return x.basis === 'My own estimate' || x.basis === 'Worked out from spend and your price'; });
    if (a.d_fuels_have === 'nofuel') comp('Scope 1', 'Fuel burned on site', 'na', 'You reported no fuel burned.');
    else if (f.rows.length && f.fromPlant) comp('Scope 1', 'Fuel burned on site', 'estimate', f.rows.length + ' fuel line(s) taken from the quantities typed into the plant map.', 'Fuel purchase invoices, fuel-card statements or tank logs for the year (they take over from the map)');
    else if (f.rows.length) comp('Scope 1', 'Fuel burned on site', fuelEst ? 'estimate' : 'done', f.rows.length + ' fuel line(s) calculated.', fuelEst ? 'Invoices or tank logs for the lines marked as estimates' : '');
    else comp('Scope 1', 'Fuel burned on site', 'gap', 'No usable fuel line.', 'Fuel purchase invoices, fuel-card statements or tank logs for the year');
    if (a.o_refrig === 'No') comp('Scope 1', 'Refrigerant leaks', 'na', 'You reported no refrigeration or air conditioning.');
    else if (a.o_refrig === 'Yes' || a.o_refrig === 'Not sure') {
      if (r.rows.length) comp('Scope 1', 'Refrigerant leaks', 'done', r.rows.length + ' gas(es) calculated from refills.');
      else comp('Scope 1', 'Refrigerant leaks', 'gap', 'Not calculated.', 'Refill invoices (kg) and the nameplate gas of each unit');
      if (r.skipped.length || (a.r_refrig_other || []).filter(function (x) { return x !== '!none' && x !== 'None of these'; }).length) comp('Scope 1', 'Refrigerants FriVis cannot convert yet', 'notcalc', 'Some gases you use have no usable value here.', 'Refill kg of each gas, for a specialist to convert');
    }
    F.uncalcSources(a).forEach(function (t) { comp('Scope 1', TAX.TAGS[t].label, 'notcalc', 'FriVis has no sourced method for this source yet.', TAX.TAGS[t].collect); });
    if (a.d_elec_have === 'noelec') comp('Scope 2', 'Purchased electricity', 'na', 'You reported buying no electricity.');
    else if (e.ok) comp('Scope 2', 'Purchased electricity', e.estimated ? 'estimate' : 'done', fmt(e.mwh, 1) + ' MWh' + (e.screening ? ' estimated from the plant map' : '') + ' with a ' + (e.efStatus === 'yours' ? 'factor you supplied.' : e.screeningEf ? 'screening grid factor (not specific to your grid or year).' : 'sourced grid factor.'), (e.screening ? 'Twelve months of electricity bills per site (they take over from the map)' : '') + (e.screeningEf ? (e.screening ? '; ' : '') + 'The grid factor your authority publishes for the year' : ''));
    else comp('Scope 2', 'Purchased electricity', 'gap', e.reason || 'No electricity quantity.', 'Twelve months of electricity bills per site' + (e.rows ? ', and a grid factor with its source' : ''));
    if (F.has(a.o_energy, 'Purchased steam or heat')) comp('Scope 2', 'Purchased steam or heat', 'notcalc', 'FriVis has no sourced factor for steam or heat.', 'Quantity of steam or heat bought and the supplier\'s emission factor');
    if (F.wants(a, 'scope3')) inv.s3.cats.forEach(function (c) {
      if (c.avail === 'na') comp('Scope 3', 'Category ' + c.n + ': ' + c.name, 'na', 'Marked not relevant.');
      else if (c.status === 'estimated') comp('Scope 3', 'Category ' + c.n + ': ' + c.name, c.quality.indexOf('own estimates') >= 0 ? 'estimate' : 'done', c.method);
      else if (c.status === 'reported') comp('Scope 3', 'Category ' + c.n + ': ' + c.name, c.quality.indexOf('own estimates') >= 0 ? 'estimate' : 'done', 'Figures you supplied.');
      else comp('Scope 3', 'Category ' + c.n + ': ' + c.name, 'gap', c.method || 'No answer given.', c.submit);
    });
    var tally = { done: 0, estimate: 0, gap: 0, notcalc: 0, na: 0 };
    comps.forEach(function (c) { tally[c.st]++; });
    var relevant = tally.done + tally.estimate + tally.gap + tally.notcalc;
    var reach = relevant ? Math.round((tally.done + tally.estimate) / relevant * 100) : 0;

    /* ----- 1. Summary ----- */
    var sum = [];
    sum.push({ t: 'kv', rows: [
      ['Company', a.c_name], ['Report', REPORT_NAME[a.g_report]], ['Period', a.g_period],
      ['Prepared for', a.u_name + (a.u_client === 'yes' ? ' (consultant, on behalf of the client)' : '')],
      ['Readers', lab('g_audience')], ['Needed', a.g_deadline],
      ['Date generated', today], ['Rules last checked', F.CHECKED],
      ['Status', 'Generated draft. Not reviewed, approved or assured.']
    ] });
    if (parts.indexOf('ghg') >= 0 || parts.indexOf('scope3') >= 0 || parts.indexOf('energy') >= 0) {
      var heads = [];
      if (parts.indexOf('ghg') >= 0 || parts.indexOf('energy') >= 0) {
        heads.push(['Scope 1 (tCO2e)', s1known ? fmt(inv.scope1, 2) : 'Not calculated']);
        heads.push(['Scope 2, location-based (tCO2e)', e.ok ? fmt(inv.scope2loc, 2) : 'Not calculated']);
        if (e.ok && a.r_re_buy === 'Yes') heads.push(['Scope 2, market-based (tCO2e)', fmt(inv.scope2mkt, 2)]);
      }
      if (parts.indexOf('scope3') >= 0) heads.push(['Scope 3 quantified (tCO2e)', fmt(inv.s3.total, 2) + ' (' + inv.s3.quantified + ' of 15 categories)']);
      heads.push(['Components quantified', tally.done + tally.estimate + ' of ' + relevant + ' relevant (' + reach + '%)']);
      sum.push({ t: 'h', text: 'Headline numbers' });
      sum.push({ t: 'kv', rows: heads });
      sum.push({ t: 'note', text: 'The percentage counts components, not tonnes. A missing component can be small or large. It shows how complete the inputs are, not how accurate the totals are.' });
    }
    sum.push({ t: 'note', text: 'This draft was assembled from your answers. FriVis does not invent emission factors. Anything not known is worked out from your other figures and marked as an estimate, or left as a gap.' });
    /* The summary block is no longer part of the report; the dashboard shows the headline numbers. */

    /* ----- 1b. Status of this draft: always first, so nobody reads a screening draft as a finished inventory ----- */
    var q12 = inv.quality ? inv.quality.s12 : null, qall = inv.quality ? inv.quality.all : null;
    var emissionsPart = parts.indexOf('ghg') >= 0 || parts.indexOf('scope3') >= 0 || parts.indexOf('energy') >= 0;
    var stb = [], draftLevel = 'draft';
    if (emissionsPart && relevant) {
      var estPct = qall && qall.total > 0 ? qall.estimatedPct : 0, verdict;
      if (!(qall && qall.total > 0)) { draftLevel = 'none'; verdict = ['not', 'Outline only', 'Nothing could be calculated yet', 'No emissions could be calculated from the data filed, so this is an outline and not a result. The list under "What to do next" says what to collect first.']; }
      else if (reach < 50) { draftLevel = 'screening'; verdict = ['check', 'Screening draft', 'The totals leave out major components', 'Major components have no data yet. The totals below leave them out, so they are lower bounds and not the company\'s full footprint. Use them to see where to collect data, not to disclose.']; }
      else if (estPct >= 50) { draftLevel = 'estimated'; verdict = ['likely', 'Mostly estimated', 'More than half of the tonnes rest on estimates', 'The estimates are worked out from spend, from the plant map, or from your own figures. Good for planning. Replace them with records before the report goes outside the company.']; }
      else { draftLevel = 'records'; verdict = ['applies', 'Mostly record-based', 'Most tonnes rest on your records', 'Most tonnes rest on bills, meters and records you supplied. A person must still review it, and the gaps listed in this report should be closed before it is filed or published.']; }
      stb.push({ t: 'find', st: verdict[0], label: verdict[1], title: verdict[2], text: verdict[3], src: [], nosrc: false });
      stb.push({ t: 'kv', rows: [
        ['Components quantified', (tally.done + tally.estimate) + ' of ' + relevant + ' relevant (' + reach + '%)'],
        ['Share of quantified tonnes resting on estimates', fmt(estPct, 0) + '%'],
        ['Left out of the totals', (function () { var miss = comps.filter(function (c) { return c.st === 'gap' || c.st === 'notcalc'; }).map(function (c) { return c.item.replace(/\s*\(.*$/, ''); }); return miss.length ? miss.slice(0, 5).join('; ') + (miss.length > 5 ? '; and ' + (miss.length - 5) + ' more' : '') + '. Each can add to the real total.' : 'Nothing flagged.'; })()]
      ] });
      stb.push({ t: 'p', text: 'The sections "Assumptions register" and "Data quality and completeness" list every estimate, where it comes from, what it could change and how to replace it.' });
    } else {
      stb.push({ t: 'p', text: 'Generated draft. It has not been reviewed, approved or assured, and nothing in it has been filed.' });
    }
    sections.push({ id: 'status', title: 'Status of this draft', blocks: stb });

    /* ----- 2. Company profile ----- */
    var prof = [];
    var sites = a.o_sites || [];
    prof.push({ t: 'kv', rows: [
      ['Legal name', a.c_name], ['Legal form', a.c_form],
      ['Headquarters', a.c_country + (a.c_state ? ', ' + a.c_state : '')],
      ['Listed', a.c_listed + (a.c_listed === 'Yes' && a.c_rank ? ' (' + lab('c_rank') + ')' : '')],
      ['Reporting period', a.g_period || 'Not stated'], ['Financial year ends', a.c_fy], ['Turnover', a.c_turnover], ['Employees', a.c_employees],
      ['Industry', sectorLabel + ' / ' + a.i_sub],
      ['Activities', lab('i_acts') || 'None listed'], ['What it does', a.i_desc]
    ] });
    if (a.c_group === 'Yes' && a.c_boundary) prof.push({ t: 'p', text: 'Boundary approach chosen: ' + APPR_NAME[a.c_boundary] + '. ' + APPR_DESC[a.c_boundary] + ' Keep the same approach every year and record the choice in the report.' });
    else if (a.c_group === 'No') prof.push({ t: 'p', text: 'The company has no subsidiaries or joint ventures, so the reporting boundary is the company itself and its own sites.' });
    if (sites.length) {
      prof.push({ t: 'table', head: ['Site', 'Type', 'Location', 'Held'], rows: sites.map(function (s) { return [s.name, s.type, s.country + (s.place ? ', ' + s.place : ''), s.held]; }) });
      var leased = sites.filter(function (s) { return s.held === 'Leased or rented'; }).length;
      if (leased) prof.push({ t: 'p', text: leased + ' of ' + sites.length + ' site(s) are leased or rented. Whether their emissions fall inside the boundary depends on the approach and the lease terms. Confirm each before the inventory is final.' });
    }
    var tags = TAX.tagsOf(a.i_sector, a.i_sub), mine = F.srcTags(a);
    if (mine.length) prof.push({ t: 'p', text: 'Emission sources you reported for this industry: ' + mine.map(function (t) { return TAX.TAGS[t].label; }).join('; ') + '.' });
    sections.push({ id: 'profile', title: 'Company and boundary', blocks: prof });

    /* ----- 3. Rules ----- */
    var rb = [];
    rb.push({ t: 'p', text: 'FriVis checked each rule against your answers. Each finding shows why, and where the rule comes from.' });
    findings.forEach(function (x) { rb.push({ t: 'find', st: x.st, label: F.ST[x.st], title: x.title, text: x.why + (x.watch ? ' Still moving: ' + x.watch : '') + (x.chk ? ' Checked ' + x.chk + '.' : ''), src: x.src.map(srcOf), nosrc: x.src.length === 0 }); });
    if (!F.isIndia(a) && !F.isEU(a)) rb.push({ t: 'note', text: 'The company is headquartered in ' + a.c_country + '. FriVis has not judged the rules of that country. Only the EU and Indian rules above were checked, and the calculation parts follow the voluntary GHG Protocol.' });
    sections.push({ id: 'rules', title: 'Which rules apply', blocks: rb });

    /* ----- 4. Parts ----- */
    var s1b = function (b) {
      /* Scope 1 table and gas split */
      if (f.rows.length) {
        b.push({ t: 'h', text: 'Scope 1: fuel burned (calculated)' });
        b.push({ t: 'table', head: ['Fuel and use', 'Quantity', 'Energy (GJ)', 'CO2 (t)', 'CH4 (kg)', 'N2O (kg)', 'tCO2e'], rows: f.rows.map(function (x) {
          return [x.fuel + ' (' + (x.use === 'stationary' ? 'stationary' : 'vehicles') + ')', fmt(x.qty) + ' ' + x.unit, fmt(x.gj, 1), fmt(x.co2 || x.bio, 3) + (x.bio ? ' (biogenic)' : ''), x.ch4 == null ? 'n/a' : fmt(x.ch4 * 1000, 3), x.n2o == null ? 'n/a' : fmt(x.n2o * 1000, 3), x.ok ? fmt(x.co2e, 3) : 'not calculated']; }) });
        b.push({ t: 'p', text: 'Method: quantity, converted to energy using the US EPA heat content of the fuel, times the EPA emission factor per unit of energy. Methane and nitrous oxide are converted with the ' + ar.toUpperCase() + ' 100-year warming potentials. Source: US EPA GHG Emission Factors Hub 2025 (read through a secondary summary; one source).' });
        assume('Fuel factors come from the US EPA Emission Factors Hub. They give carbon dioxide per unit of energy. The heat content of the same fuel can differ between countries and grades (coal especially), so for coal and other solid fuels check your own fuel\'s calorific value.');
        if (f.rows.some(function (x) { return x.use === 'mobile'; })) { assume('For fuel burned in vehicles and machinery only carbon dioxide is counted. Methane and nitrous oxide from vehicles depend on vehicle type and are not included, which slightly understates Scope 1.'); }
        if (f.tot.bio > 0) b.push({ t: 'p', text: 'Biogenic carbon dioxide (from biomass and biofuels) is ' + fmt(f.tot.bio, 3) + ' t. The GHG Protocol asks for it to be reported separately from the scopes, so it is not in the totals above.' });
        f.issues.forEach(function (s) { b.push({ t: 'note', text: s }); });
        if (f.fromPlant) { b.push({ t: 'note', text: 'No fuel records were filed, so these lines come from the fuel quantities typed into furnaces, boilers and generator sets on the plant map. Treat them as an estimate until fuel invoices or tank logs are filed.' }); assume('Fuel quantities were taken from the plant map, because no fuel records were filed. FriVis used the fuel and yearly quantity entered for each furnace, boiler or generator set.'); }
        f.rows.forEach(function (x) { if (x.basis === 'My own estimate') assume('Fuel quantity for ' + x.fuel + ' is your own estimate.'); if (x.basis === 'Worked out from spend and your price') assume('Fuel quantity for ' + x.fuel + ' was worked out as amount spent divided by the price you gave.'); });
      }
      if (r.rows.length) {
        b.push({ t: 'h', text: 'Scope 1: refrigerant and gas leaks (calculated)' });
        b.push({ t: 'table', head: ['Gas', 'Refilled (kg)', 'Warming potential', 'Source check', 'tCO2e'], rows: r.rows.map(function (x) { return [x.label, fmt(x.kg), fmt(x.gwp, 1), statusWord(x.status), fmt(x.t, 3)]; }) });
        b.push({ t: 'p', text: 'Calculation: kilograms refilled, divided by 1,000, times the warming potential. Blends are split into their gases by mass share, and each gas is converted with its own ' + ar.toUpperCase() + ' 100-year value.' });
        assume('Refrigerant leakage is taken to equal the amount refilled in the year (the usual simple method). It ignores gas still in the equipment and any first-time charge.');
      }
      r.skipped.forEach(function (s) { b.push({ t: 'note', text: s.label + ' was not calculated. ' + s.why }); });
      var oth = (a.r_refrig_other || []).filter(function (x) { return x !== '!none' && x !== 'None of these'; });
      if (oth.indexOf('r22') >= 0) b.push({ t: 'note', text: 'R-22 and other HCFCs are controlled under the Montreal Protocol, not counted as gases in this inventory. FriVis has no value for them. Record the quantities and report them separately.' });
      if (oth.indexOf('hc') >= 0 || oth.indexOf('co2nh3') >= 0) b.push({ t: 'note', text: 'Hydrocarbon, CO2 and ammonia refrigerants were reported. FriVis does not convert them. Their warming potentials are low or zero, but check the value for each gas before you leave them out.' });
      if (oth.indexOf('unsure') >= 0) act('ghg', 'Read the refrigerant type from each equipment nameplate or refill invoice', 'The gas decides the warming potential.');
      if (a.o_refrig === 'Not sure') act('ghg', 'Check whether any site has refrigeration or air conditioning', 'Leaks from these are Scope 1 emissions.');
    };
    var s2b = function (b) {
      b.push({ t: 'h', text: 'Scope 2: purchased electricity' });
      if (!e.ok) {
        b.push({ t: 'note', text: 'Scope 2 was not calculated. ' + (e.reason || '') });
        return;
      }
      var rows2 = [['Electricity bought', fmt(e.mwh, 2) + ' MWh'], ['Grid factor', fmt(e.ef, 4) + ' t CO2 per MWh (' + e.efLabel + ', ' + statusWord(e.efStatus) + ')'], ['Location-based Scope 2', fmt(e.loc, 3) + ' tCO2e']];
      if (a.r_re_buy === 'Yes') { rows2.push(['Covered by contracts or certificates', fmt(e.covered, 2) + ' MWh']); rows2.push(['Market-based Scope 2', fmt(e.market, 3) + ' tCO2e']); }
      b.push({ t: 'kv', rows: rows2 });
      b.push({ t: 'p', text: 'Method: MWh bought times the grid factor. ' + e.efNote });
      if (e.screening) {
        b.push({ t: 'note', text: 'No electricity bills were filed. The quantity above is estimated from the plant map: what the equipment draws, plus losses, less what is generated on site. ' + e.screenNote + ' Treat Scope 2 as an estimate until 12 months of bills are filed.' });
        assume('Electricity was not billed in the data you filed, so purchased electricity is estimated from the plant map: ' + fmt(e.mwh, 1) + ' MWh a year. ' + e.screenNote);
      }
      if (e.screeningEf) {
        b.push({ t: 'note', text: 'The grid factor is a screening value: ' + e.efLabel + '. It is not the factor for your grid and year. Enter the factor your grid authority publishes, with its source, and it replaces this one.' });
        assume('The grid factor is a screening value (' + e.efLabel + '). ' + e.efNote);
      }
      if (e.efStatus === 'single') b.push({ t: 'note', text: 'This grid factor has one source reading only. Confirm it against the grid authority\'s own table before filing.' });
      if (a.r_re_buy !== 'Yes') b.push({ t: 'note', text: 'Market-based Scope 2 is not reported separately: no renewable contracts or certificates were listed. Without instruments a market-based figure would use a supplier or residual-mix factor, which FriVis has not loaded, so only the location-based figure is given. The GHG Protocol Scope 2 Guidance asks for both where both exist.' });
      if (a.r_re_buy === 'Yes') {
        if (e.over) b.push({ t: 'note', text: 'Your renewable contracts cover more than the electricity you bought. Only the part you bought is counted.' });
        assume('Market-based Scope 2 treats the renewable electricity you listed as zero-emission, and all other electricity at the grid factor. The residual-mix factor, which the GHG Protocol prefers for market-based reporting, is not loaded.');
      }
      assume('The grid factor is for carbon dioxide only. Methane and nitrous oxide from power generation are not added.');
      if (e.efStatus === 'yours') assume('You supplied the grid factor and its source. FriVis did not check it.');
      if (e.estimated && !e.screening) assume('Some electricity quantities are estimates or were worked out from the amount paid and an average price.');
    };
    parts.forEach(function (p) {
      var b = [], title = F.PART_NAMES[p];
      if (p === 'ghg') {
        b.push({ t: 'p', text: 'This part follows the GHG Protocol Corporate Standard. Scope 1 is what you burn or leak on your own sites. Scope 2 is the electricity, steam or heat you buy. Scope 3, your value chain, is a separate part.' });
        b.push({ t: 'p', text: 'Warming potentials: ' + ar.toUpperCase() + ', 100-year horizon. A warming potential converts one tonne of a gas into tonnes of carbon dioxide equivalent (CO2e), so gases can be added together.' });
        s1b(b); s2b(b);
        /* Each greenhouse gas separately, in tonnes of the gas and in tonnes of CO2e (GHG Protocol Corporate Standard, chapter 9) */
        b.push({ t: 'h', text: 'Emissions by gas' });
        var ch4e = 0, n2oe = 0; f.rows.forEach(function (x) { if (x.ok) { ch4e += x.ch4e || 0; n2oe += x.n2oe || 0; } });
        var hfcKg = 0, hfcT = 0, sf6Kg = 0, sf6T = 0; r.rows.forEach(function (x) { if (/SF6/i.test(x.label)) { sf6Kg += x.kg; sf6T += x.t; } else { hfcKg += x.kg; hfcT += x.t; } });
        var gasRows = [['Carbon dioxide (CO2), fossil fuels', s1known ? fmt(f.tot.co2, 3) : 'Not calculated', s1known ? fmt(f.tot.co2, 3) : 'Not calculated'],
          ['Methane (CH4), stationary fuel use', s1known ? fmt(f.tot.ch4, 5) : 'Not calculated', s1known ? fmt(ch4e, 3) : 'Not calculated'],
          ['Nitrous oxide (N2O), stationary fuel use', s1known ? fmt(f.tot.n2o, 5) : 'Not calculated', s1known ? fmt(n2oe, 3) : 'Not calculated'],
          ['Hydrofluorocarbons (HFCs), refrigerant refills', r.rows.length ? fmt(hfcKg / 1000, 4) : (a.o_refrig === 'No' ? 'None reported' : 'Not calculated'), r.rows.length ? fmt(hfcT, 3) : (a.o_refrig === 'No' ? '0' : 'Not calculated')],
          ['Sulphur hexafluoride (SF6)', sf6Kg > 0 ? fmt(sf6Kg / 1000, 4) : 'None reported', sf6Kg > 0 ? fmt(sf6T, 3) : '0'],
          ['Perfluorocarbons (PFCs) and nitrogen trifluoride (NF3)', 'Not reported', 'Not reported'],
          ['Scope 2, electricity (grid factor covers CO2 only)', e.ok ? fmt(e.loc, 3) : 'Not calculated', e.ok ? fmt(e.loc, 3) : 'Not calculated']];
        b.push({ t: 'table', head: ['Gas', 'Tonnes of the gas', 'tCO2e'], rows: gasRows });
        b.push({ t: 'p', text: 'Methane and nitrous oxide are converted with the ' + ar.toUpperCase() + ' 100-year warming potentials. Process emissions, vehicle methane and nitrous oxide, and PFCs and NF3 are not quantified by FriVis; where your industry has them they are listed under Exclusions below.' });
        b.push({ t: 'p', text: 'Scope 3 (value chain): ' + (parts.indexOf('scope3') >= 0 ? 'included in the separate Scope 3 part of this report.' : 'not included in this report. Scope 1 and Scope 2 only.') });
        b.push({ t: 'h', text: 'Totals' });
        var tot = [['Scope 1', s1known ? fmt(inv.scope1, 2) + ' tCO2e' : 'Not calculated'], ['Scope 2, location-based', e.ok ? fmt(inv.scope2loc, 2) + ' tCO2e' : 'Not calculated']];
        if (e.ok && s1known) tot.push(['Scope 1 + Scope 2 (location-based)', fmt(inv.total12, 2) + ' tCO2e']);
        if (e.ok && s1known && a.r_re_buy === 'Yes') tot.push(['Scope 1 + Scope 2 (market-based)', fmt(inv.scope1 + inv.scope2mkt, 2) + ' tCO2e']);
        if (inv.bio > 0) tot.push(['Biogenic CO2 (reported separately)', fmt(inv.bio, 2) + ' t']);
        b.push({ t: 'kv', rows: tot });
        if (inv.total12 != null && inv.total12 > 0) b.push({ t: 'bars', title: 'Emissions by source (tCO2e)', unit: 'tCO2e', rows: [['Fuel burned', f.tot.co2e], ['Refrigerants', r.total], ['Electricity (location-based)', inv.scope2loc]].filter(function (x) { return x[1] > 0; }) });
        if (inv.intensity != null) b.push({ t: 'p', text: 'Intensity: ' + fmt(inv.intensity, 4) + ' tCO2e (Scope 1 + 2, location-based) per ' + (a.d_prod_unit || 'unit of output') + ', from ' + fmt(a.d_prod_qty) + ' ' + (a.d_prod_unit || 'units') + ' produced.' });
        if (inv.sec != null) b.push({ t: 'p', text: 'Specific energy consumption: ' + fmt(inv.sec, 4) + ' GJ per ' + (a.d_prod_unit || 'unit of output') + ' (fuel energy plus electricity at 3.6 GJ per MWh).' });
        b.push({ t: 'h', text: 'What a GHG Protocol report must contain' });
        b.push({ t: 'ul', items: GHG_REQUIRED });
        b.push({ t: 'p', text: 'These totals do not deduct any carbon credits, offsets or allowances, bought or sold. Report any such instruments separately.' });
        b.push({ t: 'p', text: 'Biogenic carbon dioxide (from biomass and biofuels) is reported apart from the scopes: ' + (inv.bio > 0 ? fmt(inv.bio, 3) + ' t.' : 'none reported.') });
        b.push({ t: 'p', text: 'Base year: ' + (a.r_base || 'not chosen') + '. The base year is the comparison point for later years. Recalculate it when the boundary or methods change significantly.' });
        b.push({ t: 'p', text: 'Base-year emissions: ' + (a.r_base === 'This reporting year (first inventory)' ? 'this year is the base year, so the base-year emissions are the totals above' + (s1known && e.ok ? ' (Scope 1 ' + fmt(inv.scope1, 2) + ' and Scope 2 location-based ' + fmt(inv.scope2loc, 2) + ' tCO2e).' : ', once the missing components are filled in.') : a.r_base === 'An earlier year with reliable data' ? 'the earlier base year is not held in this report. Enter its emissions in the Targets part so the comparison can be drawn, and record any recalculation.' : 'no base year has been chosen, so no base-year emissions are stated.') + ' The recalculation policy and the significance threshold that triggers it are yours to set and to state.' });
        b.push({ t: 'h', text: 'Exclusions' });
        var excl = comps.filter(function (c) { return c.scope !== 'Scope 3' && (c.st === 'gap' || c.st === 'notcalc' || c.st === 'na'); });
        if (excl.length) b.push({ t: 'ul', items: excl.map(function (c) { return c.item + ': ' + (c.st === 'na' ? 'left out because you reported none (' + c.note.toLowerCase().replace(/\.$/, '') + ').' : c.st === 'gap' ? 'left out, no data was filed.' : 'left out, FriVis has no sourced method for it yet.'); }) });
        else b.push({ t: 'p', text: 'No Scope 1 or Scope 2 source was left out of the totals.' });
        if (a.r_base === 'Not decided yet') act('ghg', 'Decide the base year', 'Every later comparison depends on it.');
        if (a.o_prev === 'No') act('ghg', 'Record the data sources and methods now, since this is the first inventory', 'Later years and any auditor will need to repeat them.');
        if (a.o_meters === 'none') act('ghg', 'Start recording monthly energy and fuel use for every site', 'No data means no inventory.');
        else if (a.o_meters === 'bills') act('ghg', 'Collect 12 months of bills and fuel purchase records per site', 'Bills are enough for a first inventory, if complete.');
        if (a.o_dg === 'Yes' && !f.rows.some(function (x) { return x.id === 'diesel'; })) act('ghg', 'Collect diesel purchase or generator logs', 'Generators are a Scope 1 source and no diesel line was entered.');
        var x = a.p_xref || [];
        if (x.length && x.indexOf('No mapping') < 0) {
          b.push({ t: 'h', text: 'Framework mapping' });
          var m = [];
          if (x.indexOf('BRSR Core') >= 0) m.push(['BRSR Core', 'Greenhouse gas footprint is one of its nine attributes. This inventory supplies the Scope 1 and Scope 2 figures behind it.']);
          if (x.indexOf('GRI Standards') >= 0) m.push(['GRI Standards', 'GRI 305 (Emissions): direct emissions map to 305-1 and energy indirect emissions to 305-2.']);
          if (x.indexOf('ISSB IFRS S2') >= 0) m.push(['ISSB IFRS S2', 'IFRS S2 asks for Scope 1, 2 and 3 emissions measured under the GHG Protocol. Add the Scope 3 part for the full set.']);
          b.push({ t: 'table', head: ['Framework', 'How this inventory connects'], rows: m });
          b.push({ t: 'note', text: 'The mapping lines come from general knowledge of these frameworks. FriVis has not checked them against the framework texts yet. The mapping changes no number.' });
        }
      }
      if (p === 'scope3') {
        b.push({ t: 'p', text: 'Scope 3 is every emission in your value chain that is not in Scope 1 or 2. The GHG Protocol splits it into 15 categories: 8 upstream (before your own operations) and 7 downstream (after you sell). FriVis calculates a category only where you gave data and it holds a sourced method. Otherwise the category shows as not quantified, with what to submit.' });
        var rows3 = inv.s3.cats.map(function (c) {
          var stt = c.status === 'estimated' ? 'Estimated from activity data' : c.status === 'reported' ? 'Figures you supplied' : c.status === 'na' ? 'Not relevant (your answer)' : c.avail === '' ? 'Not answered' : 'Not quantified';
          return [String(c.n), c.name, stt, c.status === 'estimated' || c.status === 'reported' ? fmt(c.t, 2) : '-'];
        });
        b.push({ t: 'table', head: ['No.', 'Category', 'Status', 'tCO2e'], rows: rows3 });
        b.push({ t: 'kv', rows: [['Quantified so far', fmt(inv.s3.total, 2) + ' tCO2e across ' + inv.s3.quantified + ' of 15 categories'], ['Not quantified', (15 - inv.s3.quantified - inv.s3.cats.filter(function (c) { return c.status === 'na'; }).length) + ' categories, shown below with what to collect']] });
        var c1 = inv.s3.cats[0];
        b.push({ t: 'note', text: 'The Scope 3 total is a floor, not an estimate of the whole value chain. Categories left out may be the largest. ' + (c1.status === 'estimated' || c1.status === 'reported' ? 'Category 1 (purchased goods and services) is quantified here' + (c1.avail === 'spend' ? ', from spend, which is the lowest-accuracy method' : '') + '. Replace the largest lines with supplier data when you can.' : 'For many companies purchased goods (category 1) is the biggest. Add it using spend, quantities with factors, or supplier figures.') });
        var rankedS3 = inv.s3.cats.filter(function (c) { return c.rows.length; }).slice().sort(function (x, y) { return y.t - x.t; });
        if (rankedS3.length && inv.s3.total > 0) {
          b.push({ t: 'bars', title: 'Quantified Scope 3 by category (tCO2e, largest first)', unit: 'tCO2e', rows: rankedS3.map(function (c) { return [c.n + '. ' + c.name, c.t]; }) });
          b.push({ t: 'p', text: 'Share of the quantified total: ' + rankedS3.map(function (c) { return 'category ' + c.n + ' ' + fmt(c.t / inv.s3.total * 100, 1) + '%'; }).join(', ') + '. Shares describe only what was quantified, and they will move as more categories are filled in.' });
        }
        var qd = function (n) { var c = inv.s3.cats[n - 1]; return c.status === 'estimated' || c.status === 'reported'; }, chk = [];
        if (qd(1) && inv.s3.cats[0].avail === 'spend' && (qd(4) || qd(5) || qd(6))) chk.push('Category 1 is from spend and categories 4, 5 or 6 are also quantified: take freight, waste and travel purchases out of the category 1 spend ledger.');
        if (qd(1) && qd(2)) chk.push('Categories 1 and 2: an item bought as a capital good belongs in category 2 only, not in category 1.');
        if (qd(4) && qd(9)) chk.push('Categories 4 and 9: transport you paid for is category 4; transport paid by your customer or a third party after sale is category 9. A single shipment should be in one of them.');
        if (qd(3)) chk.push('Category 3: only the upstream parts and transmission losses. The fuel and electricity themselves are already in Scope 1 and 2.');
        if (qd(8) || qd(13) || qd(14)) chk.push('Categories 8, 13 and 14: energy of leased or franchised sites counts here only if it is outside your Scope 1 and 2 boundary (' + (a.c_boundary ? APPR_NAME[a.c_boundary] : 'boundary approach not chosen') + '). Confirm this site by site.');
        if (qd(11) && qd(12)) chk.push('Categories 11 and 12: use-phase and end-of-life are different life-cycle stages and add up, but check that disposal is not also counted in category 5 or 12 twice.');
        if (qd(15)) chk.push('Category 15: do not also count the investee\'s emissions in another category.');
        chk.push('FriVis flags the common overlaps above. It cannot see your ledgers, so a person must check for double counting and for items outside the boundary.');
        b.push({ t: 'h', text: 'Double-counting and boundary checks' }); b.push({ t: 'ul', items: chk });
        var rel = {}; mine.forEach(function (t) { TAX.TAGS[t].s3.forEach(function (n) { rel[n] = 1; }); });
        tags.forEach(function (t) { TAX.TAGS[t].s3.forEach(function (n) { rel[n] = rel[n] || 0.5; }); });
        var relList = Object.keys(rel).map(Number).sort(function (a1, b1) { return a1 - b1; });
        if (relList.length) b.push({ t: 'p', text: 'For your industry, categories often worth attention: ' + relList.map(function (n) { return n + ' (' + C.S3_NAMES[n] + ')'; }).join('; ') + '. This is a prompt, not a finding.' });
        inv.s3.cats.forEach(function (c) {
          if (c.rows.length) {
            b.push({ t: 'h', text: 'Category ' + c.n + ': ' + c.name });
            b.push({ t: 'table', head: ['What', 'tCO2e', 'How'], rows: c.rows.map(function (x) { return [x.what, fmt(x.t, 3), x.how]; }) });
            b.push({ t: 'p', text: 'Method: ' + c.method + ' Data quality: ' + c.quality + '.' });
            c.assumptions.forEach(function (t) { assume('Category ' + c.n + ': ' + t); });
            if (c.quality.indexOf('own estimates') >= 0) assume('Category ' + c.n + ' includes numbers you marked as your own estimate.');
          } else if (c.avail && c.avail !== 'na') act('scope3', 'Category ' + c.n + ' (' + c.name + '): submit ' + c.submit, c.method);
        });
        assume('Scope 3 travel and freight factors come from US EPA tables (US vehicles and average loads). They are a reasonable default, not a measure of your carriers.');
      }
      if (p === 'energy') {
        var au = inv.audit;
        b.push({ t: 'p', text: 'This is a desk-based energy audit report built from the data you supplied. It is not a site walk-through. Where the law requires an audit by an accredited energy auditor, this report supports that audit but does not replace it.' });
        var eb = [];
        if (f.rows.length) f.rows.forEach(function (x) { eb.push([x.fuel, x.gj]); });
        if (e.ok) eb.push(['Electricity bought', e.mwh * 3.6]);
        if (eb.length) {
          var tg = eb.reduce(function (s, x) { return s + x[1]; }, 0);
          b.push({ t: 'h', text: 'Energy by source' });
          b.push({ t: 'table', head: ['Source', 'Energy (GJ)', 'Share'], rows: eb.map(function (x) { return [x[0], fmt(x[1], 1), fmt(x[1] / tg * 100, 1) + '%']; }).concat([['Total', fmt(tg, 1), '100%']]) });
          b.push({ t: 'bars', title: 'Energy by source (GJ)', unit: 'GJ', rows: eb });
          b.push({ t: 'p', text: 'Fuel energy uses the US EPA heat content per unit. Electricity is counted at 3.6 GJ per MWh (1 kWh = 3.6 MJ, by definition), at the meter. Energy lost in generating the grid power is not counted.' });
          if (inv.sec != null) b.push({ t: 'p', text: 'Specific energy consumption: ' + fmt(inv.sec, 4) + ' GJ per ' + (a.d_prod_unit || 'unit of output') + '.' });
          /* Energy Conservation Act: is the yearly energy near the notified threshold of the sector? */
          var dcm = F.dcMatch ? F.dcMatch(a) : [];
          if (dcm.length) {
            var toe = tg / 41.868;
            b.push({ t: 'h', text: 'Designated consumer check (Energy Conservation Act)' });
            b.push({ t: 'table', head: ['Notified sector', 'Threshold (tonnes of oil equivalent a year)', 'Your energy (toe a year)', 'Position'], rows: dcm.map(function (x) { return [x.n, fmt(x.t, 0), fmt(toe, 0), toe >= x.t ? 'At or above the threshold: likely a designated consumer' : toe >= x.t * 0.8 ? 'Within 20% below the threshold: check closely' : 'Below the threshold']; }) });
            b.push({ t: 'p', text: 'Your yearly energy from the figures in this report is about ' + fmt(toe, 0) + ' tonnes of oil equivalent (1 toe = 41.868 GJ, electricity at 3.6 GJ per MWh). The threshold applies to the energy of a unit or plant, counting all forms of energy it uses. ' + (e.screening || e.estimated || f.fromPlant ? 'Part of this energy is an estimate, so treat the position as indicative. ' : '') + 'Confirm status with BEE or your State Designated Agency: the notified list and the way each sector counts energy are theirs to apply, and this check only compares two numbers.' });
          }
        } else b.push({ t: 'note', text: 'No fuel or electricity quantity was entered, so no energy balance can be drawn.' });
        if (au.n) {
          b.push({ t: 'h', text: 'Monthly electricity pattern' });
          b.push({ t: 'table', head: ['Month', 'kWh', 'Cost' + (a.r_en_currency ? ' (' + a.r_en_currency + ')' : ''), 'Cost per kWh'], rows: au.months.map(function (x) { return [x.m, x.kwh == null ? 'no data' : fmt(x.kwh, 0), x.cost == null ? 'no data' : fmt(x.cost, 0), x.kwh && x.cost != null ? fmt(x.cost / x.kwh, 2) : '-']; }) });
          b.push({ t: 'bars', title: 'Electricity by month (kWh)', unit: 'kWh', rows: au.months.filter(function (x) { return x.kwh != null; }).map(function (x) { return [x.m, x.kwh]; }) });
          var sm = [['Months with data', au.n + ' of 12'], ['Total in those months', fmt(au.kwh, 0) + ' kWh'], ['Highest month', au.peak.m + ' (' + fmt(au.peak.kwh, 0) + ' kWh)'], ['Lowest month', au.low.m + ' (' + fmt(au.low.kwh, 0) + ' kWh)']];
          if (au.low.kwh > 0) sm.push(['Highest to lowest', fmt(au.peak.kwh / au.low.kwh, 2) + ' times']);
          if (au.avgTariff != null) sm.push(['Average price paid', fmt(au.avgTariff, 2) + ' per kWh']);
          if (au.nCost > 0) sm.push(['Cost in months with cost data', fmt(au.cost, 0) + (a.r_en_currency ? ' ' + a.r_en_currency : '')]);
          b.push({ t: 'kv', rows: sm });
          if (au.n < 12) b.push({ t: 'note', text: 'Only ' + au.n + ' of 12 months were entered, so the annual total and seasonal pattern are incomplete. Totals above cover only those months.' });
          if (e.ok && au.n === 12 && Math.abs(au.kwh / 1000 - e.mwh) / Math.max(e.mwh, 1e-9) > 0.01) b.push({ t: 'note', text: 'The monthly figures (' + fmt(au.kwh / 1000, 1) + ' MWh) differ from the annual electricity entered in the Data step (' + fmt(e.mwh, 1) + ' MWh). Reconcile them before you rely on either.' });
          if (au.peak.kwh > 0 && au.low.kwh > 0 && au.peak.kwh / au.low.kwh >= 1.5) b.push({ t: 'p', text: 'The peak month is at least 1.5 times the lowest. A large seasonal swing usually points to cooling or heating load, or to a production pattern. Compare against production and weather before you size measures.' });
        } else b.push({ t: 'note', text: 'No monthly electricity data was entered, so the seasonal pattern and the average price cannot be shown. Collect 12 months of bills.' });
        /* ----- plant analysis: the utilities the user drew, with a verdict on each ----- */
        var PL = (ctx.PLANT && ctx.PLANT.an && ctx.PLANT.an.nodes && ctx.PLANT.an.nodes.length) ? ctx.PLANT : null;
        var plantMs = PL && PL.measures ? PL.measures : [];
        var plantEcms = PL ? (PL.an.ecms || []).filter(function (o) { return o.on && o.energyKwh; }) : [];
        var curTxt = a.r_en_currency ? ' ' + a.r_en_currency : '';
        if (PL) {
          var pan = PL.an, VWORD = { ok: 'Working well', check: 'Needs a look', poor: 'Under-performing', nodata: 'Not enough data' }, VRANK = { poor: 0, check: 1, nodata: 2, ok: 3 };
          var nEn = function (n) { return n.kwh ? fmt(n.kwh / 1000, 1) + ' MWh' : n.gj ? fmt(n.gj, 0) + ' GJ' : '-'; };
          var nNote = function (n) { var cs = n.checks || [], c = cs.filter(function (k) { return k.sev === n.verdict; })[0] || cs[0]; return c ? c.msg : (n.missing && n.missing.length ? 'Needs: ' + n.missing.join('; ') : 'No issue found'); };
          var utils = pan.nodes.filter(function (n) { return n.cat !== 'process' && n.verdict && n.verdict !== 'na'; }).sort(function (x, y) { return (VRANK[x.verdict] - VRANK[y.verdict]) || ((y.kwh || 0) - (x.kwh || 0)); });
          if (utils.length) {
            var cn = pan.counts;
            b.push({ t: 'h', text: 'How each utility is working' });
            b.push({ t: 'p', text: 'You drew ' + utils.length + ' utilities and loads on the plant map. ' + cn.ok + ' working well, ' + cn.check + ' need a look, ' + cn.poor + ' under-performing and ' + cn.nodata + ' without enough data for a verdict. Each verdict comes from the checks shown in the last column, run on the data you entered. Where a figure is not measured, the energy is estimated from rating, load and running hours.' });
            b.push({ t: 'table', head: ['Utility', 'Type', 'Energy a year', 'Basis', 'Verdict', 'Main finding'], rows: utils.map(function (n) { return [n.name, n.label, nEn(n), n.basis === 'measured' ? 'Measured' : (n.kwh || n.gj) ? 'Estimated' : '-', VWORD[n.verdict] || '', nNote(n)]; }) });
            if (pan.totals && pan.totals.measuredShare != null) b.push({ t: 'p', text: fmt(pan.totals.measuredShare, 0) + '% of the electricity on the map comes from measured figures. The rest is estimated.' });
          }
          if (pan.balance) {
            var bl = pan.balance;
            b.push({ t: 'h', text: 'Energy balance: plant map against bills' });
            b.push({ t: 'kv', rows: [['Electricity on the map (equipment and losses)', fmt(bl.modelled / 1000, 1) + ' MWh'], ['Electricity supplied (grid and own generation)', fmt(bl.supplied / 1000, 1) + ' MWh'], ['Billed from the grid', fmt(bl.billed / 1000, 1) + ' MWh'], ['Difference', (bl.gapPct >= 0 ? '+' : '') + fmt(bl.gapPct, 1) + '%']] });
            b.push({ t: 'p', text: bl.verdict === 'ok' ? 'The utilities you entered account for what you are billed, so the verdicts above can be trusted as far as their data goes.' : bl.gapPct > 0 ? 'The map shows more electricity than you are supplied. Some equipment hours or loads are probably too high, or equipment appears twice. Treat the verdicts as provisional until this is closed.' : 'You are supplied more than the map shows. Some equipment, or its running hours, is missing from the map. Treat the verdicts as provisional until this is closed.' });
            if (bl.verdict !== 'ok') act('energy', 'Reconcile the plant map with the bills (difference ' + (bl.gapPct >= 0 ? '+' : '') + fmt(bl.gapPct, 1) + '%)', 'Check running hours and load of the largest items, and look for missing or duplicated equipment.');
          }
          if (pan.processes && pan.processes.length) {
            var ptot = pan.processes.reduce(function (sm2, q) { return sm2 + (q.totalKwh || 0); }, 0);
            b.push({ t: 'h', text: 'Energy by process step' });
            b.push({ t: 'table', head: ['Step', 'Energy (electricity and fuel)', 'Share', 'Output', 'Energy per unit'], rows: pan.processes.map(function (q) { return [q.name, q.totalKwh ? fmt(q.totalKwh / 1000, 1) + ' MWh' : '-', ptot > 0 && q.totalKwh ? fmt(q.totalKwh / ptot * 100, 0) + '%' : '-', q.output ? fmt(q.output, 0) + ' ' + q.unit : '-', q.sec != null ? fmt(q.sec, 1) + ' kWh per ' + q.unit : '-']; }) });
            b.push({ t: 'p', text: 'Each step receives the energy of the equipment feeding it, and a share of shared utilities as you stated, otherwise split evenly.' + (pan.unallocated && pan.unallocated.kwh > 1 ? ' Not reaching any step: ' + fmt(pan.unallocated.kwh / 1000, 1) + ' MWh (for example losses, lighting or utilities not connected to a step).' : '') });
          }
          assume('Plant analysis: where no measured power or energy is entered, equipment energy is estimated from rating, load factor and running hours. These are estimates, not measurements.');
          var lack = utils.filter(function (n) { return n.verdict === 'nodata' && n.missing && n.missing.length; }).slice(0, 8);
          lack.forEach(function (n) { act('energy', 'Enter data for ' + n.name + ' (' + n.label + ')', 'Needs: ' + n.missing.join('; ') + '.'); });
          if (plantEcms.length) {
            var pot = pan.potential || {};
            b.push({ t: 'h', text: 'Energy conservation measures from your plant data' });
            b.push({ t: 'p', text: 'One line for each measure that your equipment data supports, with the saving worked out from your own figures by the rule shown. ' + plural1(plantEcms.length, 'measure') + ' included' + (pot.kwh ? ', together about ' + fmt(pot.kwh / 1000, 0) + ' MWh a year' + (pot.money ? ' worth ' + fmt(pot.money, 0) + curTxt + ' a year' : '') + (pot.tco2 ? ' and ' + fmt(pot.tco2, 1) + ' tCO2e avoided' : '') : '') + '. Savings on the same equipment can overlap, so confirm the total with a measured study before committing capital.' });
            b.push({ t: 'table', head: ['Utility', 'Measure', 'Saved a year', 'Value a year' + (curTxt ? ' (' + curTxt.trim() + ')' : ''), 'tCO2e a year', 'Cost' + (curTxt ? ' (' + curTxt.trim() + ')' : ''), 'Payback (years)', 'Basis'], rows: plantEcms.map(function (o) { return [o.nodeName, o.title, fmt(o.energyKwh / 1000, 1) + ' MWh' + (o.elecKwh == null ? ' (fuel)' : ''), o.money ? fmt(o.money, 0) : '-', o.tco2 != null ? fmt(o.tco2, 1) : '-', o.invest ? fmt(o.invest, 0) : 'none yet', o.payback != null ? fmt(o.payback, 2) : '-', o.conf === 'formula' ? 'Calculated from physics' : o.conf === 'measured' ? 'From your measurement' : 'Rule of thumb']; }) });
            plantEcms.forEach(function (o) { assume(o.title + ' (' + o.nodeName + '): ' + (o.basis || 'see the rule in the plant analysis') + (o.conf === 'rule' ? ' This is a rule of thumb, not a calculation from your data.' : '')); });
            if (!plantMs.length) b.push({ t: 'note', text: 'No cost has been entered for these measures, so no payback is shown. FriVis does not guess prices. Enter the cost of each measure in the Energy audit step and it will appear in the ranking.' });
          }
        }
        var allMs = au.measures.concat(plantMs);
        if (allMs.length) {
          var ms = allMs.slice().sort(function (p1, p2) { return (p1.payback == null ? 1e9 : p1.payback) - (p2.payback == null ? 1e9 : p2.payback); });
          b.push({ t: 'h', text: 'Saving measures, ranked by payback' });
          b.push({ t: 'table', head: ['Measure', 'Cost', 'Saving per year', 'Payback (years)', 'Net present value', 'Rate of return', 'tCO2 saved per year'], rows: ms.map(function (x) { return [x.name, fmt(x.invest, 0), fmt(x.saving, 0), x.payback == null ? '-' : fmt(x.payback, 2), fmt(x.npv, 0), x.irr == null ? 'not defined' : fmt(x.irr * 100, 1) + '%', x.tco2 == null ? 'n/a' : fmt(x.tco2, 2)]; }) });
          b.push({ t: 'p', text: 'Method: saving per year = kWh saved times the price per kWh. Payback = cost divided by yearly saving. Net present value = saving each year discounted at ' + fmt(au.rate * 100, 1) + '% for the life of the measure, less the cost. Rate of return is the discount rate at which that value is zero. Emissions saved use the grid factor above. All inputs are yours; FriVis checked the arithmetic only.' });
          assume('Saving measures assume the yearly saving and the price stay constant for the whole life, with no inflation, maintenance cost or taxes.');
        } else if (!plantEcms.length) b.push({ t: 'note', text: 'No saving measures were entered. Add the cost, yearly kWh saved, price per kWh and life of each, and FriVis will rank them. A trained auditor should size the measures from measurements.' });
        /* Energy conservation measures: always present in an energy audit report */
        var ECMX = ctx.ECM || (typeof ECM !== 'undefined' ? ECM : require('./ecm.js'));
        var sug = ECMX.suggest(a);
        var sized = {}; (au.ecm ? au.ecm.rows : []).forEach(function (x) { sized[x.ecmId] = x; });
        b.push({ t: 'h', text: 'Energy conservation measures (ECMs)' });
        b.push({ t: 'p', text: 'An energy audit must end in measures. This list is built from the equipment you named and your industry (' + (a.i_sub || 'not given') + '). It names each measure, what to do, and what to measure to size it. ' + (plantEcms.length ? 'The measures with a saving figure are in the plant analysis above. The list below adds the other measures that suit your industry; they need your own measurements before a saving can be quoted, and FriVis states no typical saving for them. Test each one for payback, net present value and rate of return.' : 'FriVis states no typical saving, because the saving depends on your plant and there is no sourced figure to quote. Size each measure from your own measurements, then test it for payback, net present value and rate of return.') });
        if (au.ecm && au.ecm.rows.length) {
          b.push({ t: 'h', text: 'Measures sized with a formula' });
          b.push({ t: 'table', head: ['Measure', 'Formula', 'Your inputs', 'kWh saved per year'], rows: au.ecm.rows.map(function (x) { return [x.name, x.formula || 'Your own figure', x.inputs.length ? x.inputs.join('; ') : (x.fuel ? 'Fuel line: ' + x.fuel : 'Energy saved entered by you'), fmt(x.kwh, 0)]; }) });
          b.push({ t: 'p', text: 'These measures are also in the ranking table above, with payback, net present value and rate of return. The formulas are physical relations (for example the affinity law for pumps and fans); inputs are yours and are not checked against the plant.' });
          assume('Formula-based measures assume the inputs you gave are averages for the year and that the load does not change after the measure.');
        }
        (au.ecm ? au.ecm.skipped : []).forEach(function (t) { b.push({ t: 'note', text: 'Not sized: ' + t }); });
        var rowsE = sug.map(function (m) { return [m.area, m.name, m.what, m.size, m.cost, sized[m.id] ? 'Yes' : 'No']; });
        b.push({ t: 'h', text: 'Measures that apply to you (' + sug.length + ')' });
        b.push({ t: 'table', head: ['Area', 'Measure', 'What to do', 'What to measure to size it', 'Cost class', 'Sized here'], rows: rowsE });
        b.push({ t: 'p', text: 'Cost class: "No cost" is a change in practice or settings. "Low cost" is small spend on parts or labour. "Capital" is a purchase that needs a business case.' });
        if (!(au.ecm && au.ecm.rows.length) && !allMs.length && !plantEcms.length) b.push({ t: 'note', text: 'No measure has been sized yet, so this report cannot show a saving. Pick the measures that apply in the Data step and enter plant data for the ones with formulas.' });
        act('energy', 'Size the measures marked "No" in the table above that suit your plant, starting with the no-cost and low-cost ones', 'These need your measurements; the report shows what to measure.');
        b.push({ t: 'h', text: 'Where to look first' });
        b.push({ t: 'ul', items: ['Compare bills and meter readings to find the biggest loads', 'Measure running hours and load of the equipment you named: ' + ((a.r_en_loads || []).join(', ') || 'none named'), 'Rank measures by payback and act on the quick ones first'] });
        b.push({ t: 'table', head: ['Item', 'Your answer'], rows: [['Main reason for the audit', a.r_en_goal || ''], ['Earlier audit', a.r_en_prev || ''], ['Designated consumer', a.o_dc || 'Not asked']] });
        if (a.o_dc === 'Yes') act('energy', 'Use an accredited energy auditor and confirm the energy manager appointment', 'Designated consumers have these duties.');
        if (a.o_dc === 'Not sure') act('energy', 'Check designated consumer status with the Bureau of Energy Efficiency or your state agency', 'It decides whether the audit is mandatory.');
        if (au.n < 12) act('energy', 'Collect 12 months of electricity bills and fuel records', 'A full year shows seasonal use.');
        if (!allMs.length) act('energy', plantEcms.length ? 'Enter the cost of each measure you want to pursue' : 'List candidate saving measures with cost and expected saving', 'Without a cost the report cannot rank savings by payback.');
      }
      if (p === 'brsr') {
        if (F.listedTop(a)) {
          b.push({ t: 'p', text: 'The company is a listed company that BRSR covers. ' + (a.r_br_prev === 'Yes' ? 'It has filed a BRSR before, so this work is an update.' : 'It has not filed a BRSR before, so this is a first-time preparation.') });
          if (a.r_br_prov === 'No') act('brsr', 'Appoint an assurance or assessment provider', 'BRSR Core figures need independent assessment or assurance in the phase-in year.');
          if (a.r_br_prov === 'Not sure') act('brsr', 'Confirm whether a provider has been appointed', 'Core figures need it.');
          if (a.r_br_prev === 'No') act('brsr', 'Get last year\'s annual report structure and compare it with the BRSR format', 'First filings need the most lead time.');
        } else b.push({ t: 'p', text: 'BRSR is not mandatory for this company. It is being prepared ' + (a.r_br_why ? 'because: ' + a.r_br_why.toLowerCase() : 'voluntarily') + '. Use the BRSR format as a guide. A buyer or lender may ask for specific parts.' });
        b.push({ t: 'h', text: 'BRSR Core: nine attributes and your data' });
        var have = a.r_br_core || [];
        b.push({ t: 'table', head: ['Attribute', 'Data in hand'], rows: F.BRSR_CORE.map(function (n) { return [n, have.indexOf(n) >= 0 ? 'Yes' : 'Not yet']; }) });
        var missing = F.BRSR_CORE.filter(function (n) { return have.indexOf(n) < 0; });
        if (missing.length) act('brsr', 'Collect data for: ' + missing.join('; '), 'These BRSR Core attributes have no data yet.');
        if (e.ok || f.rows.length) b.push({ t: 'p', text: 'Greenhouse gas footprint, from the inventory in this report: Scope 1 ' + (s1known ? fmt(inv.scope1, 2) + ' tCO2e' : 'not calculated') + (e.ok ? ' and Scope 2 ' + fmt(inv.scope2loc, 2) + ' tCO2e (location-based)' : '') + '. Energy footprint: ' + fmt(inv.energy.totalGJ, 1) + ' GJ.' });
        b.push({ t: 'note', text: 'This part checks readiness only. It does not fill in the BRSR format, and it does not calculate any BRSR indicator beyond the figures shown.' });
      }
      if (p === 'ccts') {
        var cs = F.ccts(a);
        if (cs.length) {
          b.push({ t: 'p', text: 'Your industry and activities match: ' + cs.map(function (c) { return c.n + (c.st === 'draft' ? ' (draft targets)' : c.st === 'pending' ? ' (targets pending)' : ''); }).join(', ') + '.' });
          b.push({ t: 'p', text: 'Under the scheme, obligated plants get a limit on emissions per tonne of product, and a baseline year of FY 2023-24. Plants that beat their target earn carbon credit certificates, and plants that miss it must buy them.' });
          if (a.o_ccts === 'Yes' || a.o_ccts === 'Not sure') {
            b.push({ t: 'table', head: ['Check', 'Your answer'], rows: [['FY 2023-24 baseline data', a.r_cc_base || 'Not asked'], ['Tracking emissions per tonne of product', a.r_cc_mon || 'Not asked']] });
            if (a.r_cc_base && a.r_cc_base !== 'Yes, complete') act('ccts', 'Compile FY 2023-24 production and emissions data', 'The baseline sets the target.');
            if (a.r_cc_mon && a.r_cc_mon !== 'Yes, regularly') act('ccts', 'Start tracking energy and emissions per tonne of product monthly', 'The target is set per tonne of product.');
          }
          if (a.o_ccts === 'Not sure') act('ccts', 'Check whether your plant is named in the notified schedule', 'Only named plants are obligated.');
          if (a.o_ccts === 'No') b.push({ t: 'p', text: 'Your plant is not named, so the targets do not bind it. ' + (a.r_cc_off ? 'Interest in earning credits: ' + a.r_cc_off + '.' : '') });
        } else b.push({ t: 'p', text: 'No compliance sector matches your industry and activities (or the company is outside India). The offset mechanism, which lets projects earn carbon credits, remains open on a voluntary basis in India. ' + (a.r_cc_off ? 'Your interest in earning credits: ' + a.r_cc_off + '.' : '') });
        if (a.o_dc === 'Yes') { b.push({ t: 'p', text: 'As a designated consumer you can be directed to get an energy audit by an accredited energy auditor, appoint an energy manager, and furnish energy-use information.' }); act('ccts', 'Confirm which designated-consumer duties apply to each plant', 'Duties differ by notification.'); }
        if (a.o_dc === 'Not sure') act('ccts', 'Ask the Bureau of Energy Efficiency or your state designated agency if you are a designated consumer', 'The answer decides your legal energy duties.');
      }
      if (p === 'cbam') {
        if (F.isEU(a)) {
          b.push({ t: 'p', text: 'The company is based in the EU. CBAM puts the obligation on EU importers of covered goods: cement, iron and steel, aluminium, fertilisers, electricity and hydrogen. The definitive regime began on 1 January 2026.' });
          b.push({ t: 'table', head: ['Item', 'Your answer'], rows: [['Imports goods into the EU', a.o_cbam_import || ''], ['Goods imported', lab('o_cbam_goods') || 'Not stated']] });
          b.push({ t: 'ul', items: ['Work out whether your yearly imports of covered goods pass the 50-tonne threshold', 'Ask each non-EU supplier for verified emissions data of the goods', 'Check whether you must be an authorised declarant before importing'] });
        } else {
          b.push({ t: 'p', text: 'The EU\'s carbon border mechanism has been in its definitive regime since 1 January 2026. EU importers carry the obligation, and they will ask suppliers for verified emissions data of the goods.' });
          b.push({ t: 'table', head: ['Item', 'Your answer'], rows: [['Goods sold into the EU', lab('o_cbam_goods') || 'Not stated'], ['How goods are made', a.r_cb_route || ''], ['Plant-level emissions measured', a.r_cb_data || ''], ['Independent verification', a.r_cb_ver || ''], ['Buys inputs that carry emissions', a.r_cb_prec || ''], ['EU buyers', a.r_cb_buyers || 'Not stated']] });
          b.push({ t: 'h', text: 'What the data pack usually needs' });
          b.push({ t: 'ul', items: ['Installation details: operator, address, country and the production route used for each product', 'The customs (CN) code of each product', 'Any carbon price paid in the country of origin, which the EU importer may be able to claim as a deduction', 'Direct emissions of each plant, from the processes and fuels used to make the goods', 'Emissions linked to the electricity the plant uses', 'Emissions embedded in inputs you buy that themselves carry emissions', 'Production volume of each product, so emissions can be stated per tonne', 'Evidence for each figure, and an independent verification where available'] });
          b.push({ t: 'p', text: 'This report\'s own Scope 1 and Scope 2 figures are shown in the inventory part. They are plant-wide totals. CBAM needs emissions per tonne of each product, so split them by product with production data.' });

          /* embedded emissions by product line */
          var cbm = inv.cbam;
          b.push({ t: 'h', text: 'Embedded emissions by product line' });
          if (cbm.rows.length) {
            b.push({ t: 'table', head: ['Product line', 'Tonnes made', 'Tonnes to EU', 'Direct t', 'Indirect t', 'Precursors t', 'Per tonne: direct', 'indirect', 'precursors', 'total', 'Embedded in EU sales, t', 'Basis', 'Verified'], rows: cbm.rows.map(function (x) { return [x.name, fmt(x.prod, 0), fmt(x.exp, 0), fmt(x.direct, 1), fmt(x.indirect, 1), fmt(x.prec, 1), fmt(x.sDirect, 3), fmt(x.sInd, 3), fmt(x.sPrec, 3), fmt(x.sTotal, 3), fmt(x.toEU, 1), x.basis, x.ver]; }) });
            b.push({ t: 'p', text: 'Method: emissions per tonne = (direct + indirect + precursor emissions) divided by tonnes produced. Indirect = electricity used times the factor shown. All emissions inputs are yours; FriVis checked only the arithmetic.' });
            cbm.rows.forEach(function (x) { x.notes.forEach(function (t) { b.push({ t: 'note', text: x.name + ': ' + t }); }); if (x.ver !== 'Yes') act('cbam', x.name + ': arrange independent verification', 'EU importers need verified data for actual values.'); if (x.basis === 'My own estimate') act('cbam', x.name + ': replace the estimate of direct emissions with monitored or calculated data', 'An estimate will not stand as actual emissions.'); });
            assume('CBAM lines divide emissions by tonnes of product. The EU method uses a functional unit (clinker content for cement, nitrogen content for fertilisers), so convert before submission.');
          } else b.push({ t: 'note', text: 'No product line was entered, so no per-tonne figure is shown. Add lines in the Data step: tonnes made, tonnes sold to the EU, direct emissions, electricity and precursors.' });
          (cbm.skipped || []).forEach(function (t) { b.push({ t: 'note', text: 'Not calculated: ' + t }); });
          b.push({ t: 'note', text: 'What this is not: FriVis does not file anything. The importer declares through the EU CBAM Registry. These per-tonne figures are the data an importer may ask you for; the Commission provides its own communication template for supplier data, and FriVis does not reproduce it. The calculation method is in Implementing Regulation (EU) 2025/2547.' });
          b.push({ t: 'note', text: 'The list above reflects how the mechanism is generally described. FriVis has not checked it against the Implementing Regulation text. Treat it as a planning list.' });
          if (a.r_cb_data !== 'Yes, with records') act('cbam', 'Start plant-by-plant measurement of direct emissions and electricity use, with records', 'EU buyers need data they can trust.');
          if (a.r_cb_ver !== 'Yes') act('cbam', 'Plan for independent verification of plant emissions', 'Importers need verified data.');
          if (a.r_cb_prec !== 'No') act('cbam', 'List purchased inputs that carry emissions and ask each supplier for their emissions data', 'Embedded emissions include those of key inputs.');
          if (F.has(a.o_cbam_goods, 'unsure')) act('cbam', 'Confirm the customs codes of everything sold into the EU', 'Scope depends on the product code, including some downstream products.');
        }
      }
      if (p === 'csrd') {
        if (F.isEU(a)) b.push({ t: 'p', text: 'The company is based in the EU. The rule check above says whether CSRD reporting reaches it directly. Smaller companies are more often reached through customer requests.' });
        b.push({ t: 'p', text: 'EU companies that report under the CSRD must collect data from their suppliers. Companies in the value chain with up to 1,000 employees can decline requests that go beyond a voluntary standard for smaller companies.' });
        b.push({ t: 'table', head: ['Item', 'Your answer'], rows: [['Employees', a.c_employees], ['A customer has already sent a questionnaire', a.r_cs_ask || ''], ['What they ask for', lab('r_cs_req') || 'Not stated']] });
        b.push({ t: 'p', text: 'The voluntary standard for smaller companies (VSME) is the usual reply. Summaries report it was published as an EU delegated act in the Official Journal on 21 September 2026; the Official Journal text itself was not opened here.' });
        if (a.r_cs_ask === 'Yes' && F.protectedSize(a)) act('csrd', 'Reply to the questionnaire using the voluntary standard for smaller companies; do not accept requests beyond it by default', 'Companies with up to 1,000 employees are protected from wider requests.');
        if (a.c_employees === '1,000 or more') act('csrd', 'Confirm your exact headcount', 'The protection covers 1,000 employees or fewer.');
        if (a.r_cs_ask === 'No') act('csrd', 'Prepare a basic data pack (energy, emissions, water, waste, workforce) before a request arrives', 'Requests usually come with short deadlines.');
      }

      if (p === 'fw') {
        b.push({ t: 'p', text: 'This part checks the frameworks you picked. For each: what it is, whether it reaches you (only where FriVis holds a sourced rule), what it asks for, which of those FriVis already holds from your answers, and what is left to collect. FriVis does not fill in any framework\'s own forms or portals, and it does not score you against a framework.' });
        if (!fwEval.length) b.push({ t: 'note', text: 'No framework was picked. Choose some in the Details step.' });
        b.push({ t: 'table', head: ['Framework', 'Type', 'Reaches you?', 'Inputs held'], rows: fwEval.map(function (x) { return [x.fw.name, x.fw.kind, F.ST[x.ap.st], x.rd.score + ' of ' + x.rd.of + ' (' + x.rd.pct + '%)']; }) });
        b.push({ t: 'note', text: '"Inputs held" counts what FriVis already has from the wizard as 1, partly held as one half, and not held as 0. It shows how much is left to collect. It is not a compliance score.' });
        fwEval.forEach(function (x) {
          b.push({ t: 'h', text: x.fw.name });
          b.push({ t: 'p', text: x.fw.what });
          b.push({ t: 'p', text: 'Reaches you: ' + F.ST[x.ap.st] + '. ' + x.ap.why });
          b.push({ t: 'table', head: ['What it asks for', 'FriVis holds', 'Where to get it'], rows: x.rd.rows.map(function (r) { return [r.item, r.st === 'have' ? 'Yes, from your answers' : r.st === 'partial' ? 'Partly' : 'No', r.how]; }) });
          b.push({ t: 'ul', items: x.fw.steps });
          if (!x.fw.checked) b.push({ t: 'note', text: FWX.UNCHK });
          x.rd.rows.filter(function (r) { return r.st === 'missing'; }).slice(0, 3).forEach(function (r) { act('fw', x.fw.name + ': ' + r.item, r.how); });
          if (x.fw.checked) assume(x.fw.name + ': dates and thresholds were read from the sources listed on ' + FWX.CHECKED + ' and may change.');
        });
      }
      if (MODX.PARTS[p] && !b.length) b.push({ t: 'p', text: MODX.PART_DESC[p] });
      modRes.filter(function (r) { return r.part === p; }).forEach(function (r) {
        b.push({ t: 'h', text: r.title }); r.blocks.forEach(function (x) { b.push(x); });
        if (!r.used) act(p, 'Add figures for: ' + r.title, 'Nothing usable was entered, so no result is shown.');
      });
      sections.push({ id: 'part-' + p, title: title, blocks: b });
    });

    /* ----- 5. Assumptions, completeness, evidence ----- */
    var asb = [];
    asb.push({ t: 'p', text: 'When data is missing FriVis does not stop and does not invent a number. It works in this order: (1) it works the figure out from other data you gave, for example money spent divided by a price you gave, or the plant map\'s ratings, load and running hours; (2) it accepts your own estimate, marked as an estimate; (3) where neither exists it leaves the line empty, says what to collect, and tells you the totals leave that line out. It never fills a gap with an unsourced industry average, because that would look like a measured number. The only outside fallbacks are two sourced grid factors, marked as screening values wherever they appear.' });
    if (areg.length) {
      asb.push({ t: 'p', text: 'Every number in this report rests on the assumptions below. The type says where each one comes from.' });
      var order = ['screening', 'derived', 'yours', 'source', 'method'];
      areg.sort(function (x, y) { return order.indexOf(x.type) - order.indexOf(y.type); });
      asb.push({ t: 'table', head: ['No.', 'Type', 'What is assumed', 'What it can change', 'How to replace it'], rows: areg.map(function (x, i) { return ['A' + (i + 1), A_TYPE[x.type], x.text, x.effect || 'Not quantified.', x.replace]; }) });
      var tc = {}; areg.forEach(function (x) { tc[x.type] = (tc[x.type] || 0) + 1; });
      asb.push({ t: 'p', text: areg.length + ' assumption(s): ' + order.filter(function (k) { return tc[k]; }).map(function (k) { return tc[k] + ' ' + A_TYPE[k].toLowerCase(); }).join(', ') + '.' });
    } else asb.push({ t: 'p', text: 'No assumptions were needed beyond the standard methods shown with each calculation.' });
    sections.push({ id: 'assumptions', title: 'Assumptions register', blocks: asb });

    var cb = [];
    if (emissionsPart && qall && qall.total > 0) {
      cb.push({ t: 'h', text: 'Where the numbers come from' });
      cb.push({ t: 'p', text: 'Every tonne counted above is placed in one of four groups, from the strongest basis to the weakest. Scopes 1, 2 and 3 are all included.' });
      cb.push({ t: 'table', head: ['Basis', 'tCO2e', 'Share'], rows: qall.parts.filter(function (x) { return x.t > 0; }).map(function (x) { return [x.label, fmt(x.t, 2), fmt(x.pct, 0) + '%']; }) });
      if (qall.parts.filter(function (x) { return x.t > 0; }).length > 1) cb.push({ t: 'bars', title: 'Tonnes by basis (tCO2e)', unit: 'tCO2e', rows: qall.parts.filter(function (x) { return x.t > 0; }).map(function (x) { return [x.label, x.t]; }) });
      var estT = qall.parts[1].t + qall.parts[2].t + qall.parts[3].t;
      if (estT > 0) {
        var lo = qall.total - estT * SENS / 100, hi = qall.total + estT * SENS / 100;
        cb.push({ t: 'h', text: 'What the estimates could change' });
        cb.push({ t: 'table', head: ['Basis', 'tCO2e', 'If ' + SENS + '% lower', 'If ' + SENS + '% higher'], rows: qall.parts.slice(1).filter(function (x) { return x.t > 0; }).map(function (x) { return [x.label, fmt(x.t, 2), fmt(-x.t * SENS / 100, 2) + ' tCO2e', '+' + fmt(x.t * SENS / 100, 2) + ' tCO2e']; }).concat([['All estimated parts together', fmt(estT, 2), fmt(-estT * SENS / 100, 2) + ' tCO2e', '+' + fmt(estT * SENS / 100, 2) + ' tCO2e']]) });
        cb.push({ t: 'p', text: 'If every estimated part were ' + SENS + '% too high or too low, the total counted above (' + fmt(qall.total, 1) + ' tCO2e) would lie between about ' + fmt(lo, 1) + ' and ' + fmt(hi, 1) + ' tCO2e. This is an illustration with a round number, not an uncertainty assessment. ISO 14064-1 and the GHG Protocol ask for a proper one, which a verifier can do from your records. Figures from records are not varied here, but they carry uncertainty too, and missing components are not in the total at all.' });
      }
    }
    if (relevant) {
      cb.push({ t: 'p', text: 'How close this report is to a full one: ' + (tally.done + tally.estimate) + ' of ' + relevant + ' relevant components are quantified (' + reach + '%). ' + tally.done + ' rest on data you supplied, ' + tally.estimate + ' include estimates, ' + tally.gap + ' have no data, and ' + tally.notcalc + ' need a method FriVis does not have yet.' + (tally.na ? ' ' + tally.na + ' were marked not relevant.' : '') });
      cb.push({ t: 'table', head: ['Scope', 'Component', 'Status', 'What to submit'], rows: comps.map(function (c) { return [c.scope, c.item, { done: 'Calculated', estimate: 'Calculated with estimates', gap: 'No data', notcalc: 'Not calculable yet', na: 'Not relevant' }[c.st], c.st === 'gap' || c.st === 'notcalc' || c.st === 'estimate' ? c.submit : '']; }) });
      comps.forEach(function (c) { if ((c.st === 'gap' || c.st === 'notcalc') && c.scope !== 'Scope 3') act(c.scope === 'Scope 1' || c.scope === 'Scope 2' ? 'ghg' : 'all', c.item + ': submit ' + c.submit, c.note); });
    } else cb.push({ t: 'p', text: 'This report type does not depend on emissions data.' });
    sections.push({ id: 'completeness', title: 'Data quality and completeness', blocks: cb });

    var evb = [], evl = F.evidenceList(a), evs = a.ev || {};
    if (evl.length) {
      evb.push({ t: 'table', head: ['Document', 'Why it matters', 'Status', 'Files attached'], rows: evl.map(function (d) { var s = evs[d.id] || {}; return [d.label, d.why, { have: 'You have it', getting: 'Getting it', none: 'Cannot get it' }[s.status] || 'Not marked', (s.files || []).map(function (x) { return x.name; }).join(', ') || '-']; }) });
      evb.push({ t: 'note', text: 'Attached files are stored with the report page and listed here by name. FriVis does not read their contents. A reviewer should check each figure against its document.' });
    } else evb.push({ t: 'p', text: 'No documents are listed for this report.' });
    sections.push({ id: 'evidence', title: 'Evidence register', blocks: evb });

    /* ----- 6. Actions ----- */
    if (a.p_reviewer === 'Not decided yet') act('all', 'Choose who will review the draft', 'A draft is not a report until a person reviews it.');
    var ab = [];
    var seenAct = {}; actions = actions.filter(function (x) { var k = x.part + '|' + x.what; if (seenAct[k]) return false; seenAct[k] = 1; return true; });
    if (actions.length) ab.push({ t: 'table', head: ['What to do', 'Why', 'Part'], rows: actions.map(function (x) { return [x.what, x.why, x.part === 'all' ? 'All' : (F.PART_NAMES[x.part] || x.part)]; }) });
    else ab.push({ t: 'p', text: 'No gaps were flagged from your answers.' });
    sections.push({ id: 'actions', title: 'What to do next', blocks: ab });

    /* ----- 7. Open items ----- */
    function heldCells() {
      var out = [];
      ctx.DATA.gases.forEach(function (g) { var c = ctx.convert(ctx.DATA, g.id, ar, '100', 1, 'kg'); if (!c.ok) out.push(g.name + ' (' + (c.status === 'none' ? 'not loaded' : 'on hold') + ')'); });
      return out;
    }
    open.push('This draft has not been reviewed, approved or independently assured.');
    if (emissionsPart && draftLevel === 'screening') open.push('This is a screening draft: components without data are left out, so the totals are lower bounds.');
    if (inv.elec && inv.elec.screening) open.push('Purchased electricity is estimated from the plant map, not billed. File 12 months of bills to replace it.');
    if (inv.elec && inv.elec.screeningEf) open.push('The grid factor is a screening value (' + inv.elec.efLabel + '), not the factor for your grid and year.');
    if (inv.fuels && inv.fuels.fromPlant) open.push('Fuel burned is taken from quantities typed into the plant map, not from fuel records.');
    if (parts.indexOf('ghg') >= 0 || parts.indexOf('scope3') >= 0 || parts.indexOf('energy') >= 0) {
      var hc = heldCells();
      if (hc.length) open.push('Some ' + ar.toUpperCase() + ' 100-year warming potentials are not usable yet: ' + hc.join(', ') + '.');
      open.push('Only 100-year warming potentials are used.');
      open.push('Fuel, travel, freight and waste factors come from US EPA tables, which were read through a secondary summary (one source). The India grid factor for FY 2025-26 is confirmed by two readings. Other years are held or single-sourced.');
      open.push('Not quantified by FriVis yet: process emissions, fugitive methane, land and livestock, wastewater, steam and heat, vehicle methane and nitrous oxide, and spend-based Scope 3.');
      open.push('The GHG Protocol is revising its standards. Check which version applies before you file.');
    }
    if (F.wants(a, 'brsr')) open.push('The March 2025 SEBI change to BRSR wording was read through secondary sources. Check the circular text itself before relying on the value-chain and assessment wording.');
    if (F.wants(a, 'ccts')) {
      open.push('Iron and steel targets under the carbon market were in draft at last check. Fertiliser targets were pending. Confirm the final status.');
      open.push('The thresholds and sector list for designated consumers under the Energy Conservation Act were not verified.');
    }
    if (F.wants(a, 'cbam')) open.push('CBAM: exporter-side obligations and the downstream goods in scope were not confirmed from the Commission pages.');
    if (F.wants(a, 'csrd')) open.push('Publication of the VSME delegated act (21 September 2026) comes from law-firm and audit-firm summaries; the Official Journal text was not opened.');
    if (!F.isIndia(a) && !F.isEU(a)) open.push('Rules of ' + a.c_country + ' were not checked.');
    sections.push({ id: 'open', title: 'Open items and limits', blocks: [{ t: 'ul', items: open }] });

    /* ----- 8. Sources ----- */
    var seen = {}, srcs = [];
    function addSrc(s) { if (s && s.url && !seen[s.url]) { seen[s.url] = 1; srcs.push(s); } }
    findings.forEach(function (x) { x.src.forEach(function (id) { addSrc(srcOf(id)); }); });
    if (inv.fuels.rows.length || inv.s3.quantified || inv.elec.ok) {
      var used = {}; if (f.rows.length || inv.s3.quantified) { used.EPA25 = 1; }
      if (e.ok && e.efSrc) e.efSrc.forEach(function (k) { used[k] = 1; });
      Object.keys(used).forEach(function (k) { var s = FAC.SRC[k]; if (s) addSrc({ label: s.name, url: s.url, tier: s.tier, low: /secondary|commentary/i.test(s.tier || '') }); });
    }
    if (parts.indexOf('ghg') >= 0 && ctx.DATA.sources) Object.keys(ctx.DATA.sources).forEach(function (k) { var s = ctx.DATA.sources[k]; if (s && s.name) addSrc({ label: s.name, url: s.url, tier: s.tier || 'Source' }); });
    if (inv.s3.cats.some(function (c) { return c.avail === 'spend' && c.rows.length; })) addSrc({ label: 'US EPA Supply Chain GHG Emission Factors v1.3 (NAICS-6, 2022 US dollars)', url: 'https://catalog.data.gov/dataset/supply-chain-greenhouse-gas-emission-factors-v1-3-by-naics-6', tier: 'Government dataset, read through a web fetch tool' });
    var usedM = {}; modRes.forEach(function (r) { if (r.used) usedM[r.id] = 1; });
    if (usedM.csr) addSrc({ label: 'Companies Act 2013, Section 135 (Income Tax Department text)', url: 'https://www.incometaxindia.gov.in/w/section-135-80', tier: 'Government site' });
    if (usedM.ccc) { addSrc({ label: 'BEE: Carbon Credit Trading Scheme', url: 'https://beeindia.gov.in/en/node/39872', tier: 'Government site' }); addSrc({ label: 'ICAP: India carbon credit trading scheme', url: 'https://icapcarbonaction.com/en/ets_system/125', tier: 'Secondary summary' }); }
    if (usedM.escert) { addSrc({ label: 'BEE: Perform, Achieve and Trade', url: 'https://beeindia.gov.in/objective.php', tier: 'Government site' }); addSrc({ label: 'IEA: PAT scheme policy page', url: 'https://www.iea.org/policies/1780-perform-achieve-trade-pat-scheme', tier: 'Secondary summary' }); }
    if (usedM.pcaf) addSrc({ label: 'PCAF Global GHG Accounting and Reporting Standard', url: 'https://carbonaccountingfinancials.com/files/downloads/PCAF-Global-GHG-Standard.pdf', tier: 'Standard (formula read through secondary summaries)', low: true });
    if (usedM.target) addSrc({ label: 'SBTi Corporate Net-Zero Standard V2.0, target setting', url: 'https://standards.sciencebasedtargets.org/chapter/3-target-setting', tier: 'Standard (no annual rate stated on this page)' });
    sections.push({ id: 'sources', title: 'Sources', blocks: [{ t: 'srcs', items: srcs.map(function (s) { return { label: s.label, url: s.url, tier: s.tier, low: !!s.low }; }), checked: F.CHECKED }] });

    /* ----- 9. Approval trail ----- */
    sections.push({ id: 'approval', title: 'Approval trail', blocks: [
      { t: 'states', items: STATES, current: 0 },
      { t: 'p', text: 'Reviewer: ' + (a.p_reviewer || 'not chosen') + '. FriVis moves a report forward only when a person marks it. Nothing here has been filed.' }
    ] });

    return { title: REPORT_NAME[a.g_report] + ': ' + a.c_name, company: a.c_name, period: a.g_period, parts: parts, findings: findings, actions: actions, open: open, inv: inv, comps: comps, tally: tally, reach: reach, assumptions: assumptions, sections: sections, generated: today };
  }

  /* ---------- renderers ---------- */
  function toText(r) {
    var o = [r.title, 'Period: ' + r.period, 'Generated ' + r.generated + ' (draft: not reviewed, approved or assured)', ''];
    r.sections.forEach(function (s) {
      o.push(s.title.toUpperCase());
      s.blocks.forEach(function (b) {
        if (b.t === 'p' || b.t === 'note') o.push(b.text);
        else if (b.t === 'h') o.push('', b.text);
        else if (b.t === 'ul') b.items.forEach(function (i) { o.push('- ' + i); });
        else if (b.t === 'kv') b.rows.forEach(function (x) { o.push(x[0] + ': ' + x[1]); });
        else if (b.t === 'table') { o.push(b.head.join(' | ')); b.rows.forEach(function (x) { o.push(x.join(' | ')); }); }
        else if (b.t === 'bars') { o.push(b.title); b.rows.forEach(function (x) { o.push('  ' + x[0] + ': ' + fmt(x[1], 1)); }); }
        else if (b.t === 'find') o.push('[' + b.label + '] ' + b.title + ': ' + b.text + (b.nosrc ? ' (No source checked yet.)' : ''));
        else if (b.t === 'srcs') b.items.forEach(function (i) { o.push('- ' + i.label + ' (' + i.tier + ') ' + i.url); });
        else if (b.t === 'states') o.push(b.items.map(function (x, i) { return i === b.current ? '[' + x + ']' : x; }).join(' > '));
      });
      o.push('');
    });
    return o.join('\n');
  }
  function toHtml(r) {
    var o = [];
    r.sections.forEach(function (s) {
      o.push('<section class="rsec"><h3>' + esc(s.title) + '</h3>');
      s.blocks.forEach(function (b) {
        if (b.t === 'p') o.push('<p>' + esc(b.text) + '</p>');
        else if (b.t === 'note') o.push('<p class="rnote">' + esc(b.text) + '</p>');
        else if (b.t === 'h') o.push('<h4>' + esc(b.text) + '</h4>');
        else if (b.t === 'ul') o.push('<ul>' + b.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>');
        else if (b.t === 'kv') o.push('<dl class="rkv">' + b.rows.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>');
        else if (b.t === 'table') o.push('<div class="twrap"><table><thead><tr>' + b.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + b.rows.map(function (x) { return '<tr>' + x.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>');
        else if (b.t === 'bars') { var mx = Math.max.apply(null, b.rows.map(function (x) { return x[1]; })) || 1; o.push('<div class="bars"><div class="bt">' + esc(b.title) + '</div>' + b.rows.map(function (x) { return '<div class="br"><span class="bl">' + esc(x[0]) + '</span><span class="bb"><i style="width:' + Math.max(1, x[1] / mx * 100).toFixed(1) + '%"></i></span><span class="bv">' + esc(fmt(x[1], 1)) + '</span></div>'; }).join('') + '</div>'); }
        else if (b.t === 'find') o.push('<div class="find"><div class="fh"><span class="chip st-' + esc(b.st) + '">' + esc(b.label) + '</span> <strong>' + esc(b.title) + '</strong></div><p>' + esc(b.text) + '</p>' + (b.nosrc ? '<p class="rnote">No source checked yet.</p>' : '<ul class="srcs">' + b.src.map(function (x) { return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.label) + '</a> <span class="tier' + (x.low ? ' low' : '') + '">' + esc(x.tier) + '</span></li>'; }).join('') + '</ul>') + '</div>');
        else if (b.t === 'srcs') o.push('<ul class="srcs">' + b.items.map(function (x) { return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.label) + '</a> <span class="tier' + (x.low ? ' low' : '') + '">' + esc(x.tier) + '</span></li>'; }).join('') + '</ul><p class="rnote">Checked ' + esc(b.checked) + '.</p>');
        else if (b.t === 'states') o.push('<ol class="states">' + b.items.map(function (x, i) { return '<li' + (i === b.current ? ' class="cur"' : '') + '>' + esc(x) + '</li>'; }).join('') + '</ol>');
      });
      o.push('</section>');
    });
    return o.join('');
  }
  /* Calculation lines as CSV, for people who want the numbers in a spreadsheet. */
  function toCsv(r) {
    var rows = [['Section', 'Item', 'Quantity', 'Unit', 'tCO2e', 'Basis or source']];
    var inv = r.inv;
    inv.fuels.rows.forEach(function (x) { rows.push(['Scope 1', x.fuel + ' (' + x.use + ')', x.qty, x.unit, x.ok ? x.co2e : '', x.basis || 'EPA factor']); });
    inv.refrig.rows.forEach(function (x) { rows.push(['Scope 1', x.label, x.kg, 'kg', x.t, 'GWP ' + x.gwp + ' (' + inv.ar + ')']); });
    if (inv.elec.ok) { rows.push(['Scope 2 location', 'Electricity', inv.elec.mwh, 'MWh', inv.elec.loc, inv.elec.efLabel + ' factor ' + inv.elec.ef]); if (inv.elec.covered > 0) rows.push(['Scope 2 market', 'Electricity', inv.elec.mwh - inv.elec.covered, 'MWh', inv.elec.market, 'Residual after renewable instruments']); }
    inv.s3.cats.forEach(function (c) { rows.push(['Scope 3', 'Category ' + c.n + ' ' + c.name, '', '', c.status === 'estimated' || c.status === 'reported' ? c.t : '', c.status + (c.quality ? '; ' + c.quality : '')]); });
    (inv.cbam ? inv.cbam.rows : []).forEach(function (x) { rows.push(['CBAM data (not the official template)', x.name, x.exp, 't sold to EU', x.toEU, 'Per tonne ' + x.sTotal.toFixed(4) + ' tCO2e (direct ' + x.sDirect.toFixed(4) + ', indirect ' + x.sInd.toFixed(4) + ', precursors ' + x.sPrec.toFixed(4) + '); basis ' + x.basis + '; verified ' + x.ver]); });
    return rows.map(function (x) { return x.map(function (c) { var s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n');
  }

  return { buildReport: buildReport, toText: toText, toHtml: toHtml, toCsv: toCsv, STATES: STATES, REPORT_NAME: REPORT_NAME };
})();
if (typeof module !== 'undefined') module.exports = REPORT;
