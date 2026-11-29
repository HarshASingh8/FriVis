/* FriVis bill reading.
   Three ways in: a photo read by Claude (done in the page), pasted bill text, or a CSV of monthly figures.
   Each way returns what it found WITH the line it came from, so the person can check it against the bill. Nothing is used until confirmed.
   Plain pattern matching: it never guesses a value that is not printed. */
var BILLS = (function () {
  'use strict';
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MONN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function toNum(t) {
    if (t == null) return null; var s = String(t).replace(/[^\d.,\-]/g, '');
    if (!/\d/.test(s)) return null;
    if (/,\d{1,2}$/.test(s) && s.indexOf('.') < 0 && s.split(',').length === 2) s = s.replace(',', '.');   // 12,5 -> 12.5
    s = s.replace(/,/g, '');
    var n = parseFloat(s); return isFinite(n) ? n : null;
  }
  var NUM = '(-?\\d[\\d,]*(?:\\.\\d+)?)';
  function after(line, re, unit) { var m = re.exec(line); if (!m) return null; var rest = line.slice(m.index + m[0].length); var m2 = new RegExp(NUM + (unit ? '\\s*' + unit : '')).exec(rest); return m2 ? { v: toNum(m2[1]), at: m.index } : null; }

  /* ---------- dates ---------- */
  function monthIdx(t) { var m = /([a-z]{3})/i.exec(t || ''); if (!m) return -1; return MON.indexOf(m[1].toLowerCase()); }
  function parseDate(t) {
    t = String(t || '').trim(); var m;
    if ((m = /(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(t))) return mk(+m[1], +m[2], +m[3]);
    if ((m = /(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{2,4})/.exec(t))) { var y = +m[3]; if (y < 100) y += 2000; return mk(y, +m[2], +m[1]); }
    if ((m = /(\d{1,2})[-\/. ]([A-Za-z]{3})[a-z]*[-\/. ,]*(\d{2,4})/.exec(t))) { var i = monthIdx(m[2]); if (i < 0) return null; var y2 = +m[3]; if (y2 < 100) y2 += 2000; return mk(y2, i + 1, +m[1]); }
    return null;
  }
  function mk(y, mo, d) { if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null; return { y: y, m: mo - 1, d: d, iso: y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2), t: Date.UTC(y, mo - 1, d) }; }
  var DATE_RE = '(\\d{1,4}[-\\/. ]\\d{1,2}[-\\/. ]\\d{2,4}|\\d{1,2}[-\\/. ][A-Za-z]{3}[a-z]*[-\\/. ,]*\\d{2,4})';
  function findPeriod(text) {
    var re = new RegExp('(?:bill(?:ing)?\\s*period|period|from)[^\\n\\d]{0,20}' + DATE_RE + '\\s*(?:to|till|-|–|—|upto|up to)\\s*' + DATE_RE, 'i'), m = re.exec(text);
    if (!m) { var re2 = new RegExp(DATE_RE + '\\s*(?:to|till|–|—|upto|up to)\\s*' + DATE_RE, 'i'); m = re2.exec(text); }
    if (!m) return null; var a = parseDate(m[1]), b = parseDate(m[2]); if (!a || !b || b.t < a.t) return null;
    return { start: a, end: b, days: Math.round((b.t - a.t) / 864e5) + 1, raw: m[0].replace(/\s+/g, ' ').trim() };
  }

  /* ---------- text of one bill ---------- */
  var RULES = [
    { k: 'kwh', label: 'Electricity used (kWh)', unit: 'kwh', re: [/units?\s*consumed[^\n]*?\(?\s*kwh/i, /energy\s*consumption[^\n]*?kwh/i, /consumption\s*\(?kwh\)?/i, /\bkwh\b\s*(?:units?|consumption|consumed)?\s*[:=]/i, /total\s*units?/i, /units?\s*consumed/i, /\bkwh\b/i], not: /kvah|kvarh|per\s*kwh|\/\s*kwh|rate|tariff|charges?\s*\(?rs/i },
    { k: 'kvah', label: 'Apparent energy (kVAh)', re: [/\bkvah\b[^\n]*?(?:consumption|units?|consumed)/i, /(?:consumption|units?|consumed)[^\n]*?\bkvah\b/i, /\bkvah\b/i], not: /per\s*kvah|\/\s*kvah|rate|tariff/i },
    { k: 'md', label: 'Highest demand recorded (kVA)', re: [/(?:recorded|maximum|max\.?|billing|actual)\s*(?:md|demand)/i, /\bmd\b\s*(?:recorded|reading|kva)?/i], not: /contract|sanction|charges?\s*\(?rs|rate/i, unit: 'k?va?' },
    { k: 'cd', label: 'Contract demand (kVA)', re: [/contract(?:ed)?\s*(?:demand|md|load)/i, /sanctioned\s*(?:load|demand)/i], not: /charges?\s*\(?rs|rate/i, unit: 'k?va?' },
    { k: 'pf', label: 'Power factor', re: [/power\s*factor/i, /\bp\.?\s?f\.?\b/i], not: /penalty|surcharge|rebate|incentive|charges?\s*\(?rs/i },
    { k: 'amount', label: 'Total amount payable', re: [/(?:total|net|gross)\s*(?:amount\s*)?(?:payable|due)/i, /amount\s*payable/i, /bill\s*amount/i, /total\s*bill/i, /net\s*payable/i, /amount\s*due/i], not: /after\s*due|late|rebate|prompt/i },
    { k: 'energyCharge', label: 'Energy charges', re: [/energy\s*charges?/i], not: /fuel|adjust/i },
    { k: 'demandCharge', label: 'Demand charges', re: [/demand\s*charges?/i, /fixed\s*charges?/i], not: /rate/i },
    { k: 'pfAdj', label: 'Power factor penalty or incentive', re: [/(?:pf|power\s*factor)\s*(?:penalty|surcharge|rebate|incentive)/i, /(?:penalty|incentive)\s*for\s*(?:pf|power\s*factor)/i] }
  ];
  function scanLines(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), found = {}, notes = [];
    RULES.forEach(function (r) {
      for (var i = 0; i < lines.length && !found[r.k]; i++) {
        var ln = lines[i];
        if (r.not && r.not.test(ln)) continue;
        for (var j = 0; j < r.re.length; j++) {
          var m = r.re[j].exec(ln); if (!m) continue;
          if (r.k === 'kwh' && /kvah|kvarh/i.test(ln.slice(Math.max(0, m.index - 6), m.index + m[0].length + 6)) && !/\bkwh\b/i.test(ln)) continue;
          var rest = ln.slice(m.index + m[0].length), mm = new RegExp(NUM).exec(rest.replace(/^[^\d\-]*?(?=\d|-\d)/, function (x) { return x; }));
          var v = mm ? toNum(mm[1]) : null;
          if (v == null && lines[i + 1]) { var m3 = new RegExp('^\\s*[^\\d\\-A-Za-z]*' + NUM).exec(lines[i + 1]); if (m3) v = toNum(m3[1]); }
          if (v == null) continue;
          found[r.k] = { v: v, line: ln.trim().slice(0, 140) }; break;
        }
      }
    });
    return { found: found, notes: notes };
  }
  function parseText(text) {
    var t = String(text || ''); if (t.trim().length < 8) return { ok: false, fields: {}, found: [], notes: ['Paste the text of the bill first.'] };
    var s = scanLines(t), f = s.found, out = { ok: false, fields: {}, found: [], notes: [], period: null };
    function put(k, v, line, label) { out.fields[k] = v; out.found.push({ k: k, label: label, v: v, line: line }); }
    RULES.forEach(function (r) { if (f[r.k]) put(r.k, f[r.k].v, f[r.k].line, r.label); });
    if (out.fields.pf != null) { var p = out.fields.pf; if (p > 1 && p <= 100) { out.fields.pf = Math.round(p) / 100; out.found.filter(function (x) { return x.k === 'pf'; })[0].v = out.fields.pf; out.notes.push('The power factor was printed as a percentage; it is shown here as a fraction.'); } else if (p > 1 || p <= 0) { delete out.fields.pf; out.found = out.found.filter(function (x) { return x.k !== 'pf'; }); out.notes.push('The power factor found (' + p + ') is not between 0 and 1, so it was left out.'); } }
    var per = findPeriod(t); if (per) { out.period = per; out.found.push({ k: 'period', label: 'Billing period', v: per.start.iso + ' to ' + per.end.iso + ' (' + per.days + ' days)', line: per.raw.slice(0, 140) }); }
    if (/kvah/i.test(t) && !/\bkwh\b/i.test(t)) out.notes.push('This bill shows kVAh but no kWh. Enter the kWh by hand or choose the kVAh number deliberately.');
    out.ok = out.fields.kwh != null || out.fields.amount != null || out.fields.kvah != null;
    if (!out.ok) out.notes.push('No electricity quantity or amount could be found in that text. Check that you pasted the bill, or type the figures.');
    return out;
  }
  /* diesel or other fuel invoice */
  function parseFuelText(text) {
    var t = String(text || ''), lines = t.replace(/\r/g, '').split('\n'), out = { ok: false, fields: {}, found: [], notes: [] };
    function grab(k, label, res) { for (var i = 0; i < lines.length; i++) for (var j = 0; j < res.length; j++) { var a = after(lines[i], res[j]); if (a && a.v != null) { out.fields[k] = a.v; out.found.push({ k: k, label: label, v: a.v, line: lines[i].trim().slice(0, 140) }); return; } } }
    grab('litres', 'Quantity (litres)', [/(?:quantity|qty|volume)[^\n\d]{0,16}(?:\(?\s*(?:l|ltr|ltrs|litres?|liters?)\)?)?/i, /\b(?:litres?|liters?|ltrs?)\b\s*[:=]?/i]);
    grab('rate', 'Rate per litre', [/(?:rate|price)\s*(?:per|\/)\s*(?:l|ltr|litre|liter)/i, /rate[^\n\d]{0,10}/i]);
    grab('amount', 'Amount', [/(?:total|net|invoice)\s*(?:amount|value)/i, /amount\s*payable/i, /grand\s*total/i, /\bamount\b/i]);
    var d = new RegExp('(?:date|dated|invoice\\s*date)[^\\n\\d]{0,10}' + DATE_RE, 'i').exec(t); if (d) { var dt = parseDate(d[1]); if (dt) { out.date = dt; out.found.push({ k: 'date', label: 'Invoice date', v: dt.iso, line: d[0].trim().slice(0, 140) }); } }
    out.ok = out.fields.litres != null || out.fields.amount != null;
    if (!out.ok) out.notes.push('No quantity or amount could be found in that text.');
    if (out.fields.litres != null && out.fields.rate != null && out.fields.amount != null && Math.abs(out.fields.litres * out.fields.rate - out.fields.amount) / out.fields.amount > 0.12) out.notes.push('Quantity times rate does not match the amount (they differ by more than 12%, taxes aside). Check the three figures.');
    return out;
  }

  /* ---------- CSV of monthly figures ---------- */
  function splitCsv(line) { var out = [], cur = '', q = false; for (var i = 0; i < line.length; i++) { var c = line[i]; if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',' || c === '\t' || c === ';') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(function (x) { return x.trim(); }); }
  var HEAD = { month: /^(month|period|bill\s*month|billing\s*month|date)/i, kwh: /(kwh|units?|consumption)(?!.*kvah)/i, kvah: /kvah/i, md: /(md|max.*demand|demand.*kva|recorded)/i, pf: /(pf|power\s*factor)/i, cost: /(amount|cost|bill|payable|rs|inr|₹)/i, litres: /(litre|ltr|diesel|dg)/i };
  function parseCsv(text, fyMonths) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); });
    if (lines.length < 2) return { ok: false, rows: [], warnings: ['The file needs a header row and at least one month.'] };
    var head = splitCsv(lines[0]), map = {}, warnings = [];
    head.forEach(function (h, i) { Object.keys(HEAD).forEach(function (k) { if (map[k] == null && HEAD[k].test(h) && !(k === 'kwh' && /kvah/i.test(h)) && !(k === 'cost' && map.kwh === i)) map[k] = i; }); });
    if (map.month == null) { map.month = 0; warnings.push('No month column was named, so the first column was used for the month.'); }
    if (map.kwh == null && map.cost == null && map.litres == null) return { ok: false, rows: [], warnings: ['No column for kWh, amount or litres was recognised. Name the headers, for example Month, kWh, kVAh, MD, PF, Amount.'] };
    var rows = [], seen = {};
    for (var i = 1; i < lines.length; i++) {
      var c = splitCsv(lines[i]), mc = c[map.month] || '', mi = -1, d = parseDate(mc);
      if (d) mi = d.m; else mi = monthIdx(mc);
      var r = { line: i + 1, month: mi, monthText: mc, kwh: map.kwh != null ? toNum(c[map.kwh]) : null, kvah: map.kvah != null ? toNum(c[map.kvah]) : null, md: map.md != null ? toNum(c[map.md]) : null, pf: map.pf != null ? toNum(c[map.pf]) : null, cost: map.cost != null ? toNum(c[map.cost]) : null, litres: map.litres != null ? toNum(c[map.litres]) : null };
      if (r.pf != null && r.pf > 1 && r.pf <= 100) r.pf = r.pf / 100;
      if (r.pf != null && (r.pf <= 0 || r.pf > 1)) { r.pf = null; warnings.push('Row ' + r.line + ': the power factor is not between 0 and 1 and was left out.'); }
      if (mi < 0) { warnings.push('Row ' + r.line + ': the month "' + mc + '" was not recognised, so the row was skipped.'); continue; }
      if (r.kwh == null && r.cost == null && r.litres == null) { warnings.push('Row ' + r.line + ': no figures, skipped.'); continue; }
      if (seen[mi]) warnings.push('Row ' + r.line + ': ' + MONN[mi] + ' appears twice. The figures are added together.'); seen[mi] = 1;
      rows.push(r);
    }
    return { ok: rows.length > 0, rows: rows, warnings: warnings };
  }

  /* ---------- checks on a bill the person is about to confirm ---------- */
  function check(b) {
    var w = [];
    if (num(b.kwh) && num(b.kvah) && b.kvah > 0) { var pf = b.kwh / b.kvah; if (pf > 1.001) w.push('kWh is larger than kVAh, which cannot be. One of them is wrong.'); else if (num(b.pf) && Math.abs(pf - b.pf) > 0.05) w.push('kWh divided by kVAh gives ' + pf.toFixed(2) + ', but the power factor says ' + b.pf + '. Check both.'); }
    if (num(b.kwh) && num(b.amount) && b.kwh > 0) { var rate = b.amount / b.kwh; if (rate < 1.5) w.push('Amount divided by kWh is only ' + rate.toFixed(2) + ' per unit. The amount or the units may be wrong, or this is a part payment.'); else if (rate > 25) w.push('Amount divided by kWh is ' + rate.toFixed(2) + ' per unit, which is high. The units may be wrong.'); }
    if (num(b.kwh) && b.kwh > 5e7) w.push('That is a very large monthly figure (over 50 million kWh). Check the unit (kWh, not Wh).');
    if (num(b.md) && num(b.cd) && b.md > b.cd * 1.0) w.push('The demand recorded is above the contract demand, so a penalty may be in this bill.');
    if (b.days != null && (b.days < 20 || b.days > 45)) w.push('The billing period is ' + b.days + ' days. A normal bill covers about 30.');
    if (num(b.pf) && (b.pf <= 0 || b.pf > 1)) w.push('A power factor must be between 0 and 1.');
    return w;
  }
  /* The month a bill is filed under: the month that holds most of its days. */
  function monthOf(period) {
    if (!period) return -1; var cnt = {}, t = period.start.t, e = period.end.t, best = -1, bn = 0;
    for (var d = t; d <= e; d += 864e5) { var m = new Date(d).getUTCMonth(); cnt[m] = (cnt[m] || 0) + 1; if (cnt[m] > bn) { bn = cnt[m]; best = m; } }
    return best;
  }

  /* ---------- confirmed bills to the figures the audit uses ---------- */
  function summarise(list, order) {
    var months = order.map(function (m) { return { m: m, kwh: null, cost: null, kvah: null, md: null, pfW: 0, pfK: 0, n: 0 }; }), dg = { litres: 0, cost: 0, n: 0 }, other = [];
    (list || []).forEach(function (b) {
      if (!b || b.use === false) return;
      if (b.kind === 'dg' || b.kind === 'fuel') { if (num(b.litres)) dg.litres += b.litres; if (num(b.amount)) dg.cost += b.amount; dg.n++; return; }
      var ix = order.indexOf(MONN[b.month]); if (ix < 0) return; var m = months[ix];
      if (num(b.kwh)) m.kwh = (m.kwh || 0) + b.kwh; if (num(b.amount)) m.cost = (m.cost || 0) + b.amount; if (num(b.kvah)) m.kvah = (m.kvah || 0) + b.kvah; if (num(b.md)) m.md = Math.max(m.md || 0, b.md);
      if (num(b.pf) && num(b.kwh)) { m.pfW += b.pf * b.kwh; m.pfK += b.kwh; } m.n++;
    });
    var kwh = 0, n = 0, pfW = 0, pfK = 0, md = null, cost = 0, nc = 0;
    months.forEach(function (m) { if (m.kwh != null) { kwh += m.kwh; n++; if (m.cost != null) { cost += m.cost; nc++; } } if (m.md != null) md = Math.max(md || 0, m.md); pfW += m.pfW; pfK += m.pfK; m.pf = m.pfK ? m.pfW / m.pfK : null; });
    return { months: months, n: n, kwh: kwh, annualKwh: n >= 12 ? kwh : (n ? kwh / n * 12 : null), annualIsEstimate: n > 0 && n < 12, tariff: nc === n && n > 0 && kwh > 0 ? cost / kwh : null, pf: pfK ? pfW / pfK : null, md: md, dg: dg };
  }
  function toMonthRows(sum) { return sum.months.map(function (m) { var r = {}; if (m.kwh != null) r.kwh = Math.round(m.kwh * 100) / 100; if (m.cost != null) r.cost = Math.round(m.cost * 100) / 100; return r; }); }
  /* A month that is far from the others is worth a question, not a conclusion. */
  function anomalies(months) {
    var v = months.filter(function (m) { return num(m.kwh) && m.kwh > 0; }).map(function (m) { return m.kwh; }).sort(function (a, b) { return a - b; });
    if (v.length < 6) return []; var med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2, out = [];
    months.forEach(function (m) { if (!num(m.kwh) || !(med > 0)) return; var r = m.kwh / med; if (r >= 1.5) out.push({ m: m.m, kwh: m.kwh, ratio: r, kind: 'high', why: m.m + ' is ' + r.toFixed(1) + ' times the typical month. Look for a production peak, a billing correction or a reading error.' }); else if (r <= 0.5) out.push({ m: m.m, kwh: m.kwh, ratio: r, kind: 'low', why: m.m + ' is only ' + Math.round(r * 100) + '% of the typical month. Look for a shutdown, a missing bill or an estimated reading.' }); });
    return out;
  }
  return { parseText: parseText, parseFuelText: parseFuelText, parseCsv: parseCsv, check: check, monthOf: monthOf, summarise: summarise, toMonthRows: toMonthRows, anomalies: anomalies, parseDate: parseDate, toNum: toNum, MONN: MONN };
})();
if (typeof module !== 'undefined') module.exports = BILLS;
