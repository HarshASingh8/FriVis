/* FriVis dashboard: an interactive view of the numbers behind the report. It adds no new calculation of its own:
   every figure comes from CALC.inventory and the report object. Charts are plain HTML and CSS so they scale, and
   every chart has a table view for readers who cannot use colour or a pointer. */
var DASH = (function () {
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, d) { return Number(n).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 2 : d }); }
  var AR = [['ar4', 'AR4 (2007)'], ['ar5', 'AR5 (2014)'], ['ar6', 'AR6 (2021)']];
  var CT = { done: 'Calculated', estimate: 'Calculated with estimates', gap: 'No data', notcalc: 'Not calculable yet', na: 'Not relevant' };
  var CT_ICON = { done: '●', estimate: '◐', gap: '○', notcalc: '✕', na: '–' };

  function init(st) { return st.dash || (st.dash = { ar: null, scope: 'all', sel: '', mo: 'kwh', s3: 0, cf: 'all', rf: 'all', tbl: false }); }

  function tile(label, value, sub, cls) {
    var small = /^[0-9.,\-% ]+$/.test(String(value)) ? '' : ' dtvs';
    return '<div class="dtile' + (cls ? ' ' + cls : '') + '"><div class="dtl">' + esc(label) + '</div><div class="dtv mono' + small + '">' + value + '</div>' + (sub ? '<div class="dts">' + esc(sub) + '</div>' : '') + '</div>';
  }
  function tipBox(id) { return '<div class="dtip" id="' + id + '" role="status" aria-live="polite">Hover, tap or focus a bar for details.</div>'; }
  function barRows(items, selKey, group) {
    var max = items.reduce(function (m, x) { return Math.max(m, x.v); }, 0) || 1;
    return '<div class="dbars">' + items.map(function (it) {
      var w = it.v > 0 ? Math.max(1.5, it.v / max * 100) : 0;
      return '<button type="button" class="dbar' + (selKey === it.key ? ' on' : '') + '" data-dsel="' + group + '|' + esc(it.key) + '" data-tip="' + esc(it.tip) + '"><span class="dl">' + esc(it.label) + '</span><span class="dtrack"><i style="width:' + w + '%;background:' + it.color + '"></i></span><span class="dv mono">' + esc(it.val) + '</span></button>';
    }).join('') + '</div>';
  }
  function tbl(head, rows, show) {
    if (!show) return '';
    return '<div class="tblwrap"><table class="dtbl"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function seg(cls, label, active, attr) { return '<button type="button" class="seg' + (active ? ' on' : '') + '" ' + attr + ' aria-pressed="' + (active ? 'true' : 'false') + '">' + esc(label) + '</button>'; }

  function html(a, rep, st, ctx) {
    var d = init(st), C = ctx.CALC, F = ctx.FLOW, ECMX = ctx.ECM;
    var ar = d.ar || a.r_ar || 'ar6';
    var cx = { DATA: ctx.DATA, convert: ctx.convert, FACTORS: ctx.FACTORS, plantKwh: ctx.PLANT ? ctx.PLANT.plantKwh : null, plantFuel: ctx.PLANT ? ctx.PLANT.plantFuel : [] };
    function invFor(x) { return C.inventory(Object.assign({}, a, { r_ar: x }), cx); }
    var inv = invFor(ar), f = inv.fuels, r = inv.refrig, e = inv.elec, au = inv.audit;
    var parts = rep.parts || [];
    var s1known = f.rows.length > 0 || r.rows.length > 0 || a.d_fuels_have === 'nofuel';
    var h = '<div class="dash">';

    /* controls */
    h += '<div class="card dctl"><div class="row"><label class="small" for="d-ar"><strong>Warming potentials (GWP basis)</strong></label><select id="d-ar" data-dash="ar">' + AR.map(function (x) { return '<option value="' + x[0] + '"' + (ar === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'
      + '<label class="small dchk"><input type="checkbox" data-dash="tbl"' + (d.tbl ? ' checked' : '') + '> Show data tables</label></div>'
      + '<p class="tiny muted">Changing the basis recalculates every emission figure below. The report you download uses the basis you chose in the wizard (' + esc(AR.filter(function (x) { return x[0] === (a.r_ar || 'ar6'); })[0][1]) + ').</p></div>';

    /* headline tiles */
    var tiles = '';
    tiles += tile('Scope 1', s1known ? fmt(inv.scope1, 1) : 'Not calculated', s1known ? 'tCO2e from fuel and gases' + (f.fromPlant ? ' (fuel from the plant map: an estimate)' : '') : 'Add fuel or refrigerant data');
    tiles += tile('Scope 2, location-based', e.ok ? fmt(inv.scope2loc, 1) : 'Not calculated', e.ok ? 'tCO2e from electricity bought' + (e.screening ? ' (estimated from the plant map, not billed)' : '') + (e.screeningEf ? ' (screening grid factor)' : '') : (e.reason || 'Add electricity data'));
    if (e.ok && a.r_re_buy === 'Yes') tiles += tile('Scope 2, market-based', fmt(inv.scope2mkt, 1), 'tCO2e after your instruments');
    if (s1known && e.ok) tiles += tile('Scope 1 + 2', fmt(inv.scope1 + inv.scope2loc, 1), 'tCO2e, location-based', 'strong');
    if (parts.indexOf('scope3') >= 0) tiles += tile('Scope 3 quantified', fmt(inv.s3.total, 1), inv.s3.quantified + ' of 15 categories (a floor, not the whole chain)');
    if (inv.intensity != null) tiles += tile('Emissions intensity', fmt(inv.intensity, 3), 'tCO2e per ' + (a.d_prod_unit || 'unit of output'));
    if (inv.energy.totalGJ > 0) tiles += tile('Energy used', fmt(inv.energy.totalGJ, 0), 'GJ' + (inv.sec != null ? '; ' + fmt(inv.sec, 4) + ' GJ per ' + (a.d_prod_unit || 'unit') : ''));
    tiles += tile('Inputs quantified', rep.reach + '%', (rep.tally.done + rep.tally.estimate) + ' of ' + (rep.tally.done + rep.tally.estimate + rep.tally.gap + rep.tally.notcalc) + ' relevant components');
    tiles += tile('Assumptions', String(rep.assumptions.length), 'listed below');
    h += '<div class="dtiles">' + tiles + '</div>';
    if (f.issues.length) h += '<div class="msg">' + f.issues.map(esc).join(' ') + '</div>';

    /* emissions by source */
    var items = [];
    f.rows.forEach(function (x, i) { if (x.ok) items.push({ key: 'f' + i, scope: 1, label: x.fuel + (x.use === 'mobile' ? ' (vehicles)' : ''), v: x.co2e, color: 'var(--s1)', det: x }); });
    if (r.rows.length) items.push({ key: 'ref', scope: 1, label: 'Refrigerants and other gases', v: r.total, color: 'var(--s1)', det: 'ref' });
    if (e.ok) items.push({ key: 'el', scope: 2, label: 'Electricity bought (location-based)', v: e.loc, color: 'var(--s2)', det: 'el' });
    var shown = items.filter(function (x) { return d.scope === 'all' || String(x.scope) === d.scope; }).sort(function (p, q) { return q.v - p.v; });
    var tot = shown.reduce(function (s, x) { return s + x.v; }, 0);
    shown.forEach(function (x) { x.val = fmt(x.v, 1) + ' t' + (tot > 0 ? ' (' + fmt(x.v / tot * 100, 0) + '%)' : ''); x.tip = x.label + ': ' + fmt(x.v, 2) + ' tCO2e, Scope ' + x.scope + (tot > 0 ? ', ' + fmt(x.v / tot * 100, 1) + '% of what is shown' : '') + '. Click for the working.'; });
    h += '<section class="card dchart"><h3>Emissions by source</h3><div class="row dseg">' + seg('', 'All', d.scope === 'all', 'data-dscope="all"') + seg('', 'Scope 1', d.scope === '1', 'data-dscope="1"') + seg('', 'Scope 2', d.scope === '2', 'data-dscope="2"') + '</div>';
    if (shown.length) {
      h += '<div class="dleg"><span><i class="sw" style="background:var(--s1)"></i>Scope 1</span><span><i class="sw" style="background:var(--s2)"></i>Scope 2</span></div>';
      h += tipBox('dtip-emis') + barRows(shown, d.sel, 'emis');
      var sel = shown.filter(function (x) { return x.key === d.sel; })[0];
      if (sel) {
        var dd = sel.det, dt = '';
        if (dd === 'el') dt = fmt(e.mwh, 1) + ' MWh at ' + fmt(e.ef, 4) + ' tCO2e per MWh (' + esc(e.efLabel || '') + '). Source: ' + esc(e.efSrc || 'not given') + '.' + (a.r_re_buy === 'Yes' ? ' Market-based figure: ' + fmt(inv.scope2mkt, 1) + ' tCO2e.' : '');
        else if (dd === 'ref') dt = r.rows.map(function (x) { return esc(x.label) + ': ' + fmt(x.kg, 2) + ' kg lost, ' + fmt(x.t, 3) + ' tCO2e'; }).join('; ');
        else dt = fmt(dd.qty, 2) + ' ' + esc(dd.unit) + ' (' + esc(dd.basis || 'quantity entered') + '); energy ' + fmt(dd.gj, 1) + ' GJ; CO2 ' + fmt(dd.co2, 3) + ' t' + (dd.ch4e != null ? '; methane ' + fmt(dd.ch4e, 3) + ' tCO2e; nitrous oxide ' + fmt(dd.n2oe, 3) + ' tCO2e' : '') + (dd.bio ? '; biogenic CO2 ' + fmt(dd.bio, 3) + ' t, reported separately' : '') + '.';
        h += '<div class="dsel"><strong>' + esc(sel.label) + '</strong><br><span class="small">' + dt + '</span></div>';
      }
      h += tbl(['Source', 'Scope', 'tCO2e'], shown.map(function (x) { return [x.label, String(x.scope), fmt(x.v, 3)]; }), d.tbl);
    } else h += '<p class="small muted" style="margin-top:10px">Nothing to show for this filter yet. Add data in the Data step.</p>';
    if (s1known) {
      var cmp = AR.map(function (x) { var iv = invFor(x[0]); return [x[1], iv.scope1, iv.fuels.issues.length > 0]; });
      h += '<p class="small" style="margin-top:12px"><strong>Scope 1 under each basis:</strong> ' + cmp.map(function (c) { return esc(c[0]) + ' ' + fmt(c[1], 1) + ' t' + (c[2] ? ' (some gases unavailable)' : ''); }).join('; ') + '.</p>';
    }
    h += '</section>';

    /* energy mix */
    var en = [];
    f.rows.forEach(function (x) { if (x.gj > 0) en.push({ key: 'e' + en.length, label: x.fuel, v: x.gj }); });
    if (e.ok) en.push({ key: 'ee', label: 'Electricity bought', v: e.mwh * 3.6 });
    if (en.length) {
      var et = en.reduce(function (s, x) { return s + x.v; }, 0);
      en.sort(function (p, q) { return q.v - p.v; }).forEach(function (x) { x.color = 'var(--bar)'; x.val = fmt(x.v, 0) + ' GJ (' + fmt(x.v / et * 100, 0) + '%)'; x.tip = x.label + ': ' + fmt(x.v, 1) + ' GJ, ' + fmt(x.v / et * 100, 1) + '% of energy used.'; });
      h += '<section class="card dchart"><h3>Energy mix</h3>' + tipBox('dtip-en') + barRows(en, '', 'en') + '<p class="tiny muted">Fuel energy uses US EPA heat content. Electricity is counted at 3.6 GJ per MWh at the meter.</p>' + tbl(['Source', 'GJ', 'Share'], en.map(function (x) { return [x.label, fmt(x.v, 1), fmt(x.v / et * 100, 1) + '%']; }), d.tbl) + '</section>';
    }

    /* monthly electricity */
    if (au.n) {
      var cost = d.mo === 'cost', mx = 0;
      au.months.forEach(function (x) { var v = cost ? x.cost : x.kwh; if (v != null && v > mx) mx = v; });
      h += '<section class="card dchart"><h3>Electricity by month</h3><div class="row dseg">' + seg('', 'kWh', !cost, 'data-dmo="kwh"') + seg('', 'Cost', cost, 'data-dmo="cost"') + '</div>' + tipBox('dtip-mo') + '<div class="dcols" role="list">'
        + au.months.map(function (x) {
          var v = cost ? x.cost : x.kwh, hh = v != null && mx > 0 ? Math.max(2, v / mx * 100) : 0;
          var tip = x.m + ': ' + (v == null ? 'no data' : fmt(v, 0) + (cost ? (a.r_en_currency ? ' ' + a.r_en_currency : '') : ' kWh')) + (x.kwh && x.cost != null ? '; ' + fmt(x.cost / x.kwh, 2) + ' per kWh' : '');
          return '<button type="button" class="dcol" role="listitem" data-tip="' + esc(tip) + '"><span class="dcv tiny mono">' + (v == null ? '' : fmt(v, 0)) + '</span><span class="dctr"><i style="height:' + hh + '%"></i></span><span class="dcl tiny">' + esc(x.m) + '</span></button>';
        }).join('') + '</div>'
        + '<p class="small">' + au.n + ' of 12 months entered' + (au.peak ? '. Highest ' + esc(au.peak.m) + ' (' + fmt(au.peak.kwh, 0) + ' kWh), lowest ' + esc(au.low.m) + ' (' + fmt(au.low.kwh, 0) + ' kWh)' : '') + (au.avgTariff != null ? '. Average price ' + fmt(au.avgTariff, 2) + ' per kWh' : '') + '.</p>'
        + tbl(['Month', 'kWh', 'Cost'], au.months.map(function (x) { return [x.m, x.kwh == null ? 'no data' : fmt(x.kwh, 0), x.cost == null ? 'no data' : fmt(x.cost, 0)]; }), d.tbl) + '</section>';
    } else if (parts.indexOf('energy') >= 0) {
      h += '<section class="card"><h3>Electricity by month</h3><p class="small muted">No monthly bills were entered. Add them in the Data step to see the seasonal pattern.</p></section>';
    }

    /* energy conservation measures */
    if (parts.indexOf('energy') >= 0) {
      var sug = ECMX.suggest(a), ms = au.measures.slice().sort(function (p, q) { return (p.payback == null ? 1e9 : p.payback) - (q.payback == null ? 1e9 : q.payback); });
      h += '<section class="card dchart"><h3>Energy conservation measures</h3>';
      if (ms.length) {
        var items2 = ms.map(function (m, i) { return { key: 'm' + i, label: m.name, v: m.payback == null ? 0 : m.payback, color: 'var(--bar)', val: m.payback == null ? 'no payback' : fmt(m.payback, 1) + ' yrs', tip: m.name + ': cost ' + fmt(m.invest, 0) + ', saves ' + fmt(m.saving, 0) + ' a year (' + fmt(m.kwh, 0) + ' kWh), payback ' + (m.payback == null ? 'none' : fmt(m.payback, 2) + ' years') + ', net present value ' + fmt(m.npv, 0) + ', rate of return ' + (m.irr == null ? 'not defined' : fmt(m.irr * 100, 1) + '%') + (m.tco2 != null ? ', ' + fmt(m.tco2, 2) + ' tCO2e saved a year' : '') + '.' }; });
        h += '<p class="small muted">Payback in years, shortest first. Savings are from the numbers you entered.</p>' + tipBox('dtip-ecm') + barRows(items2, '', 'ecm');
        var sv = ms.reduce(function (s, m) { return s + m.saving; }, 0), ks = ms.reduce(function (s, m) { return s + m.kwh; }, 0), ts = ms.reduce(function (s, m) { return s + (m.tco2 || 0); }, 0);
        h += '<p class="small">Together: ' + fmt(ks, 0) + ' kWh and ' + fmt(sv, 0) + (a.r_en_currency ? ' ' + esc(a.r_en_currency) : '') + ' a year; ' + fmt(ts, 2) + ' tCO2e a year where a factor was available. Savings of different measures can overlap, so do not add them without checking.</p>';
        h += tbl(['Measure', 'Cost', 'Saving a year', 'Payback (yrs)', 'NPV', 'IRR'], ms.map(function (m) { return [m.name, fmt(m.invest, 0), fmt(m.saving, 0), m.payback == null ? '-' : fmt(m.payback, 2), fmt(m.npv, 0), m.irr == null ? '-' : fmt(m.irr * 100, 1) + '%']; }), d.tbl);
      } else h += '<p class="small muted">No measure has been sized yet, so there is no saving to show.</p>';
      h += '<p class="small" style="margin-top:10px">' + sug.length + ' measures apply to your equipment and industry. The full list, with what to measure to size each, is in the report. <button type="button" class="link" data-jump="data|e_ecm">Size measures</button></p></section>';
    }

    /* scope 3 */
    if (parts.indexOf('scope3') >= 0) {
      h += '<section class="card dchart"><h3>Scope 3: the 15 categories</h3><div class="s3grid">' + inv.s3.cats.map(function (c, i) {
        var lab = c.status === 'estimated' ? 'Estimated' : c.status === 'reported' ? 'Your figures' : c.status === 'na' ? 'Not relevant' : c.avail === '' ? 'Not answered' : 'Not quantified';
        var cls = c.status === 'estimated' || c.status === 'reported' ? 'ok' : c.status === 'na' ? 'na' : 'gap';
        var ic = cls === 'ok' ? '●' : cls === 'na' ? '–' : '○';
        return '<button type="button" class="s3t ' + cls + (d.s3 === c.n ? ' on' : '') + '" data-ds3="' + c.n + '" aria-pressed="' + (d.s3 === c.n ? 'true' : 'false') + '"><span class="n">' + c.n + '</span><span class="nm">' + esc(c.name) + '</span><span class="stt">' + ic + ' ' + lab + (cls === 'ok' ? ': ' + fmt(c.t, 1) + ' t' : '') + '</span></button>';
      }).join('') + '</div>';
      var cs = inv.s3.cats.filter(function (c) { return c.n === d.s3; })[0];
      if (cs) {
        h += '<div class="dsel"><strong>Category ' + cs.n + ': ' + esc(cs.name) + '</strong><br><span class="small">' + (cs.method ? esc(cs.method) + ' ' : '') + '<br><strong>What to submit:</strong> ' + esc(cs.submit) + '</span></div>';
      } else h += '<p class="small muted" style="margin-top:8px">Select a category to see the method and what to submit.</p>';
      h += '<p class="small">Quantified so far: ' + fmt(inv.s3.total, 1) + ' tCO2e across ' + inv.s3.quantified + ' of 15. This is a floor, not the whole value chain.</p>' + tbl(['No.', 'Category', 'Status', 'tCO2e'], inv.s3.cats.map(function (c) { return [String(c.n), c.name, c.status, c.status === 'estimated' || c.status === 'reported' ? fmt(c.t, 2) : '-']; }), d.tbl) + '</section>';
    }

    /* completeness */
    var scopes = []; rep.comps.forEach(function (c) { if (scopes.indexOf(c.scope) < 0) scopes.push(c.scope); });
    if (rep.comps.length) {
      h += '<section class="card dchart"><h3>How complete are the inputs?</h3><div class="dleg">' + ['done', 'estimate', 'gap', 'notcalc', 'na'].map(function (k) { return '<span><i class="sw sw-' + k + '"></i>' + CT[k] + '</span>'; }).join('') + '</div>';
      scopes.forEach(function (sc) {
        var cs2 = rep.comps.filter(function (c) { return c.scope === sc; });
        var cnt = { done: 0, estimate: 0, gap: 0, notcalc: 0, na: 0 }; cs2.forEach(function (c) { cnt[c.st]++; });
        h += '<div class="dstk"><span class="dl">' + esc(sc) + '</span><span class="dstrack">' + ['done', 'estimate', 'gap', 'notcalc', 'na'].filter(function (k) { return cnt[k] > 0; }).map(function (k) { return '<i class="sg-' + k + '" style="flex:' + cnt[k] + '" data-tip="' + esc(sc + ': ' + cnt[k] + ' ' + CT[k].toLowerCase()) + '"></i>'; }).join('') + '</span><span class="dv mono">' + cs2.length + '</span></div>';
      });
      h += tipBox('dtip-cmp').replace('Hover, tap or focus a bar for details.', 'Hover a segment for the count.');
      h += '<div class="row dseg">' + [['all', 'All']].concat(['gap', 'notcalc', 'estimate', 'done', 'na'].map(function (k) { return [k, CT[k]]; })).map(function (x) { return seg('', x[1], d.cf === x[0], 'data-dcf="' + x[0] + '"'); }).join('') + '</div>';
      var lst = rep.comps.filter(function (c) { return d.cf === 'all' || c.st === d.cf; });
      h += '<ul class="dlist">' + lst.map(function (c) { return '<li><span class="ci">' + CT_ICON[c.st] + '</span> <strong>' + esc(c.scope) + ':</strong> ' + esc(c.item) + ' <span class="muted">(' + esc(CT[c.st]) + ')</span>' + ((c.st === 'gap' || c.st === 'notcalc') && c.submit ? '<div class="small muted">Submit: ' + esc(c.submit) + '</div>' : '') + '</li>'; }).join('') + (lst.length ? '' : '<li class="muted">None.</li>') + '</ul>';
      h += '<p class="tiny muted">The percentage counts components, not tonnes. A missing component can be small or large.</p></section>';
    }

    /* more insights: results of the extra parts (targets, risk, water, people, finance and so on) */
    var MX = ctx.MODS || (typeof MODS !== 'undefined' ? MODS : null), mres = [];
    if (MX) { try { mres = MX.run(a, { FACTORS: ctx.FACTORS, now: ctx.now }, inv, parts).filter(function (x) { return x.used && ((x.kpis && x.kpis.length) || (x.bars && x.bars.rows && x.bars.rows.length)); }); } catch (er) { mres = []; } }
    if (mres.length) {
      h += '<section class="card dchart"><h3>More insights</h3><p class="small muted">Figures from the extra parts you chose. Each one uses only what you entered in the More data step.</p>';
      mres.forEach(function (x, ix) {
        h += '<div class="dmod"><h4>' + esc(x.title) + '</h4>';
        if (x.kpis && x.kpis.length) h += '<div class="dtiles">' + x.kpis.map(function (k) { return tile(k.l, esc(k.v), k.u || ''); }).join('') + '</div>';
        if (x.bars && x.bars.rows && x.bars.rows.length) {
          var its = x.bars.rows.map(function (rw, i) { var v = Number(rw[1]) || 0; return { key: 'x' + ix + '_' + i, label: String(rw[0]), v: Math.max(0, v), color: 'var(--bar)', val: fmt(v, 1) + (x.bars.unit ? ' ' + x.bars.unit : ''), tip: rw[0] + ': ' + fmt(v, 2) + (x.bars.unit ? ' ' + x.bars.unit : '') }; });
          h += '<p class="small"><strong>' + esc(x.bars.title || '') + '</strong></p>' + barRows(its, '', 'mod') + tipBox('dtip-m' + ix);
          h += tbl(['Item', 'Value'], x.bars.rows.map(function (rw) { return [String(rw[0]), fmt(Number(rw[1]) || 0, 2)]; }), d.tbl);
        }
        h += '</div>';
      });
      h += '</section>';
    }

    /* rules */
    if (rep.findings.length) {
      var STL = F.ST, order = ['applies', 'soon', 'likely', 'check', 'voluntary', 'not'], have = order.filter(function (k) { return rep.findings.some(function (x) { return x.st === k; }); });
      h += '<section class="card dchart"><h3>Which rules apply</h3><div class="row dseg">' + seg('', 'All', d.rf === 'all', 'data-drf="all"') + have.map(function (k) { return seg('', STL[k], d.rf === k, 'data-drf="' + k + '"'); }).join('') + '</div><ul class="dlist">'
        + rep.findings.filter(function (x) { return d.rf === 'all' || x.st === d.rf; }).map(function (x) { return '<li><span class="chip st-' + esc(x.st) + '">' + esc(STL[x.st]) + '</span> <strong>' + esc(x.title) + '</strong><div class="small muted">' + esc(x.why) + '</div></li>'; }).join('') + '</ul></section>';
    }

    /* assumptions */
    h += '<details class="card"><summary><strong>Assumptions register (' + rep.assumptions.length + ')</strong></summary>' + (rep.assumptions.length ? '<ul class="dlist">' + rep.assumptions.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<p class="small">None beyond the standard methods.</p>') + '</details>';
    h += '<p class="tiny muted">This dashboard is a view of your own inputs and the sourced factors. Nothing here has been reviewed, approved or assured.</p></div>';
    return h;
  }

  /* event handling is done by the page: handle(el, st) returns true when the state changed */
  function handle(el, st) {
    var d = init(st), s = el.dataset;
    if (s.dscope) { d.scope = s.dscope; d.sel = ''; return true; }
    if (s.dmo) { d.mo = s.dmo; return true; }
    if (s.ds3) { var n = parseInt(s.ds3, 10); d.s3 = d.s3 === n ? 0 : n; return true; }
    if (s.dcf) { d.cf = s.dcf; return true; }
    if (s.drf) { d.rf = s.drf; return true; }
    if (s.dsel) { var p = s.dsel.split('|'); if (p[0] === 'emis') { d.sel = d.sel === p[1] ? '' : p[1]; return true; } return false; }
    return false;
  }
  function change(el, st) {
    var d = init(st);
    if (el.dataset.dash === 'ar') { d.ar = el.value; d.sel = ''; return true; }
    if (el.dataset.dash === 'tbl') { d.tbl = el.checked; return true; }
    return false;
  }
  return { html: html, handle: handle, change: change };
})();
if (typeof module !== 'undefined') module.exports = DASH;
