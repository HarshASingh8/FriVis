/* FriVis PDF writer. Turns the structured report (blocks) into a PDF with standard fonts (Helvetica).
   No external libraries. Text is mapped to the WinAnsi character set; other characters become "?". */
var PDFW = (function () {
  var HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var BW = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  var MAP = { '₹': 'Rs.', '€': '\x80', '–': '\x96', '—': '\x97', '‘': '\x91', '’': '\x92', '“': '\x93', '”': '\x94', '•': '\x95', '…': '\x85', '×': '\xD7', '≥': '>=', '≤': '<=', '≈': 'about ', '→': '->', '₂': '2', '₄': '4', '₆': '6', '·': '\xB7', '°': '\xB0', ' ': ' ', ' ': ' ', ' ': ' ', '✓': 'yes', '✗': 'no' };
  function clean(s) {
    s = String(s == null ? '' : s);
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), c = s.charCodeAt(i);
      if (MAP[ch] != null) o += MAP[ch];
      else if (c === 10) o += ' ';
      else if (c >= 32 && c < 127) o += ch;
      else if (c >= 0xA0 && c <= 0xFF) o += ch;
      else if (c >= 0x300 && c <= 0x36F) { /* drop combining marks */ }
      else o += '?';
    }
    return o;
  }
  function cw(ch, bold) {
    var c = ch.charCodeAt(0);
    if (c >= 32 && c < 127) return (bold ? BW : HW)[c - 32];
    if (c === 0x80) return 556;
    if (c >= 0xC0 && c <= 0xDE) return 667;
    return 556;
  }
  function width(s, size, bold) { var w = 0; for (var i = 0; i < s.length; i++) w += cw(s.charAt(i), bold); return w * size / 1000; }
  function wrap(s, maxW, size, bold) {
    s = clean(s);
    var words = s.split(' '), lines = [], cur = '';
    words.forEach(function (w) {
      // split very long words
      while (width(w, size, bold) > maxW && w.length > 1) {
        var k = w.length; while (k > 1 && width(w.slice(0, k), size, bold) > maxW) k--;
        if (cur) { lines.push(cur); cur = ''; }
        lines.push(w.slice(0, k)); w = w.slice(k);
      }
      var t = cur ? cur + ' ' + w : w;
      if (width(t, size, bold) <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur !== '' || !lines.length) lines.push(cur);
    return lines;
  }
  function esc(s) { return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/\r/g, ''); }
  function num(n) { return (Math.round(n * 100) / 100).toString(); }
  function rgb(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255].map(function (x) { return x.toFixed(3); }).join(' '); }

  var W = 595.28, H = 841.89, M = 50, TOP = 56, BOT = 56, CW_ = W - 2 * M;
  var INK = '#13262B', MUTED = '#4F656B', ACC = '#0E6F7A', LINE = '#D3DDDF', HEADBG = '#DDEFF1', NOTEBG = '#F3F6F6';
  var CHIP = { applies: '#1E7A45', soon: '#8A5A00', likely: '#8A5A00', check: '#8A5A00', voluntary: '#0E6F7A', not: '#56666B' };

  function build(rep, opts) {
    opts = opts || {};
    var pages = [], links = [], cur, y;
    function newPage() { cur = { ops: [], links: [] }; pages.push(cur); y = H - TOP; }
    function need(h) { if (y - h < BOT) newPage(); }
    function text(s, x, yy, size, font, color) { cur.ops.push('BT /' + font + ' ' + size + ' Tf ' + rgb(color || INK) + ' rg ' + num(x) + ' ' + num(yy) + ' Td (' + esc(s) + ') Tj ET'); }
    function rect(x, yy, w, h, color) { cur.ops.push(rgb(color) + ' rg ' + num(x) + ' ' + num(yy) + ' ' + num(w) + ' ' + num(h) + ' re f'); }
    function hline(x1, x2, yy, color, lw) { cur.ops.push(rgb(color) + ' RG ' + (lw || 0.6) + ' w ' + num(x1) + ' ' + num(yy) + ' m ' + num(x2) + ' ' + num(yy) + ' l S'); }
    function para(s, x, maxW, size, font, color, lead) {
      var bold = font === 'F2', lines = wrap(s, maxW, size, bold); lead = lead || size * 1.38;
      lines.forEach(function (ln) { need(lead); y -= lead; text(ln, x, y + lead * 0.28, size, font, color); });
      return lines.length;
    }
    newPage();
    /* title band */
    rect(0, H - 118, W, 118, ACC);
    cur.ops.push('BT /F2 30 Tf 1 1 1 rg ' + num(M) + ' ' + num(H - 56) + ' Td (FriVis) Tj ET');
    var tl = wrap(rep.title, CW_, 15, true);
    tl.slice(0, 2).forEach(function (ln, i) { cur.ops.push('BT /F2 15 Tf 1 1 1 rg ' + num(M) + ' ' + num(H - 80 - i * 18) + ' Td (' + esc(ln) + ') Tj ET'); });
    cur.ops.push('BT /F1 9.5 Tf 0.9 0.96 0.97 rg ' + num(M) + ' ' + num(H - 108) + ' Td (' + esc(clean('Period: ' + rep.period + '   |   Generated ' + rep.generated + '   |   Draft: not reviewed, approved or assured')) + ') Tj ET');
    y = H - 118 - 22;

    rep.sections.forEach(function (s) {
      need(60);
      y -= 12; need(30);
      text(clean(s.title), M, y - 14, 14, 'F2', ACC); y -= 20; hline(M, W - M, y - 2, LINE, 0.8); y -= 10;
      s.blocks.forEach(function (b) { block(b); });
    });

    function block(b) {
      if (b.t === 'p') { para(b.text, M, CW_, 10, 'F1', INK); y -= 5; }
      else if (b.t === 'note') {
        var ls = wrap(b.text, CW_ - 14, 9, false), h = ls.length * 12.4 + 8; need(Math.min(h, 120));
        var startY = y;
        ls.forEach(function (ln) { need(12.4); y -= 12.4; text(ln, M + 10, y + 3.4, 9, 'F3', MUTED); });
        hline(M + 3, M + 3, startY - 1, ACC, 0); // no-op keeps ops simple
        rect(M, y, 2, startY - y + 2, LINE);
        y -= 6;
      }
      else if (b.t === 'h') { need(70); y -= 8; text(clean(b.text), M, y - 10, 11, 'F2', INK); y -= 16; }
      else if (b.t === 'ul') { b.items.forEach(function (it) { var ls = wrap(it, CW_ - 16, 10, false); ls.forEach(function (ln, i) { need(13.8); y -= 13.8; if (i === 0) text('\x95', M + 3, y + 3.8, 10, 'F1', ACC); text(ln, M + 14, y + 3.8, 10, 'F1', INK); }); y -= 1.5; }); y -= 4; }
      else if (b.t === 'kv') {
        var lw = 175;
        b.rows.forEach(function (r) {
          var vl = wrap(r[1], CW_ - lw - 6, 10, false), ll = wrap(r[0], lw - 8, 10, true), n = Math.max(vl.length, ll.length);
          need(Math.min(n * 13.8, 100));
          for (var i = 0; i < n; i++) { need(13.8); y -= 13.8; if (ll[i] != null) text(ll[i], M, y + 3.8, 10, 'F2', MUTED); if (vl[i] != null) text(vl[i], M + lw, y + 3.8, 10, 'F1', INK); }
          y -= 1.5;
        });
        y -= 4;
      }
      else if (b.t === 'table') table(b);
      else if (b.t === 'bars') {
        need(30 + b.rows.length * 14); y -= 4; text(clean(b.title), M, y - 10, 9.5, 'F2', MUTED); y -= 16;
        var mx = Math.max.apply(null, b.rows.map(function (x) { return x[1]; })) || 1, lblW = 130, valW = 62, barW = CW_ - lblW - valW - 8;
        b.rows.forEach(function (x) { need(14); y -= 14; var lab = wrap(x[0], lblW - 6, 9, false)[0]; text(lab, M, y + 3, 9, 'F1', INK); rect(M + lblW, y + 1, Math.max(1.5, x[1] / mx * barW), 8, ACC); text(Number(x[1]).toLocaleString('en-IN', { maximumFractionDigits: 1 }), M + lblW + barW + 6, y + 2.5, 9, 'F1', INK); });
        y -= 8;
      }
      else if (b.t === 'find') {
        var lines = wrap(b.text, CW_ - 8, 9.5, false); var head = '[' + b.label + '] ' + b.title; var hl = wrap(head, CW_ - 8, 10, true);
        need(hl.length * 13 + 14 + Math.min(lines.length, 3) * 12.5);
        hl.forEach(function (ln, i) { y -= 13; text(ln, M, y + 3.5, 10, 'F2', i === 0 ? (CHIP[b.st] || INK) : INK); });
        lines.forEach(function (ln) { need(12.5); y -= 12.5; text(ln, M + 8, y + 3.2, 9.5, 'F1', INK); });
        if (b.nosrc) { need(12); y -= 12; text('No source checked yet.', M + 8, y + 3, 8.5, 'F3', MUTED); }
        else b.src.forEach(function (sr) { var t = clean(sr.label + ' (' + sr.tier + ')'); var tl2 = wrap(t, CW_ - 16, 8.5, false); tl2.forEach(function (ln, i) { need(11); y -= 11; text(ln, M + 8, y + 2.8, 8.5, 'F1', ACC); if (i === 0 && /^https:\/\//.test(sr.url)) cur.links.push({ x: M + 8, y: y, w: Math.min(width(ln, 8.5, false), CW_ - 16), h: 11, url: sr.url }); }); });
        y -= 8;
      }
      else if (b.t === 'srcs') {
        b.items.forEach(function (sr) {
          var t = clean(sr.label + ' (' + sr.tier + (sr.low ? ', secondary' : '') + ')'), ls = wrap(t, CW_ - 14, 9, false);
          ls.forEach(function (ln, i) { need(11.5); y -= 11.5; if (i === 0) text('\x95', M + 3, y + 3, 9, 'F1', ACC); text(ln, M + 14, y + 3, 9, 'F1', ACC); if (/^https:\/\//.test(sr.url)) cur.links.push({ x: M + 14, y: y, w: Math.min(width(ln, 9, false), CW_ - 14), h: 11.5, url: sr.url }); });
          var ul = wrap(sr.url, CW_ - 14, 7.5, false); ul.forEach(function (ln) { need(9.5); y -= 9.5; text(ln, M + 14, y + 2.5, 7.5, 'F1', MUTED); });
          y -= 2.5;
        });
        need(14); y -= 12; text('Checked ' + b.checked + '.', M, y + 3, 8.5, 'F3', MUTED); y -= 4;
      }
      else if (b.t === 'states') {
        need(34); y -= 8; var n = b.items.length, bw = (CW_ - (n - 1) * 4) / n;
        b.items.forEach(function (it, i) { var x = M + i * (bw + 4); rect(x, y - 22, bw, 22, i === b.current ? ACC : NOTEBG); var ls = wrap(it, bw - 4, 7, i === b.current); ls.slice(0, 2).forEach(function (ln, k) { text(ln, x + 3, y - 9 - k * 8.5, 7, i === b.current ? 'F2' : 'F1', i === b.current ? '#FFFFFF' : INK); }); });
        y -= 30;
      }
    }

    function table(b) {
      var n = b.head.length, size = 8.5, pad = 4;
      var heads = b.head.map(clean), rows = b.rows.map(function (r) { return r.map(clean); });
      /* column widths: proportional to a capped content measure */
      var meas = heads.map(function (h) { return Math.min(width(h, size, true), 90); });
      rows.forEach(function (r) { r.forEach(function (c, i) { var w = Math.min(width(c, size, false), 400); if (w > meas[i]) meas[i] = w; }); });
      var min = 38, avail = CW_ - n * 2 * pad, tot = meas.reduce(function (s, x) { return s + Math.max(x, min); }, 0), cols = meas.map(function (x) { return Math.max(x, min) / tot * avail; });
      // shrink-protect: give every column at least the width of its longest word
      var longest = heads.map(function (h) { return h.split(' ').reduce(function (m, w) { return Math.max(m, width(w, size, true)); }, 0); });
      rows.forEach(function (r) { r.forEach(function (c, i) { var lw = c.split(' ').reduce(function (m, w) { return Math.max(m, width(w, size, false)); }, 0); if (lw > longest[i]) longest[i] = lw; }); });
      for (var pass = 0; pass < 6; pass++) {
        var deficit = 0, slack = 0;
        cols.forEach(function (c, i) { if (c < longest[i]) deficit += longest[i] - c; else slack += c - longest[i]; });
        if (deficit <= 0.01 || slack <= 0) break;
        var k = Math.min(1, deficit / slack);
        cols = cols.map(function (c, i) { return c < longest[i] ? longest[i] : c - (c - longest[i]) * k; });
      }
      var sum = cols.reduce(function (s, x) { return s + x; }, 0), sc = avail / sum; cols = cols.map(function (c) { return c * sc; });
      var xs = [], x0 = M; cols.forEach(function (c) { xs.push(x0); x0 += c + 2 * pad; });
      function rowH(cells, bold) { var m = 1; cells.forEach(function (c, i) { m = Math.max(m, wrap(c, cols[i], size, bold).length); }); return m * 11 + 2 * pad - 2; }
      function drawHead() {
        var h = rowH(heads, true); need(h + 12);
        rect(M, y - h, CW_, h, HEADBG);
        heads.forEach(function (c, i) { wrap(c, cols[i], size, true).forEach(function (ln, k) { text(ln, xs[i] + pad, y - pad - 8 - k * 11 + 1.5, size, 'F2', INK); }); });
        y -= h;
      }
      y -= 2; drawHead();
      rows.forEach(function (r, ri) {
        var h = rowH(r, false);
        if (y - h < BOT) { newPage(); drawHead(); }
        if (ri % 2 === 1) rect(M, y - h, CW_, h, '#F7FAFA');
        r.forEach(function (c, i) { wrap(c, cols[i], size, false).forEach(function (ln, k) { text(ln, xs[i] + pad, y - pad - 8 - k * 11 + 1.5, size, 'F1', INK); }); });
        hline(M, W - M, y - h, LINE, 0.4);
        y -= h;
      });
      y -= 8;
    }

    /* footers */
    var total = pages.length;
    pages.forEach(function (p, i) {
      var ft = clean('FriVis draft for ' + rep.company + '   |   page ' + (i + 1) + ' of ' + total + '   |   not reviewed, approved or assured');
      p.ops.push(rgb(LINE) + ' RG 0.5 w ' + M + ' 44 m ' + (W - M) + ' 44 l S');
      p.ops.push('BT /F1 8 Tf ' + rgb(MUTED) + ' rg ' + M + ' 32 Td (' + esc(ft) + ') Tj ET');
    });

    /* assemble objects */
    var objs = [];  // strings
    function add(s) { objs.push(s); return objs.length; }
    add('<< /Type /Catalog /Pages 2 0 R >>');           // 1
    add('PAGES');                                       // 2 placeholder
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');       // 3
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');  // 4
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'); // 5
    var kids = [];
    pages.forEach(function (p) {
      var content = p.ops.join('\n');
      var cid = add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
      var annots = p.links.map(function (l) {
        return add('<< /Type /Annot /Subtype /Link /Rect [' + [num(l.x), num(l.y), num(l.x + l.w), num(l.y + l.h)].join(' ') + '] /Border [0 0 0] /A << /S /URI /URI (' + esc(l.url) + ') >> >>');
      });
      var pid = add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + cid + ' 0 R' + (annots.length ? ' /Annots [' + annots.map(function (a) { return a + ' 0 R'; }).join(' ') + ']' : '') + ' >>');
      kids.push(pid);
    });
    objs[1] = '<< /Type /Pages /Kids [' + kids.map(function (k) { return k + ' 0 R'; }).join(' ') + '] /Count ' + kids.length + ' >>';
    var infoId = add('<< /Title (' + esc(clean(rep.title)) + ') /Producer (FriVis) /Creator (FriVis) >>');
    var out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xr = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offs.forEach(function (o) { out += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xr + '\n%%EOF\n';
    var bytes = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return { bytes: bytes, pages: pages.length };
  }
  return { build: build, clean: clean, wrap: wrap, width: width };
})();
if (typeof module !== 'undefined') module.exports = PDFW;
