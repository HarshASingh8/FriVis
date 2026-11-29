/* FriVis modules: calculators and trackers that sit beside the emissions inventory.
   Each module has questions (all optional), a calculation that uses only the person's inputs plus formulas written out in the report,
   and report blocks. Nothing here invents a factor or a limit. Where a number is a convention, the report says so. */
var MODS = (function () {
  var REFS_ADD = {};
  function num(x) { return typeof x === 'number' && isFinite(x) && x >= 0; }
  function fmt(n, d) { return Number(n).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 2 : d }); }
  function N(k, label, req) { return { k: k, label: label, type: 'number', req: req === true }; }
  function Nr(k, label) { return { k: k, label: label, type: 'number', req: true }; }
  function T(k, label, req) { return { k: k, label: label, type: 'text', req: req === true }; }
  function Tr(k, label) { return { k: k, label: label, type: 'text', req: true }; }
  function S(k, label, opts, req) { return { k: k, label: label, type: 'select', options: opts, req: req !== false }; }
  function ref(id, w, f, n) { REFS_ADD[id] = { w: w, f: f || '', n: n || '', o: null }; }
  var LIST = [];
  function mod(o) { LIST.push(o); }
  var NOTE_TRK = 'This is a tracking and calculation aid. Every input is yours and FriVis checks only the arithmetic.';
  function yearOf(a) { var m = /(\d{4})/.exec(a.g_period || ''); return m ? parseInt(m[1], 10) : null; }
  function one(a, id) { var v = a[id]; return Array.isArray(v) && v.length ? v[0] : null; }
  function rows(a, id) { return Array.isArray(a[id]) ? a[id] : []; }
  function notEntered(what) { return { blocks: [{ t: 'note', text: 'Nothing was entered for ' + what + ', so nothing is shown. Add it in the More data step.' }], kpis: [], used: false }; }

  /* ======================= TARGETS, MACC, CARBON PRICE, ROADMAP ======================= */
  mod({
    id: 'target', part: 'targets', title: 'Emissions reduction target and trajectory',
    qs: [{ id: 't_target', type: 'rows', single: true, label: 'Your emissions reduction target', help: 'Enter the target you are considering or have set. FriVis draws a straight-line path from the base year to the target year and compares it with your latest emissions.', fields: [
      Nr('base_year', 'Base year'), Nr('base_em', 'Base-year emissions, Scope 1 and 2, tCO2e'), Nr('tgt_year', 'Target year'), Nr('tgt_pct', 'Reduction wanted by the target year, percent of the base year'),
      N('cur_year', 'Latest year with data (blank: this report\'s year)'), N('cur_em', 'Latest-year emissions, Scope 1 and 2, tCO2e (blank: this report\'s inventory)'),
      N('s3_base', 'Base-year Scope 3 emissions, tCO2e (optional)'), N('s3_pct', 'Scope 3 reduction wanted, percent (optional)')] }],
    run: function (a, ctx, inv) {
      var t = one(a, 't_target'); if (!t || !num(t.base_year) || !num(t.base_em) || !num(t.tgt_year) || !num(t.tgt_pct)) return notEntered('the target');
      var yrs = t.tgt_year - t.base_year; if (yrs <= 0) return { blocks: [{ t: 'note', text: 'The target year must be after the base year.' }], kpis: [], used: false };
      if (t.tgt_pct > 100) return { blocks: [{ t: 'note', text: 'A reduction above 100 percent was entered. Check the figure.' }], kpis: [], used: false };
      var perYr = t.tgt_pct / yrs, b = [];
      function path(y) { return t.base_em * (1 - t.tgt_pct / 100 * (y - t.base_year) / yrs); }
      var cy = num(t.cur_year) ? t.cur_year : yearOf(a), ce = num(t.cur_em) ? t.cur_em : (inv.total12 != null ? inv.total12 : null);
      b.push({ t: 'kv', rows: [['Base year and emissions', t.base_year + ': ' + fmt(t.base_em, 1) + ' tCO2e'], ['Target', t.tgt_pct + '% lower by ' + t.tgt_year + ' (' + fmt(path(t.tgt_year), 1) + ' tCO2e)'], ['Straight-line cut needed', fmt(perYr, 2) + ' percent of the base year every year, ' + fmt(t.base_em * perYr / 100, 1) + ' tCO2e a year']] });
      var ys = []; for (var y = t.base_year; y <= t.tgt_year; y += (yrs > 12 ? 5 : yrs > 6 ? 2 : 1)) ys.push(y); if (ys[ys.length - 1] !== t.tgt_year) ys.push(t.tgt_year);
      b.push({ t: 'table', head: ['Year', 'Emissions on the straight-line path, tCO2e'], rows: ys.map(function (y) { return [String(y), fmt(path(y), 1)]; }) });
      var gap = null;
      if (cy != null && ce != null && cy >= t.base_year && cy <= t.tgt_year) { var exp = path(cy); gap = ce - exp; b.push({ t: 'p', text: 'Latest figure: ' + fmt(ce, 1) + ' tCO2e in ' + cy + '. The path allows ' + fmt(exp, 1) + ' tCO2e in that year. You are ' + (gap > 0 ? fmt(gap, 1) + ' tCO2e above the path (behind).' : fmt(-gap, 1) + ' tCO2e below the path (ahead).') }); }
      else b.push({ t: 'note', text: 'No latest-year comparison: the latest year is missing or falls outside the target period.' });
      if (num(t.s3_base) && num(t.s3_pct)) b.push({ t: 'p', text: 'Scope 3: ' + t.s3_pct + '% below ' + fmt(t.s3_base, 1) + ' tCO2e is ' + fmt(t.s3_base * (1 - t.s3_pct / 100), 1) + ' tCO2e by ' + t.tgt_year + ' (' + fmt(t.s3_pct / yrs, 2) + ' percent a year, same period).' });
      b.push({ t: 'note', text: 'Reference rates from earlier versions of the SBTi near-term criteria: about 4.2 percent a year for a 1.5 degree route and 2.5 percent a year for well-below 2 degrees, both for Scope 1 and 2 absolute targets. FriVis recalled these figures and did not re-check them. SBTi\'s Corporate Net-Zero Standard V2.0 (2026) restructured the rules and its target-setting page does not state a rate, so confirm the rate and years with SBTi before you submit. Compare your ' + fmt(perYr, 2) + ' percent a year with the figure in force.' });
      return { blocks: b, kpis: [{ l: 'Cut needed per year', v: fmt(perYr, 1), u: '% of base year' }].concat(gap != null ? [{ l: 'Against the path', v: (gap > 0 ? '+' : '') + fmt(gap, 0), u: 'tCO2e (minus means ahead of the path, plus means behind)' }] : []), target: { base: t.base_year, em: t.base_em, year: t.tgt_year, pct: t.tgt_pct, path: path }, used: true };
    }
  });
  ref('t_target', 'A straight-line path from the base year to the year you want to hit the target. It shows how much you must cut each year and whether the latest year is ahead of or behind the path.', 'The base-year emissions come from your last inventory. The target is a decision for your board or management.', 'If you have no target yet, enter the reduction you are considering and see what it implies per year.');

  mod({
    id: 'macc', part: 'targets', title: 'Marginal abatement cost curve (MACC)',
    qs: [{ id: 't_proj', type: 'rows', label: 'Other emission-cutting projects (besides the energy measures)', help: 'Projects you are considering, such as a rooftop solar plant, fuel switching or a process change. The energy measures you entered in the energy audit are included automatically.', addLabel: 'Add a project', fields: [
      Tr('name', 'Project'), Nr('tco2', 'Emissions cut per year, tCO2e'), Nr('capex', 'Cost to install'), Nr('saving', 'Money saved per year'), N('opex', 'Extra running cost per year'), Nr('life', 'Life in years (1 to 60)')] }],
    run: function (a, ctx, inv) {
      var rate = inv.audit && inv.audit.rate != null ? inv.audit.rate : null, items = [], skipped = [];
      function crf(r, n) { return r > 0 ? r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : 1 / n; }
      if (rate == null) rate = typeof a.e_rate === 'number' ? a.e_rate / 100 : null;
      var projects = rows(a, 't_proj');
      ((inv.audit && inv.audit.measures) || []).forEach(function (m) { if (m.tco2 != null && m.tco2 > 0) items.push({ name: m.name, abate: m.tco2, capex: m.invest, net: m.saving, life: m.life, src: 'Energy audit' }); else skipped.push(m.name + ' (no emission figure: no grid factor)'); });
      projects.forEach(function (p) { if (p.name && num(p.tco2) && p.tco2 > 0 && num(p.capex) && num(p.life) && p.life >= 1 && p.life <= 60) items.push({ name: p.name, abate: p.tco2, capex: p.capex, net: (num(p.saving) ? p.saving : 0) - (num(p.opex) ? p.opex : 0), life: p.life, src: 'You' }); });
      if (!items.length) return notEntered('abatement projects or energy measures with emissions figures');
      if (rate == null) return { blocks: [{ t: 'note', text: 'The cost curve needs the discount rate from the energy audit step (the yearly return you require on money spent). Enter it there.' }], kpis: [], used: false };
      items.forEach(function (x) { x.annual = x.capex * crf(rate, x.life) - x.net; x.cost = x.annual / x.abate; });
      items.sort(function (p, q) { return p.cost - q.cost; });
      var cum = 0; items.forEach(function (x) { cum += x.abate; x.cum = cum; });
      var b = [{ t: 'table', head: ['Order', 'Project', 'Source', 'Cut, tCO2e a year', 'Cumulative cut', 'Net cost per tCO2e', 'Meaning'], rows: items.map(function (x, i) { return [String(i + 1), x.name, x.src, fmt(x.abate, 1), fmt(x.cum, 1), fmt(x.cost, 0), x.cost < 0 ? 'Pays for itself' : 'Costs money']; }) }];
      b.push({ t: 'p', text: 'Method: net yearly cost = cost to install x capital recovery factor at your ' + fmt(rate * 100, 1) + '% rate over the project life, minus the money saved (less extra running cost). Divided by the tonnes cut per year. Projects are listed cheapest first. A negative figure means the project saves more than it costs each year.' });
      b.push({ t: 'bars', title: 'Emissions cut by project (tCO2e a year, cheapest first)', unit: 'tCO2e', rows: items.map(function (x) { return [x.name, x.abate]; }) });
      if (skipped.length) b.push({ t: 'note', text: 'Left out of the curve: ' + skipped.join('; ') + '.' });
      b.push({ t: 'note', text: 'Projects are assumed independent. In practice cutting one source changes the saving of another (for example, lower electricity use shrinks the solar saving).' });
      var neg = items.filter(function (x) { return x.cost < 0; }).reduce(function (s, x) { return s + x.abate; }, 0);
      return { blocks: b, kpis: [{ l: 'Total cut identified', v: fmt(cum, 0), u: 'tCO2e a year' }, { l: 'Cut that pays for itself', v: fmt(neg, 0), u: 'tCO2e a year' }], abate: cum, bars: { title: 'Cut by project', unit: 'tCO2e', rows: items.map(function (x) { return [x.name, x.abate]; }) }, used: true };
    }
  });
  ref('t_proj', 'Projects that cut emissions beyond the energy measures. Each needs the yearly cut, the cost to install, the yearly saving and the life. FriVis then puts them in order of cost per tonne.', 'Engineering quotes, vendor proposals, internal budget notes.', 'Leave empty to build the curve from the energy measures alone.');

  mod({
    id: 'cprice', part: 'targets', title: 'Internal carbon price',
    qs: [{ id: 't_cprice', type: 'rows', single: true, label: 'An internal price on carbon', help: 'A price you choose to apply inside the company, to see what your emissions would cost and to test whether investments still pay at that price. It is a planning tool, not a tax you pay.', fields: [
      Nr('price', 'Price per tonne of CO2e, in your currency'), T('curr', 'Currency name or symbol'), N('esc', 'Price rise per year, percent'), N('low', 'Low price to test (optional)'), N('high', 'High price to test (optional)')] }],
    run: function (a, ctx, inv) {
      var c = one(a, 't_cprice'); if (!c || !num(c.price)) return notEntered('the carbon price');
      var cur = c.curr || '', esc = num(c.esc) ? c.esc / 100 : 0, b = [];
      var s12 = inv.total12, s3 = inv.s3 && inv.s3.quantified ? inv.s3.total : null;
      var prices = [['Your price', c.price]]; if (num(c.low)) prices.unshift(['Low', c.low]); if (num(c.high)) prices.push(['High', c.high]);
      if (s12 != null) b.push({ t: 'table', head: ['Price case', 'Price per tCO2e', 'Cost on Scope 1 and 2 (' + fmt(s12, 1) + ' t)'].concat(s3 != null ? ['Cost on quantified Scope 3 (' + fmt(s3, 1) + ' t)'] : []), rows: prices.map(function (p) { return [p[0], cur + ' ' + fmt(p[1], 2), cur + ' ' + fmt(p[1] * s12, 0)].concat(s3 != null ? [cur + ' ' + fmt(p[1] * s3, 0)] : []); }) });
      else b.push({ t: 'note', text: 'Scope 1 and 2 were not fully calculated, so the cost of your emissions is not shown.' });
      var rate = inv.audit && inv.audit.rate, ms = ((inv.audit && inv.audit.measures) || []).filter(function (m) { return m.tco2 != null; });
      if (rate != null && ms.length) {
        b.push({ t: 'h', text: 'Do the energy measures still pay with a carbon price?' });
        b.push({ t: 'table', head: ['Measure', 'Payback now, years', 'Payback with carbon price', 'NPV now', 'NPV with carbon price'], rows: ms.map(function (m) {
          var car = m.tco2 * c.price, sv = m.saving + car, npv = -m.invest; for (var t = 1; t <= m.life; t++) npv += (m.saving + m.tco2 * c.price * Math.pow(1 + esc, t - 1)) / Math.pow(1 + rate, t);
          return [m.name, m.payback != null ? fmt(m.payback, 1) : 'n/a', sv > 0 ? fmt(m.invest / sv, 1) : 'n/a', fmt(m.npv, 0), fmt(npv, 0)]; }) });
        b.push({ t: 'p', text: 'Method: yearly value of the tonnes avoided (tonnes x your price' + (esc ? ', rising ' + fmt(esc * 100, 1) + '% a year' : '') + ') is added to the yearly saving. Payback and NPV are recalculated at your ' + fmt(rate * 100, 1) + '% rate.' });
      }
      return { blocks: b, kpis: s12 != null ? [{ l: 'Scope 1 and 2 at your price', v: cur + ' ' + fmt(s12 * c.price, 0), u: '' }] : [], used: true };
    }
  });
  ref('t_cprice', 'A carbon price you apply inside the company. Used to see what your emissions would cost and whether investments pay at that price.', 'A decision for management. Some firms use a recent carbon market price or a figure from a climate scenario.', 'Try a round number, then test a low and a high price.');

  mod({
    id: 'roadmap', part: 'targets', title: 'Decarbonisation roadmap',
    qs: [{ id: 't_road', type: 'rows', label: 'Roadmap actions', help: 'One line per action: what, who owns it, when it starts and finishes, what it costs and how much it will cut once done.', addLabel: 'Add an action', fields: [
      Tr('action', 'Action'), T('owner', 'Owner'), Nr('start', 'Start year'), Nr('end', 'Year it is complete'), N('capex', 'Budget'), N('abate', 'Emissions cut once done, tCO2e a year'), T('kpi', 'How progress is measured'),
      S('status', 'Status', ['Planned', 'In progress', 'Done', 'On hold'])] }],
    run: function (a, ctx, inv, ex) {
      var rs = rows(a, 't_road').filter(function (r) { return r.action && num(r.start) && num(r.end); });
      if (!rs.length) return notEntered('roadmap actions');
      rs.sort(function (p, q) { return p.start - q.start || p.end - q.end; });
      var b = [{ t: 'table', head: ['Action', 'Owner', 'Start', 'Done by', 'Budget', 'Cut, tCO2e a year', 'Measured by', 'Status'], rows: rs.map(function (r) { return [r.action, r.owner || 'No owner named', String(r.start), String(r.end), num(r.capex) ? fmt(r.capex, 0) : '', num(r.abate) ? fmt(r.abate, 1) : '', r.kpi || '', r.status || '']; }) }];
      var live = rs.filter(function (r) { return r.status !== 'On hold'; }), tot = live.reduce(function (s, r) { return s + (num(r.abate) ? r.abate : 0); }, 0), cap = live.reduce(function (s, r) { return s + (num(r.capex) ? r.capex : 0); }, 0);
      b.push({ t: 'kv', rows: [['Actions', rs.length + ' (' + (rs.length - live.length) + ' on hold)'], ['Total budget, active actions', fmt(cap, 0)], ['Total cut, active actions', fmt(tot, 1) + ' tCO2e a year once all are done']] });
      var noOwner = rs.filter(function (r) { return !r.owner; }).length; if (noOwner) b.push({ t: 'note', text: noOwner + ' action(s) have no owner. A roadmap without owners rarely moves.' });
      var tg = ex && ex.target && ex.target.target ? ex.target.target : null, kp = [{ l: 'Roadmap cut', v: fmt(tot, 0), u: 'tCO2e a year' }, { l: 'Roadmap budget', v: fmt(cap, 0), u: '' }];
      if (tg) {
        var need = tg.em * tg.pct / 100, lateLive = live.filter(function (r) { return r.end <= tg.year; }).reduce(function (s, r) { return s + (num(r.abate) ? r.abate : 0); }, 0);
        b.push({ t: 'p', text: 'Against your target: the target needs a cut of ' + fmt(need, 1) + ' tCO2e a year from the base year. Actions finishing by ' + tg.year + ' deliver ' + fmt(lateLive, 1) + ' tCO2e a year. ' + (lateLive >= need ? 'The roadmap covers the target on paper.' : 'The roadmap leaves a gap of ' + fmt(need - lateLive, 1) + ' tCO2e a year.') });
        kp.push({ l: 'Gap to target', v: fmt(Math.max(0, need - lateLive), 0), u: 'tCO2e a year' });
      }
      b.push({ t: 'note', text: 'Cuts are summed as entered. Overlapping actions can cut the same emissions twice, and a base-year comparison needs the same boundary. Review before you rely on the total.' });
      return { blocks: b, kpis: kp, used: true };
    }
  });
  ref('t_road', 'The list of things you will do, who owns each, when, what it costs and what it cuts.', 'Your sustainability, finance and operations teams together.', 'Start with the energy measures and add larger projects as they are approved.');

  /* ======================= RISK, MATERIALITY ======================= */
  var TOPICS = ['Climate change mitigation (emissions)', 'Climate change adaptation', 'Energy use', 'Air pollution', 'Water use and water pollution', 'Biodiversity and land use', 'Resource use and circular economy', 'Waste and hazardous substances', 'Own workforce: working conditions', 'Own workforce: health and safety', 'Own workforce: diversity and equal treatment', 'Workers in the value chain', 'Affected communities', 'Customers and end-users: product safety', 'Data privacy and cybersecurity', 'Business conduct and anti-corruption', 'Supply chain management', 'Other (describe in the note)'];
  mod({
    id: 'materiality', part: 'risk', title: 'Double materiality assessment',
    qs: [{ id: 'k_mat', type: 'rows', label: 'Score each sustainability topic', help: 'Impact score: how much the company affects people or the environment on this topic (1 low to 5 high). Financial score: how much the topic can affect the company\'s money (1 to 5). Use evidence and judgement. FriVis only sorts and plots your scores.', addLabel: 'Add a topic', fields: [
      S('topic', 'Topic', TOPICS), T('note', 'Note or evidence (optional)'), Nr('impact', 'Impact score (1 to 5)'), Nr('fin', 'Financial score (1 to 5)')] },
      { id: 'k_thr', type: 'select', label: 'Score from which a topic counts as material', help: 'Your own cut-off. Your method should explain why you chose it.', options: [['2.5', '2.5 or higher'], ['3', '3 or higher'], ['3.5', '3.5 or higher'], ['4', '4 or higher']], req: false }],
    run: function (a) {
      var rs = rows(a, 'k_mat').filter(function (r) { return r.topic && num(r.impact) && num(r.fin) && r.impact >= 1 && r.impact <= 5 && r.fin >= 1 && r.fin <= 5; });
      if (!rs.length) return notEntered('materiality scores');
      var thr = a.k_thr ? parseFloat(a.k_thr) : 3, usedDefault = !a.k_thr;
      rs.forEach(function (r) { r.imp = r.impact >= thr; r.fn = r.fin >= thr; r.cls = r.imp && r.fn ? 'Material for impact and finance' : r.imp ? 'Material for impact only' : r.fn ? 'Material for finance only' : 'Not material at this cut-off'; });
      rs.sort(function (p, q) { return Math.max(q.impact, q.fin) - Math.max(p.impact, p.fin) || (q.impact + q.fin) - (p.impact + p.fin); });
      var b = [{ t: 'table', head: ['Topic', 'Impact', 'Financial', 'Result at ' + thr + '+'], rows: rs.map(function (r) { return [r.topic + (r.note ? ' (' + r.note + ')' : ''), String(r.impact), String(r.fin), r.cls]; }) }];
      var gridRows = []; for (var im = 5; im >= 1; im--) { var row = ['Impact ' + im]; for (var fi = 1; fi <= 5; fi++) row.push(rs.filter(function (r) { return r.impact === im && r.fin === fi; }).map(function (r) { return r.topic.split(':')[0].split('(')[0].trim(); }).join('; ')); gridRows.push(row); }
      b.push({ t: 'h', text: 'Matrix' }); b.push({ t: 'table', head: ['', 'Financial 1', 'Financial 2', 'Financial 3', 'Financial 4', 'Financial 5'], rows: gridRows });
      b.push({ t: 'p', text: 'A topic counts as material if it reaches your cut-off of ' + thr + ' on the impact score, the financial score, or both. ' + (usedDefault ? 'No cut-off was chosen, so 3 was used. ' : '') + 'Double materiality looks at both directions: the company\'s effect on the world, and the world\'s effect on the company.' });
      b.push({ t: 'note', text: 'The scores are your judgement. A defensible assessment also records who was asked, which stakeholders were consulted and the evidence behind each score. FriVis does not run stakeholder surveys.' });
      var mat = rs.filter(function (r) { return r.imp || r.fn; }).length;
      return { blocks: b, kpis: [{ l: 'Material topics', v: String(mat), u: 'of ' + rs.length + ' scored' }], bars: { title: 'Highest of the two scores', unit: 'score', rows: rs.map(function (r) { return [r.topic, Math.max(r.impact, r.fin)]; }) }, used: true };
    }
  });
  ref('k_mat', 'A score from 1 to 5 for each topic, twice: how much the company affects people and nature (impact), and how much the topic can affect the company\'s money (financial).', 'Management judgement, stakeholder views, incident records, customer requests and risk reviews.', 'Start with the topics your customers and regulators already ask about.');
  ref('k_thr', 'The score from which you treat a topic as material.', 'A decision for your team. Write the reason down.', 'If unsure, 3 is a common middle choice.');

  mod({
    id: 'riskreg', part: 'risk', title: 'Climate risk and opportunity register',
    qs: [{ id: 'k_risk', type: 'rows', label: 'Climate risks and opportunities', help: 'One line per risk. Likelihood and impact are scored 1 (low) to 5 (high). The score is likelihood times impact.', addLabel: 'Add a risk', fields: [
      Tr('risk', 'What could happen'), S('type', 'Kind', ['Physical: sudden event (flood, cyclone, heatwave)', 'Physical: gradual change (heat, water stress, sea level)', 'Transition: policy and law', 'Transition: technology', 'Transition: market and customers', 'Transition: reputation', 'Opportunity']),
      S('horizon', 'When', ['Short term (within a year)', 'Medium term (1 to 5 years)', 'Long term (over 5 years)']), Nr('like', 'Likelihood (1 to 5)'), Nr('imp', 'Impact (1 to 5)'), N('cost', 'Money at stake, your currency (optional)'), T('owner', 'Owner'), T('resp', 'Response planned')] }],
    run: function (a) {
      var rs = rows(a, 'k_risk').filter(function (r) { return r.risk && num(r.like) && num(r.imp) && r.like >= 1 && r.like <= 5 && r.imp >= 1 && r.imp <= 5; });
      if (!rs.length) return notEntered('risks');
      rs.forEach(function (r) { r.score = r.like * r.imp; r.band = r.score >= 15 ? 'High' : r.score >= 8 ? 'Medium' : 'Low'; });
      rs.sort(function (p, q) { return q.score - p.score; });
      var b = [{ t: 'table', head: ['Risk', 'Kind', 'When', 'Likelihood', 'Impact', 'Score', 'Rating', 'Money at stake', 'Owner', 'Response'], rows: rs.map(function (r) { return [r.risk, r.type, r.horizon, String(r.like), String(r.imp), String(r.score), r.band, num(r.cost) ? fmt(r.cost, 0) : '', r.owner || 'No owner', r.resp || 'None yet']; }) }];
      var g = []; for (var im = 5; im >= 1; im--) { var row = ['Impact ' + im]; for (var l = 1; l <= 5; l++) row.push(String(rs.filter(function (r) { return r.imp === im && r.like === l; }).length || '')); g.push(row); }
      b.push({ t: 'h', text: 'Heat map: number of risks in each cell' }); b.push({ t: 'table', head: ['', 'Likelihood 1', 'Likelihood 2', 'Likelihood 3', 'Likelihood 4', 'Likelihood 5'], rows: g });
      b.push({ t: 'note', text: 'Rating bands are a common convention: score 15 or more is high, 8 to 12 medium, 6 or less low. Your own risk policy may use other bands; change the ratings by changing the scores.' });
      var noResp = rs.filter(function (r) { return r.band === 'High' && !r.resp; }).length; if (noResp) b.push({ t: 'note', text: noResp + ' high-rated risk(s) have no response planned.' });
      b.push({ t: 'note', text: 'Not included: quantified scenario modelling (for example the NGFS climate scenarios) and asset-level hazard maps. FriVis does not hold that data.' });
      return { blocks: b, kpis: [{ l: 'High risks', v: String(rs.filter(function (r) { return r.band === 'High'; }).length), u: 'of ' + rs.length }], used: true };
    }
  });
  ref('k_risk', 'A list of things that could hurt, or help, the company because of climate change, each scored for likelihood and impact.', 'Site managers, finance, insurers, your own incident history and customer or regulator requests.', 'Start with the three or four events that have already hurt you.');

  /* ======================= ENVIRONMENT: WATER, AIR, WASTE, COMPLIANCE CALENDAR ======================= */
  mod({
    id: 'water', part: 'env', title: 'Water accounting',
    qs: [{ id: 'v_water', type: 'rows', label: 'Water in the year', help: 'One line per source (and site if you wish). Use kilolitres (one kilolitre is one cubic metre). Consumption is withdrawal minus discharge.', addLabel: 'Add a source', fields: [
      S('src', 'Source', ['Surface water (river, lake, canal)', 'Groundwater', 'Municipal or utility supply', 'Rainwater harvested', 'Seawater', 'Other third-party water']), Nr('wd', 'Withdrawn, kilolitres'), N('dis', 'Discharged, kilolitres'), N('rec', 'Recycled or reused on site, kilolitres'), S('stress', 'Is the source in a water-stressed area?', ['Yes', 'No', 'Not known'])] }],
    run: function (a) {
      var rs = rows(a, 'v_water').filter(function (r) { return r.src && num(r.wd); });
      if (!rs.length) return notEntered('water');
      var wd = 0, dis = 0, rec = 0, wdDis = 0, wdStress = 0, missingDis = 0;
      rs.forEach(function (r) { wd += r.wd; if (num(r.rec)) rec += r.rec; if (num(r.dis)) { dis += r.dis; wdDis += r.wd; } else missingDis++; if (r.stress === 'Yes') wdStress += r.wd; });
      var b = [{ t: 'table', head: ['Source', 'Withdrawn, kL', 'Discharged, kL', 'Consumed, kL', 'Recycled, kL', 'Water-stressed area'], rows: rs.map(function (r) { return [r.src, fmt(r.wd, 0), num(r.dis) ? fmt(r.dis, 0) : 'not given', num(r.dis) ? fmt(Math.max(0, r.wd - r.dis), 0) : 'not calculated', num(r.rec) ? fmt(r.rec, 0) : '', r.stress]; }) }];
      var kv = [['Total withdrawn', fmt(wd, 0) + ' kL'], ['Recycled or reused on site', fmt(rec, 0) + ' kL' + (wd > 0 ? ' (' + fmt(rec / wd * 100, 1) + '% of withdrawal)' : '')]];
      if (!missingDis) kv.push(['Total discharged', fmt(dis, 0) + ' kL'], ['Total consumed (withdrawn minus discharged)', fmt(Math.max(0, wd - dis), 0) + ' kL']);
      else kv.push(['Consumption', 'Not calculated: ' + missingDis + ' source line(s) have no discharge figure']);
      if (wd > 0) kv.push(['Withdrawn from water-stressed areas', fmt(wdStress, 0) + ' kL (' + fmt(wdStress / wd * 100, 1) + '%)']);
      var pq = a.d_prod_qty; if (num(pq) && pq > 0) kv.push(['Withdrawal per ' + (a.d_prod_unit || 'unit of output'), fmt(wd / pq, 3) + ' kL']);
      b.push({ t: 'kv', rows: kv });
      if (rs.some(function (r) { return r.dis > r.wd; })) b.push({ t: 'note', text: 'A line shows more discharge than withdrawal. Check it (for example rainfall runoff or reused water counted twice). Consumption on that line is shown as zero.' });
      b.push({ t: 'note', text: 'Whether a source is in a water-stressed area is your own answer. FriVis does not hold map data such as the WRI Aqueduct tool, so check each site against a current map. ISO 14046 water footprinting is not built.' });
      return { blocks: b, kpis: [{ l: 'Water withdrawn', v: fmt(wd, 0), u: 'kL' }].concat(!missingDis ? [{ l: 'Water consumed', v: fmt(Math.max(0, wd - dis), 0), u: 'kL' }] : []), used: true };
    }
  });
  ref('v_water', 'How much water the company takes in, sends out and keeps. Consumption is what is taken in minus what is sent out.', 'Water meters, municipal bills, borewell logs, effluent flow meter readings and tanker invoices.', 'If a source is not metered, enter an estimate and say so in your evidence notes.');

  mod({
    id: 'air', part: 'env', title: 'Air emissions from stacks',
    qs: [{ id: 'v_air', type: 'rows', label: 'Stack monitoring results', help: 'One line per pollutant per stack. The limit is the number in your consent or the law that applies to you; FriVis does not supply limits.', addLabel: 'Add a result', fields: [
      S('poll', 'Pollutant', ['Particulate matter (PM)', 'Sulphur dioxide (SO2)', 'Oxides of nitrogen (NOx)', 'Volatile organic compounds (VOC)', 'Carbon monoxide (CO)', 'Other']), T('stack', 'Stack or source'), Nr('conc', 'Measured concentration, mg per normal cubic metre'), N('limit', 'Limit in your consent, mg per normal cubic metre'), Nr('flow', 'Gas flow, normal cubic metres per hour'), Nr('hours', 'Hours of operation in the year')] }],
    run: function (a) {
      var rs = rows(a, 'v_air').filter(function (r) { return r.poll && num(r.conc) && num(r.flow) && num(r.hours); });
      if (!rs.length) return notEntered('stack results');
      rs.forEach(function (r) { r.kg = r.conc * r.flow * r.hours / 1e6; r.ok = num(r.limit) ? (r.conc <= r.limit ? 'Within the limit you gave' : 'Above the limit you gave') : 'No limit given'; });
      var tot = {}; rs.forEach(function (r) { tot[r.poll] = (tot[r.poll] || 0) + r.kg; });
      var b = [{ t: 'table', head: ['Pollutant', 'Stack', 'Measured', 'Limit', 'Result', 'Mass per year, kg'], rows: rs.map(function (r) { return [r.poll, r.stack || '', fmt(r.conc, 1), num(r.limit) ? fmt(r.limit, 1) : '', r.ok, fmt(r.kg, 0)]; }) }];
      b.push({ t: 'table', head: ['Pollutant', 'Total mass per year, kg'], rows: Object.keys(tot).map(function (k) { return [k, fmt(tot[k], 0)]; }) });
      b.push({ t: 'p', text: 'Method: concentration (mg per normal cubic metre) x flow (normal cubic metres per hour) x hours, divided by 1,000,000 gives kilograms. A single reading is assumed to hold for all operating hours.' });
      var over = rs.filter(function (r) { return r.ok.indexOf('Above') === 0; }).length;
      if (over) b.push({ t: 'note', text: over + ' result(s) are above the limit you entered. Check them against your consent and tell your pollution control board as the rules require.' });
      return { blocks: b, kpis: [{ l: 'Results above limit', v: String(over), u: 'of ' + rs.length }], used: true };
    }
  });
  ref('v_air', 'Measured pollutants in stack gas, compared with the limit in your consent.', 'Stack monitoring reports from an accredited laboratory or your continuous monitoring system, and your consent to operate.', 'Without monitoring data FriVis can show nothing. Ask your lab for the latest stack report.');

  mod({
    id: 'waste', part: 'env', title: 'Waste generated and where it goes',
    qs: [{ id: 'v_waste', type: 'rows', label: 'Waste streams', help: 'Tonnes in the year. Split by where it went. The parts should add up to no more than the amount generated.', addLabel: 'Add a stream', fields: [
      S('cls', 'Class', ['Hazardous', 'Non-hazardous']), Tr('stream', 'Waste stream'), Nr('gen', 'Generated, tonnes'), N('rec', 'Recycled or reused, tonnes'), N('inc', 'Burned (with or without energy recovery), tonnes'), N('lf', 'Landfilled, tonnes'), N('oth', 'Other disposal, tonnes')] }],
    run: function (a) {
      var rs = rows(a, 'v_waste').filter(function (r) { return r.cls && r.stream && num(r.gen); });
      if (!rs.length) return notEntered('waste');
      var tot = { Hazardous: 0, 'Non-hazardous': 0 }, rec = { Hazardous: 0, 'Non-hazardous': 0 }, bad = [];
      rs.forEach(function (r) { tot[r.cls] += r.gen; rec[r.cls] += num(r.rec) ? r.rec : 0; var sp = (num(r.rec) ? r.rec : 0) + (num(r.inc) ? r.inc : 0) + (num(r.lf) ? r.lf : 0) + (num(r.oth) ? r.oth : 0); r.sp = sp; if (sp > r.gen * 1.001) bad.push(r.stream); });
      var b = [{ t: 'table', head: ['Class', 'Stream', 'Generated, t', 'Recycled, t', 'Burned, t', 'Landfilled, t', 'Other, t', 'Not accounted for, t'], rows: rs.map(function (r) { return [r.cls, r.stream, fmt(r.gen, 2), fmt(num(r.rec) ? r.rec : 0, 2), fmt(num(r.inc) ? r.inc : 0, 2), fmt(num(r.lf) ? r.lf : 0, 2), fmt(num(r.oth) ? r.oth : 0, 2), fmt(Math.max(0, r.gen - r.sp), 2)]; }) }];
      var all = tot.Hazardous + tot['Non-hazardous'], allRec = rec.Hazardous + rec['Non-hazardous'];
      b.push({ t: 'kv', rows: [['Total generated', fmt(all, 1) + ' t (hazardous ' + fmt(tot.Hazardous, 1) + ', non-hazardous ' + fmt(tot['Non-hazardous'], 1) + ')'], ['Recycled or reused', fmt(allRec, 1) + ' t, ' + (all > 0 ? fmt(allRec / all * 100, 1) : '0') + '% of what was generated']] });
      if (bad.length) b.push({ t: 'note', text: 'The disposal split is larger than the amount generated for: ' + bad.join(', ') + '. Check these lines.' });
      b.push({ t: 'note', text: 'This shows quantities. The emissions from disposing of waste are in Scope 3 category 5. Hazardous waste authorisation and manifests are kept in the compliance calendar.' });
      return { blocks: b, kpis: [{ l: 'Waste generated', v: fmt(all, 0), u: 't' }, { l: 'Recycled or reused', v: all > 0 ? fmt(allRec / all * 100, 0) : '0', u: '%' }], used: true };
    }
  });
  ref('v_waste', 'The waste you make, split into hazardous and non-hazardous, and what happens to each stream.', 'Waste registers, weighbridge slips, manifests and disposal vendor invoices.', 'Weigh or estimate a typical month and scale up, and note that it is an estimate.');

  var CAL_ITEMS = ['Consent to establish', 'Consent to operate', 'Environmental clearance', 'Hazardous waste authorisation', 'Annual environmental statement (Form V)', 'Boiler or pressure vessel certificate', 'Fire safety certificate', 'Energy audit (designated consumers)', 'Annual sustainability report filing', 'PAT or carbon market filing', 'EPR annual return', 'Insurance renewal', 'Other'];
  mod({
    id: 'calendar', part: 'env', title: 'Compliance calendar',
    qs: [{ id: 'v_cal', type: 'rows', label: 'Permits and filings with dates', help: 'One line per permit or filing. Give the date it is due or expires. FriVis does not know your dates and does not look them up.', addLabel: 'Add an item', fields: [
      S('item', 'What', CAL_ITEMS), T('what', 'Detail or reference number'), T('auth', 'Authority'), Tr('due', 'Due or expiry date (YYYY-MM-DD)'), T('owner', 'Owner')] }],
    run: function (a, ctx) {
      var rs = rows(a, 'v_cal').filter(function (r) { return r.item; }), now = ctx && ctx.now ? new Date(ctx.now) : new Date(); now.setHours(0, 0, 0, 0);
      if (!rs.length) return notEntered('permits and filings');
      var bad = 0;
      rs.forEach(function (r) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.due || '').trim()); if (!m) { r.days = null; bad++; return; } var d = new Date(+m[1], +m[2] - 1, +m[3]); if (isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1) { r.days = null; bad++; return; } r.days = Math.round((d - now) / 86400000); });
      rs.sort(function (p, q) { return (p.days == null ? 1e9 : p.days) - (q.days == null ? 1e9 : q.days); });
      function st(d) { return d == null ? 'Date not understood' : d < 0 ? 'Overdue' : d <= 30 ? 'Due within 30 days' : d <= 90 ? 'Due within 90 days' : 'Later'; }
      var b = [{ t: 'table', head: ['What', 'Detail', 'Authority', 'Date', 'Days left', 'Status', 'Owner'], rows: rs.map(function (r) { return [r.item, r.what || '', r.auth || '', r.due || '', r.days == null ? '' : String(r.days), st(r.days), r.owner || 'No owner']; }) }];
      if (bad) b.push({ t: 'note', text: bad + ' date(s) could not be read. Use the form YYYY-MM-DD, for example 2027-03-31.' });
      b.push({ t: 'note', text: 'Days are counted from the day the page was opened. The dates are what you entered: confirm each against the permit itself. FriVis does not check which permits apply to you.' });
      var over = rs.filter(function (r) { return r.days != null && r.days < 0; }).length, soon = rs.filter(function (r) { return r.days != null && r.days >= 0 && r.days <= 30; }).length;
      return { blocks: b, kpis: [{ l: 'Overdue', v: String(over), u: 'items' }, { l: 'Due within 30 days', v: String(soon), u: 'items' }], used: true };
    }
  });
  ref('v_cal', 'The permits, consents, certificates and filings your sites need, each with the date it is due.', 'The permits themselves, your legal or EHS team, the regulator\'s portal and your annual compliance checklist.', 'Start with the permits you must show to run each plant.');

  /* ======================= PEOPLE, SAFETY, COMMUNITY, SUPPLIERS ======================= */
  mod({
    id: 'safety', part: 'social', title: 'Workplace safety rates',
    qs: [{ id: 'p_safety', type: 'rows', single: true, label: 'Injuries in the year', help: 'Count your own employees and, if you wish, contract workers on your sites. Use the definitions in the rule or standard you report under.', fields: [
      Nr('hours', 'Hours worked by everyone counted'), Nr('lti', 'Injuries that cost at least one lost day'), Nr('rec', 'All recordable injuries (including the lost-time ones)'), Nr('fatal', 'Work-related deaths'), N('days', 'Days lost to injury'),
      S('base', 'Rate per', [['1000000', 'per 1,000,000 hours worked'], ['200000', 'per 200,000 hours worked']])] }],
    run: function (a) {
      var s = one(a, 'p_safety'); if (!s || !num(s.hours) || s.hours <= 0 || !num(s.lti) || !num(s.rec) || !num(s.fatal)) return notEntered('injuries');
      var base = parseInt(s.base, 10) || 1000000, b = [];
      if (s.rec < s.lti) return { blocks: [{ t: 'note', text: 'Recordable injuries cannot be fewer than lost-time injuries. Check the figures.' }], kpis: [], used: false };
      var ltifr = s.lti * base / s.hours, trifr = s.rec * base / s.hours, sev = num(s.days) ? s.days * base / s.hours : null;
      var kv = [['Hours worked', fmt(s.hours, 0)], ['Lost-time injury rate (LTIFR)', fmt(ltifr, 2) + ' per ' + fmt(base, 0) + ' hours'], ['Total recordable injury rate', fmt(trifr, 2) + ' per ' + fmt(base, 0) + ' hours'], ['Work-related deaths', String(s.fatal)]];
      if (sev != null) kv.push(['Severity rate', fmt(sev, 1) + ' days lost per ' + fmt(base, 0) + ' hours']);
      b.push({ t: 'kv', rows: kv });
      b.push({ t: 'p', text: 'Method: rate = number of injuries x ' + fmt(base, 0) + ' divided by hours worked.' });
      b.push({ t: 'note', text: 'Definitions differ by country and standard (what counts as lost time, whether contractors are included, which base is used). Use the definition of the filing you are making and state it.' });
      if (s.fatal > 0) b.push({ t: 'note', text: s.fatal + ' work-related death(s) were entered. These must be reported under the law that applies to you and investigated.' });
      return { blocks: b, kpis: [{ l: 'Lost-time injury rate', v: fmt(ltifr, 2), u: 'per ' + fmt(base, 0) + ' h' }], used: true };
    }
  });
  ref('p_safety', 'How often people get hurt at work, per million hours worked.', 'Accident register, HR attendance records and contractor hour returns.', 'Hours can be estimated as headcount x average hours worked; say so in the evidence notes.');

  mod({
    id: 'workforce', part: 'social', title: 'Workforce profile',
    qs: [{ id: 'p_work', type: 'rows', single: true, label: 'People at the end of the year', fields: [
      Nr('men', 'Men'), Nr('women', 'Women'), N('other', 'Other or not stated'), N('mgr', 'People in management roles'), N('mgr_w', 'Women in management roles'), N('join', 'People who joined in the year'), N('left', 'People who left in the year'), N('train', 'Training hours given in the year, all people')] }],
    run: function (a) {
      var w = one(a, 'p_work'); if (!w || !num(w.men) || !num(w.women)) return notEntered('workforce numbers');
      var tot = w.men + w.women + (num(w.other) ? w.other : 0); if (tot <= 0) return notEntered('workforce numbers');
      var kv = [['Headcount', fmt(tot, 0)], ['Women', fmt(w.women, 0) + ' (' + fmt(w.women / tot * 100, 1) + '%)']];
      if (num(w.mgr) && w.mgr > 0 && num(w.mgr_w)) { if (w.mgr_w > w.mgr) return { blocks: [{ t: 'note', text: 'More women in management than people in management. Check the figures.' }], kpis: [], used: false }; kv.push(['Women in management roles', fmt(w.mgr_w, 0) + ' of ' + fmt(w.mgr, 0) + ' (' + fmt(w.mgr_w / w.mgr * 100, 1) + '%)']); }
      var turn = null; if (num(w.join) && num(w.left)) { var open = tot - w.join + w.left, avg = (open + tot) / 2; if (open > 0 && avg > 0) { turn = w.left / avg * 100; kv.push(['Turnover', fmt(turn, 1) + '% (people who left divided by average headcount of ' + fmt(avg, 0) + ')']); } else kv.push(['Turnover', 'Not calculated: joiners exceed the end-year headcount']); }
      if (num(w.train)) kv.push(['Training hours per person', fmt(w.train / tot, 1)]);
      var b = [{ t: 'kv', rows: kv }, { t: 'note', text: 'Turnover uses the opening headcount worked out as closing minus joiners plus leavers. Many reports separate permanent from contract workers; enter whichever group your filing needs and state it.' }];
      return { blocks: b, kpis: [{ l: 'Women in workforce', v: fmt(w.women / tot * 100, 0), u: '%' }].concat(turn != null ? [{ l: 'Turnover', v: fmt(turn, 0), u: '%' }] : []), used: true };
    }
  });
  ref('p_work', 'Headcount and simple people measures: share of women, turnover and training hours.', 'HR system, payroll and training records.', 'Use the figures on the last day of the year.');

  mod({
    id: 'csr', part: 'social', title: 'CSR obligation (Section 135, Companies Act 2013)',
    qs: [{ id: 'p_csr', type: 'rows', single: true, label: 'CSR figures, in rupees crore', help: 'Net worth, turnover and net profit are for the financial year just before the one you are reporting. Net profit is the figure under Section 198 of the Act, which is broadly profit before tax. Ask your finance team.', fields: [
      Nr('nw', 'Net worth, preceding year'), Nr('turn', 'Turnover, preceding year'), Nr('np1', 'Net profit, one year back'), N('np2', 'Net profit, two years back'), N('np3', 'Net profit, three years back'), N('spent', 'CSR spent this year (optional)')] }],
    run: function (a) {
      var c = one(a, 'p_csr'); if (!c || !num(c.nw) || !num(c.turn) || !num(c.np1)) return notEntered('CSR figures');
      var hit = []; if (c.nw >= 500) hit.push('net worth of 500 crore or more'); if (c.turn >= 1000) hit.push('turnover of 1,000 crore or more'); if (c.np1 >= 5) hit.push('net profit of 5 crore or more');
      var profs = [c.np1]; if (num(c.np2)) profs.push(c.np2); if (num(c.np3)) profs.push(c.np3); var avg = profs.reduce(function (s, x) { return s + x; }, 0) / profs.length, oblig = Math.max(0, avg) * 0.02;
      var b = [{ t: 'kv', rows: [['Net worth, turnover, net profit (preceding year)', fmt(c.nw, 2) + ', ' + fmt(c.turn, 2) + ', ' + fmt(c.np1, 2) + ' crore'], ['Thresholds met', hit.length ? hit.join('; ') : 'None. Section 135 does not apply on these figures.']] }];
      if (hit.length) {
        b.push({ t: 'kv', rows: [['Average net profit (' + profs.length + ' year' + (profs.length > 1 ? 's' : '') + ')', fmt(avg, 2) + ' crore'], ['CSR to spend: 2% of the average', fmt(oblig, 2) + ' crore']].concat(num(c.spent) ? [['Spent this year', fmt(c.spent, 2) + ' crore'], [c.spent >= oblig ? 'Spent above the 2% figure by' : 'Short of the 2% figure by', fmt(Math.abs(c.spent - oblig), 2) + ' crore']] : []) });
        if (profs.length < 3) b.push({ t: 'note', text: 'Fewer than three years of profit were entered, so the average uses ' + profs.length + '. A company that has existed for fewer years averages over the years it has existed. If it has existed longer, enter all three.' });
      }
      b.push({ t: 'note', text: 'Source read on 25 Nov 2026: Section 135 text on the Income Tax Department site and several summaries. A proposal to raise the committee threshold was reported; FriVis did not confirm whether it became law. Spending rules, unspent-amount transfers, the CSR committee and impact assessment are not modelled. Check with your company secretary.' });
      return { blocks: b, kpis: hit.length ? [{ l: 'CSR to spend (2%)', v: fmt(oblig, 1), u: 'crore' }] : [{ l: 'CSR applicability', v: 'No', u: 'on these figures' }], used: true };
    }
  });
  ref('p_csr', 'The test for whether India\'s CSR law applies, and the 2 percent spending figure it sets.', 'Audited accounts, Section 198 profit computation, and your company secretary.', 'Enter the figures from your last three audited accounts.');

  var SUP_CATS = ['Raw materials', 'Components', 'Packaging', 'Logistics', 'Services', 'Capital goods', 'Energy', 'Other'];
  mod({
    id: 'suppliers', part: 'social', title: 'Supplier sustainability coverage',
    qs: [{ id: 'p_sup', type: 'rows', label: 'Your main suppliers', help: 'List your largest suppliers by spend. FriVis shows how much of your spend is covered by a signed code of conduct, emissions data and an audit.', addLabel: 'Add a supplier', fields: [
      Tr('name', 'Supplier'), S('cat', 'What they supply', SUP_CATS), T('country', 'Country'), Nr('spend', 'Spend in the year, your currency'), S('code', 'Signed your supplier code of conduct?', ['Yes', 'No']), S('data', 'Gave you emissions data?', ['Yes', 'No']), S('audit', 'Checked on sustainability?', ['Audited by us or a third party', 'Self-assessment only', 'Not checked']), T('cert', 'Certifications held (optional)')] }],
    run: function (a) {
      var rs = rows(a, 'p_sup').filter(function (r) { return r.name && num(r.spend); });
      if (!rs.length) return notEntered('suppliers');
      var tot = rs.reduce(function (s, r) { return s + r.spend; }, 0); if (tot <= 0) return notEntered('suppliers');
      function share(f) { return rs.filter(f).reduce(function (s, r) { return s + r.spend; }, 0) / tot * 100; }
      var code = share(function (r) { return r.code === 'Yes'; }), dat = share(function (r) { return r.data === 'Yes'; }), aud = share(function (r) { return r.audit === 'Audited by us or a third party'; });
      var b = [{ t: 'kv', rows: [['Suppliers listed', String(rs.length)], ['Total spend listed', fmt(tot, 0)], ['Spend with a signed code of conduct', fmt(code, 1) + '%'], ['Spend with emissions data given', fmt(dat, 1) + '%'], ['Spend with an audit', fmt(aud, 1) + '%']] }];
      var top = rs.slice().sort(function (p, q) { return q.spend - p.spend; }).slice(0, 10);
      b.push({ t: 'h', text: 'Largest suppliers and their gaps' });
      b.push({ t: 'table', head: ['Supplier', 'Supplies', 'Share of spend', 'Code signed', 'Emissions data', 'Checked', 'Gaps'], rows: top.map(function (r) { var gaps = []; if (r.code !== 'Yes') gaps.push('code'); if (r.data !== 'Yes') gaps.push('emissions data'); if (r.audit === 'Not checked') gaps.push('no check'); return [r.name, r.cat, fmt(r.spend / tot * 100, 1) + '%', r.code, r.data, r.audit, gaps.join(', ') || 'None']; }) });
      b.push({ t: 'note', text: 'FriVis counts coverage. It does not score or rank suppliers, because a made-up score would look more precise than it is. The coverage is of the suppliers you listed, not of all your spend.' });
      return { blocks: b, kpis: [{ l: 'Spend with a signed code', v: fmt(code, 0), u: '%' }, { l: 'Spend with emissions data', v: fmt(dat, 0), u: '%' }], bars: { title: 'Share of listed spend covered', unit: '%', rows: [['Signed code of conduct', code], ['Emissions data given', dat], ['Audited', aud]] }, used: true };
    }
  });
  ref('p_sup', 'Your biggest suppliers and what you know about their sustainability practice.', 'Purchase ledger for spend; procurement and quality teams for the rest.', 'Start with the ten suppliers you spend most with.');

  /* ======================= FINANCED EMISSIONS ======================= */
  mod({
    id: 'pcaf', part: 'fin', title: 'Financed emissions (attribution method of the PCAF standard)',
    qs: [{ id: 'f_hold', type: 'rows', label: 'Holdings, loans and investments', help: 'One line per investee. Attribution = amount you hold divided by the investee\'s value (enterprise value including cash for listed companies, or total equity plus debt for private ones). Financed emissions = attribution x the investee\'s emissions.', addLabel: 'Add a holding', fields: [
      Tr('name', 'Investee'), S('cls', 'Asset class', ['Listed equity', 'Corporate bond', 'Business loan', 'Unlisted equity']), Nr('out', 'Amount you hold or have lent'), Nr('den', 'Investee value (same currency)'), Nr('em', 'Investee emissions, Scope 1 and 2, tCO2e'), S('dq', 'Data quality score (1 best, 5 worst)', ['1', '2', '3', '4', '5']), N('rev', 'Investee revenue, same currency (optional)')] }],
    run: function (a) {
      var rs = rows(a, 'f_hold').filter(function (r) { return r.name && r.cls && num(r.out) && num(r.den) && r.den > 0 && num(r.em) && r.dq; });
      if (!rs.length) return notEntered('holdings');
      var totOut = 0, totFin = 0, wdq = 0, byCls = {}, capped = 0;
      rs.forEach(function (r) { r.af = Math.min(1, r.out / r.den); if (r.out > r.den) capped++; r.fin = r.af * r.em; totOut += r.out; totFin += r.fin; wdq += r.out * parseInt(r.dq, 10); byCls[r.cls] = byCls[r.cls] || { out: 0, fin: 0 }; byCls[r.cls].out += r.out; byCls[r.cls].fin += r.fin; });
      var b = [{ t: 'table', head: ['Investee', 'Class', 'Amount held', 'Attribution', 'Investee emissions, t', 'Financed, tCO2e', 'Data quality'], rows: rs.map(function (r) { return [r.name, r.cls, fmt(r.out, 0), fmt(r.af * 100, 4) + '%', fmt(r.em, 0), fmt(r.fin, 1), r.dq]; }) }];
      b.push({ t: 'table', head: ['Asset class', 'Amount held', 'Financed emissions, tCO2e'], rows: Object.keys(byCls).map(function (k) { return [k, fmt(byCls[k].out, 0), fmt(byCls[k].fin, 1)]; }) });
      var kv = [['Total financed emissions', fmt(totFin, 1) + ' tCO2e'], ['Amount held', fmt(totOut, 0)], ['Per million held', fmt(totOut > 0 ? totFin / (totOut / 1e6) : 0, 1) + ' tCO2e'], ['Weighted data quality (by amount held)', fmt(wdq / totOut, 2) + ' (1 best, 5 worst)']];
      var allRev = rs.every(function (r) { return num(r.rev) && r.rev > 0; });
      if (allRev) { var waci = 0; rs.forEach(function (r) { waci += (r.out / totOut) * (r.em / (r.rev / 1e6)); }); kv.push(['Weighted average carbon intensity', fmt(waci, 1) + ' tCO2e per million of revenue']); } else kv.push(['Weighted average carbon intensity', 'Not calculated: revenue is missing for some holdings']);
      b.push({ t: 'kv', rows: kv });
      if (capped) b.push({ t: 'note', text: capped + ' holding(s) have an amount above the investee value. Attribution was capped at 100% as a safety limit. Check the figures.' });
      b.push({ t: 'note', text: 'FriVis applies the attribution formula to the figures you give. The PCAF standard has detailed rules by asset class (for example mortgages, project finance, sovereign debt, insurance), emission-factor options, and a way to score data quality. Here the score is whatever you enter and mortgages, project finance, vehicle loans and sovereign debt are not covered. Sources read on 25 Nov 2026 describe the general formula and 1 to 5 scoring.' });
      return { blocks: b, kpis: [{ l: 'Financed emissions', v: fmt(totFin, 0), u: 'tCO2e' }, { l: 'Data quality', v: fmt(wdq / totOut, 1), u: 'of 5 (1 best)' }], used: true };
    }
  });
  ref('f_hold', 'Your share of the emissions of the companies you lend to or own, based on how much of each company you finance.', 'Loan and holdings ledger; investee annual or sustainability reports; data providers.', 'Where an investee reports no emissions, enter an estimate and give it a low data-quality score (4 or 5).');

  /* ======================= PRODUCT CARBON FOOTPRINT ======================= */
  mod({
    id: 'pcf', part: 'product', title: 'Product carbon footprint (cradle to gate)',
    qs: [{ id: 'g_phead', type: 'rows', single: true, label: 'The product', fields: [Tr('product', 'Product'), Tr('fu', 'Functional unit (for example 1 tonne, 1 piece, 1 litre)'), Nr('units', 'Functional units made in the year'), N('share', 'Share of your Scope 1 and 2 emissions that belong to this product, percent')] },
      { id: 'g_pbom', type: 'rows', label: 'Inputs per functional unit', help: 'One line per input: raw materials, inbound transport, packaging and so on. You supply each factor and its source.', addLabel: 'Add an input', fields: [
        Tr('item', 'Input'), S('stage', 'Stage', ['Raw materials', 'Inbound transport', 'Packaging', 'Production waste', 'Other']), Nr('qty', 'Quantity per functional unit'), Tr('unit', 'Unit'), Nr('ef', 'Emission factor, kg CO2e per unit'), Tr('src', 'Where the factor comes from')] }],
    run: function (a, ctx, inv) {
      var h = one(a, 'g_phead'), bom = rows(a, 'g_pbom').filter(function (r) { return r.item && r.stage && num(r.qty) && num(r.ef) && r.src; });
      if (!h || !h.product || !h.fu || !num(h.units) || h.units <= 0) return notEntered('the product');
      var by = {}, tot = 0; bom.forEach(function (r) { var e = r.qty * r.ef; by[r.stage] = (by[r.stage] || 0) + e; tot += e; });
      var b = [{ t: 'p', text: 'Product: ' + h.product + '. Functional unit: ' + h.fu + '. Boundary: cradle to gate (materials in, to the factory gate). Use phase and end of life are not included.' }];
      if (bom.length) b.push({ t: 'table', head: ['Input', 'Stage', 'Quantity per unit', 'Factor, kg CO2e per unit', 'kg CO2e per ' + h.fu, 'Source'], rows: bom.map(function (r) { return [r.item, r.stage, fmt(r.qty, 3) + ' ' + r.unit, fmt(r.ef, 3), fmt(r.qty * r.ef, 3), r.src]; }) });
      var gate = null;
      if (num(h.share) && h.share <= 100 && inv.total12 != null) { gate = inv.total12 * 1000 * h.share / 100 / h.units; by['Own factory (Scope 1 and 2 share)'] = gate; tot += gate; b.push({ t: 'p', text: 'Own factory: ' + fmt(inv.total12, 1) + ' tCO2e x ' + h.share + '% / ' + fmt(h.units, 0) + ' units = ' + fmt(gate, 3) + ' kg CO2e per ' + h.fu + '. The share is your allocation choice; state whether it follows mass, economic value or another basis.' }); }
      else b.push({ t: 'note', text: 'The factory share was left out: it needs a share between 0 and 100 percent and a calculated Scope 1 and 2 total.' });
      if (!bom.length && gate == null) return notEntered('inputs');
      b.push({ t: 'bars', title: 'kg CO2e per ' + h.fu + ' by stage', unit: 'kg CO2e', rows: Object.keys(by).map(function (k) { return [k, by[k]]; }) });
      b.push({ t: 'kv', rows: [['Footprint per ' + h.fu, fmt(tot, 3) + ' kg CO2e'], ['Made in the year', fmt(h.units, 0) + ' units, ' + fmt(tot * h.units / 1000, 1) + ' tCO2e']] });
      b.push({ t: 'note', text: 'Not an ISO 14067 declaration: there is no critical review, no allocation audit and no check of your factors. Use it to find the biggest inputs, then replace the biggest factors with supplier data. Environmental product declarations need product category rules and a verifier, which FriVis does not provide.' });
      return { blocks: b, kpis: [{ l: 'Footprint per ' + h.fu, v: fmt(tot, 2), u: 'kg CO2e' }], bars: { title: 'kg CO2e per ' + h.fu, unit: 'kg CO2e', rows: Object.keys(by).map(function (k) { return [k, by[k]]; }) }, used: true };
    }
  });
  ref('g_phead', 'The product you want a carbon footprint for, how many you make, and the share of your factory emissions that belong to it.', 'Production records and your finance team for allocation.', 'If you make one product, the share is 100.');
  ref('g_pbom', 'Everything that goes into one unit of the product, each with the emissions per unit of that input.', 'Bill of materials, supplier statements, product footprint declarations, public databases you can cite.', 'Start with the three heaviest or most energy-intensive inputs.');

  /* ======================= ENERGY AND CARBON MARKETS ======================= */
  mod({
    id: 'escert', part: 'markets', title: 'PAT scheme: energy saving certificates (ESCerts)',
    qs: [{ id: 'm_pat', type: 'rows', single: true, label: 'Your PAT figures', help: 'Specific energy consumption (SEC) is the net energy used inside your boundary divided by output, in tonnes of oil equivalent (toe) per unit. Use the notified target for your plant.', fields: [
      Tr('unit', 'Output unit (for example tonne of cement)'), Nr('prod', 'Output in the baseline year, units'), Nr('tgt', 'Target SEC, toe per unit'), Nr('ach', 'SEC you achieved, toe per unit'), N('price', 'ESCert price (optional)')] }],
    run: function (a) {
      var p = one(a, 'm_pat'); if (!p || !num(p.prod) || !num(p.tgt) || !num(p.ach)) return notEntered('PAT figures');
      var diff = p.tgt - p.ach, n = diff * p.prod, b = [{ t: 'kv', rows: [['Target SEC', fmt(p.tgt, 4) + ' toe per ' + p.unit], ['Achieved SEC', fmt(p.ach, 4) + ' toe per ' + p.unit], ['Difference', fmt(diff, 4) + ' toe per ' + p.unit], ['Output used', fmt(p.prod, 0) + ' ' + p.unit + ' (baseline year)']] }];
      b.push({ t: 'p', text: diff > 0 ? 'You beat the target. Certificates you may be entitled to: ' + fmt(n, 0) + ' ESCerts, because one ESCert stands for one tonne of oil equivalent saved.' + (num(p.price) ? ' At ' + fmt(p.price, 0) + ' each that is ' + fmt(n * p.price, 0) + '.' : '') : diff < 0 ? 'You missed the target. Shortfall: ' + fmt(-n, 0) + ' toe, which means buying about ' + fmt(-n, 0) + ' ESCerts' + (num(p.price) ? ' (about ' + fmt(-n * p.price, 0) + ' at your price).' : '.') : 'You met the target exactly.' });
      b.push({ t: 'note', text: 'Sources read on 25 Nov 2026: BEE and IEA pages say one ESCert equals one toe saved and that SEC is net energy input over output, and an analysis says certificates follow the difference from target times baseline-year production. Real PAT assessment applies normalisation factors, product mix adjustments and verification by an accredited agency, none of which are modelled. Treat the number as a rough position, not an entitlement.' });
      return { blocks: b, kpis: [{ l: diff >= 0 ? 'ESCerts (rough)' : 'ESCert shortfall', v: fmt(Math.abs(n), 0), u: 'toe' }], used: true };
    }
  });
  ref('m_pat', 'A rough position under the PAT scheme: how far your specific energy use is from the target, turned into certificates earned or needed.', 'Your notified target and baseline from BEE, and your verified SEC.', 'Without a notified target this tool cannot be used.');

  mod({
    id: 'ccc', part: 'markets', title: 'Carbon Credit Trading Scheme: credits earned or needed',
    qs: [{ id: 'm_ccts', type: 'rows', single: true, label: 'Your carbon scheme figures', help: 'Emission intensity is tonnes of CO2e per unit of product inside the plant boundary. Use the target notified for your plant.', fields: [
      Tr('unit', 'Output unit (for example tonne of aluminium)'), Nr('base', 'Baseline intensity, tCO2e per unit'), Nr('tgt', 'Target intensity for the compliance year'), Nr('ach', 'Intensity you achieved'), Nr('prod', 'Output in the compliance year, units'), N('price', 'Credit price (optional)')] }],
    run: function (a) {
      var p = one(a, 'm_ccts'); if (!p || !num(p.base) || !num(p.tgt) || !num(p.ach) || !num(p.prod)) return notEntered('carbon scheme figures');
      var diff = p.tgt - p.ach, n = diff * p.prod, b = [{ t: 'kv', rows: [['Baseline intensity', fmt(p.base, 4)], ['Target intensity', fmt(p.tgt, 4) + ' (' + fmt((p.base - p.tgt) / p.base * 100, 2) + '% below baseline)'], ['Achieved intensity', fmt(p.ach, 4) + ' (' + fmt((p.base - p.ach) / p.base * 100, 2) + '% below baseline)'], ['Output', fmt(p.prod, 0) + ' ' + p.unit]] }];
      b.push({ t: 'p', text: diff > 0 ? 'Intensity is below the target. Credits you may be eligible for: ' + fmt(n, 0) + ' carbon credit certificates, each standing for one tonne of CO2e.' + (num(p.price) ? ' At ' + fmt(p.price, 0) + ' each that is ' + fmt(n * p.price, 0) + '.' : '') : diff < 0 ? 'Intensity is above the target. You would need to buy about ' + fmt(-n, 0) + ' certificates' + (num(p.price) ? ' (about ' + fmt(-n * p.price, 0) + ' at your price).' : '.') : 'You met the target exactly.' });
      b.push({ t: 'note', text: 'Sources read on 25 Nov 2026 (BEE, ICAP, CERC): a certificate represents one tonne of CO2e, credits go to entities below their intensity target and shortfalls must be covered. The detailed procedure sets the monitoring boundary, the compliance period and what counts as output. FriVis uses the plain formula (target minus achieved, times output) and does not model those rules or verification. Because the scheme is intensity-based, credits can arise even when total emissions rise.' });
      return { blocks: b, kpis: [{ l: diff >= 0 ? 'Credits (rough)' : 'Credit shortfall', v: fmt(Math.abs(n), 0), u: 'tCO2e' }], used: true };
    }
  });
  ref('m_ccts', 'A rough position under India\'s carbon market compliance mechanism: credits you would earn or have to buy from your intensity against the target.', 'The notified target and baseline for your plant, and your monitored emissions and output.', 'Without the notified target this tool cannot be used.');

  mod({
    id: 'mnv', part: 'markets', title: 'Measurement and verification of savings (IPMVP-style)',
    qs: [{ id: 'm_mv', type: 'rows', single: true, label: 'Before and after energy figures', help: 'Compare a baseline period with a reporting period of the same length. The driver is what makes energy vary, such as output or degree-days. The fixed share is the part of baseline energy that does not change with the driver.', fields: [
      Nr('b_e', 'Baseline period energy, kWh'), Nr('b_d', 'Baseline driver (for example units made)'), Nr('r_e', 'Reporting period energy, kWh'), Nr('r_d', 'Reporting driver, same unit'), Nr('fix', 'Fixed share of baseline energy, percent'),
      N('up', 'Energy added by unrelated changes, kWh'), N('down', 'Energy removed by unrelated changes, kWh'), N('price', 'Price per kWh (optional)'), S('kind', 'Energy is', [['elec', 'Electricity'], ['other', 'Another energy']])] }],
    run: function (a, ctx, inv) {
      var m = one(a, 'm_mv'); if (!m || !num(m.b_e) || !num(m.b_d) || m.b_d <= 0 || !num(m.r_e) || !num(m.r_d) || !num(m.fix) || m.fix > 100) return notEntered('before and after figures');
      var f = m.fix / 100, adjB = m.b_e * (f + (1 - f) * m.r_d / m.b_d), rn = m.r_e - (num(m.up) ? m.up : 0) + (num(m.down) ? m.down : 0), sav = adjB - rn;
      var b = [{ t: 'kv', rows: [['Baseline energy', fmt(m.b_e, 0) + ' kWh'], ['Baseline adjusted to reporting conditions', fmt(adjB, 0) + ' kWh'], ['Reporting energy after unrelated-change adjustments', fmt(rn, 0) + ' kWh'], ['Savings', fmt(sav, 0) + ' kWh (' + fmt(adjB > 0 ? sav / adjB * 100 : 0, 1) + '% of the adjusted baseline)']] }];
      b.push({ t: 'p', text: 'Method: adjusted baseline = baseline x (fixed share + variable share x reporting driver / baseline driver). Savings = adjusted baseline minus reporting energy (corrected for unrelated changes). This is a simple one-driver adjustment, in the spirit of whole-facility measurement. It assumes the variable part moves in proportion with the driver.' });
      var ef = m.kind === 'elec' && inv.elec && inv.elec.ok ? inv.elec.ef : null;
      if (ef != null) b.push({ t: 'p', text: 'Emissions avoided: ' + fmt(sav * ef / 1000, 1) + ' tCO2e at the grid factor of ' + fmt(ef, 3) + ' tCO2e per MWh.' }); else if (m.kind === 'elec') b.push({ t: 'note', text: 'Emissions avoided were not calculated: no grid factor is available.' });
      if (num(m.price)) b.push({ t: 'p', text: 'Money saved: ' + fmt(sav * m.price, 0) + ' at ' + fmt(m.price, 2) + ' per kWh.' });
      if (sav < 0) b.push({ t: 'note', text: 'The savings are negative: energy use rose against the adjusted baseline.' });
      b.push({ t: 'note', text: 'The standard (IPMVP) describes four options: A and B measure the affected equipment, C uses whole-facility meters, D uses calibrated simulation. The method here is closest to option C. A plan under the standard also states the boundary, the baseline period and the uncertainty. FriVis does not calculate uncertainty. Described from general knowledge; not checked against the current IPMVP text.' });
      return { blocks: b, kpis: [{ l: 'Verified savings', v: fmt(sav, 0), u: 'kWh' }], used: true };
    }
  });
  ref('m_mv', 'A check on whether an energy saving project really saved energy, after allowing for changes in output or weather.', 'Meter readings for the baseline and reporting periods; production records.', 'Use whole-year periods where you can, so seasons do not distort the result.');

  mod({
    id: 'pf', part: 'energy', stage: 'data', title: 'Power factor and maximum demand',
    qs: [{ id: 'e_pf', type: 'rows', single: true, label: 'Power factor and demand (optional)', help: 'From your electricity bill or meter. Power factor is how well the supply is used: 1 is perfect. FriVis works out the capacitor size needed to reach a target, and the apparent power freed.', fields: [
      Nr('kw', 'Average real power at the main incomer, kW'), Nr('pf1', 'Power factor now (0 to 1)'), Nr('pf2', 'Target power factor (0 to 1)'), N('cd', 'Contract demand, kVA'), N('md', 'Highest recorded demand, kVA'), N('dc', 'Demand charge per kVA per month')] }],
    run: function (a) {
      var p = one(a, 'e_pf'); if (!p || !num(p.kw) || !num(p.pf1) || !num(p.pf2) || p.pf1 <= 0 || p.pf1 > 1 || p.pf2 <= 0 || p.pf2 > 1) return notEntered('power factor');
      var kvar = p.kw * (Math.tan(Math.acos(p.pf1)) - Math.tan(Math.acos(p.pf2))), kva1 = p.kw / p.pf1, kva2 = p.kw / p.pf2, freed = kva1 - kva2, lossCut = (1 - Math.pow(p.pf1 / p.pf2, 2)) * 100;
      var kv = [['Apparent power now', fmt(kva1, 1) + ' kVA'], ['Apparent power at the target', fmt(kva2, 1) + ' kVA'], ['Apparent power freed', fmt(Math.max(0, freed), 1) + ' kVA']];
      if (kvar > 0) kv.push(['Capacitor size to reach the target', fmt(kvar, 1) + ' kVAr']); else kv.push(['Capacitor size', 'None: the power factor is already at or above the target']);
      if (kvar > 0) kv.push(['Cut in line losses (I squared R)', fmt(lossCut, 1) + '% for the same real load']);
      if (num(p.md) && num(p.cd) && p.cd > 0) kv.push(['Highest demand against contract demand', fmt(p.md / p.cd * 100, 0) + '%' + (p.md > p.cd ? ' (above contract demand: check penalties)' : '')]);
      var b = [{ t: 'kv', rows: kv }];
      if (num(p.dc) && freed > 0) b.push({ t: 'p', text: 'If your tariff bills demand on kVA and the maximum demand falls by the freed amount, the yearly demand charge falls by about ' + fmt(freed * p.dc * 12, 0) + '. Check how your tariff bills demand, and whether it rewards or penalises power factor, before you rely on this.' });
      b.push({ t: 'p', text: 'Method: required kVAr = kW x (tan of the angle at the present power factor minus tan at the target). kVA = kW divided by power factor.' });
      b.push({ t: 'note', text: 'Demand charges, power-factor penalties and incentives differ by utility and tariff, and FriVis holds no tariff data. Capacitors near large harmonic loads need filters; ask an electrical engineer.' });
      return { blocks: b, kpis: kvar > 0 ? [{ l: 'Capacitor to add', v: fmt(kvar, 0), u: 'kVAr' }] : [], used: true };
    }
  });
  ref('e_pf', 'How efficiently your site uses the electricity supply, and what capacitor would improve it.', 'Your electricity bill (power factor, contract demand, maximum demand) and a power analyser reading.', 'Skip this if your bill does not show power factor.');

  /* ======================= REGISTRY ======================= */
  var PARTS = {
    targets: 'Targets, cost curve, carbon price and roadmap',
    risk: 'Double materiality and climate risk register',
    env: 'Water, air, waste and compliance calendar',
    social: 'People, safety, CSR and supplier coverage',
    fin: 'Financed emissions (PCAF attribution)',
    product: 'Product carbon footprint',
    markets: 'Energy and carbon markets (PAT, carbon credits, savings verification)'
  };
  var PART_DESC = {
    targets: 'A target path, which projects cut the most per rupee, what an internal carbon price does to your investments, and a roadmap with owners.',
    risk: 'Score topics for impact and financial effect, and keep a scored climate risk register with a heat map.',
    env: 'Water in and out, stack emissions against your consent limits, waste by route, and a calendar of permit and filing dates.',
    social: 'Injury rates, workforce profile, the India CSR test and spend, and how many of your suppliers you have covered.',
    fin: 'For lenders and investors: financed emissions from the holdings you list, with data-quality scores.',
    product: 'Emissions per unit of one product, from its inputs and a share of your factory emissions.',
    markets: 'A rough position under PAT and the carbon credit scheme, and a check of whether a project really saved energy.'
  };
  function forPart(p) { return LIST.filter(function (m) { return m.part === p; }); }
  function run(a, ctx, inv, wantParts) {
    var out = [], ex = {};
    LIST.forEach(function (m) {
      if (wantParts.indexOf(m.part) < 0) return;
      var r;
      try { r = m.run(a, ctx, inv, ex); } catch (e) { r = { blocks: [{ t: 'note', text: 'This part could not be calculated: ' + e.message }], kpis: [], used: false }; }
      ex[m.id] = r; r.id = m.id; r.title = m.title; r.part = m.part; out.push(r);
    });
    return out;
  }
  return { LIST: LIST, PARTS: PARTS, PART_DESC: PART_DESC, NEW_PARTS: Object.keys(PARTS), REFS_ADD: REFS_ADD, forPart: forPart, run: run };
})();
if (typeof module !== 'undefined') module.exports = MODS;
