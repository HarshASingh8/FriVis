(function(){
var F=FLOW, R=REPORT, TAX=TAXONOMY, FAC=FACTORS, CA=CALC;
var AR=[['ar4','AR4 (2007)'],['ar5','AR5 (2014)'],['ar6','AR6 (2021)']];
var HZ=[['20','20-year'],['100','100-year']];
var STATUS_TEXT={verified:'Verified, 2 sources agree',definition:'By definition',single:'One source, confirm',held:'On hold',none:'Not loaded'};
var STATUS_SHORT={verified:'Verified',definition:'By definition',single:'One source',held:'On hold',none:'Not loaded'};
var GUIDE={ghg:'GHG Protocol Corporate Standard',scope3:'GHG Protocol Corporate Value Chain (Scope 3) Standard, 15 categories',brsr:'SEBI BRSR format, with BRSR Core',ccts:'India Carbon Credit Trading Scheme rules and the Energy Conservation Act',cbam:'EU CBAM regulation',csrd:'EU CSRD, answered with the voluntary standard for smaller companies where it applies',fw:'Readiness tables for the frameworks you pick: what each asks for, what FriVis holds, what to collect',energy:'Desk-based energy audit from your bills, with payback and return on each measure'};
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fmt(n,d){return Number(n).toLocaleString('en-IN',{maximumFractionDigits:d==null?3:d});}
function VS(){return F.visibleStages(state.a);}
function stIndex(id){var v=VS();for(var i=0;i<v.length;i++)if(v[i].id===id)return i;return -1;}
function allowedIndex(){return Math.max(0,stIndex(F.firstIncompleteStage(state.a)));}
function clampStage(){var i=stIndex(state.stage);if(i<0||i>allowedIndex())state.stage=VS()[allowedIndex()].id;}
function hasAnswers(){return Object.keys(state.a).length>0;}
function chipSt(st,label){return '<span class="chip st-'+esc(st)+'">'+esc(label)+'</span>';}

/* ---------- answers ---------- */
function setAnswer(id,val,focusId){
  var before=state.a,next=JSON.parse(JSON.stringify(before));
  next[id]=val;
  var pr=F.prune(next);
  var gone=Object.keys(before).filter(function(k){return k!==id&&!(k in pr)&&k!=='ev';});
  var names=gone.map(function(k){var q=F.qById(k);return q&&q.label?q.label.replace(/\?$/,''):null;}).filter(Boolean);
  state.msg=gone.length?'Changing that removed '+gone.length+' later answer'+(gone.length>1?'s':'')+' that no longer fit'+(names.length?': '+names.slice(0,4).join('; ')+(names.length>4?'; and more':''):'')+'. Answer the new questions to continue.':'';
  state.a=pr;state.hint={};
  if(focusId)state.focus=focusId;
  save();render();
}
function quietSet(id,val){var n=JSON.parse(JSON.stringify(state.a));if(val===undefined||val===null||val==='')delete n[id];else n[id]=val;state.a=n;save();}

/* ---------- controls ---------- */
function inputFor(cid,f,row,attr,label){
  var v=row[f.k];
  if(f.type==='text')return '<input type="text" id="'+cid+'" '+attr+' value="'+esc(v==null?'':v)+'" aria-label="'+esc(label)+'" autocomplete="off">';
  if(f.type==='number')return '<input type="number" min="0" step="any" inputmode="decimal" id="'+cid+'" '+attr+' value="'+(typeof v==='number'?esc(String(v)):'')+'" aria-label="'+esc(label)+'">';
  var opts=F.fieldOptions(f,row,state.a);
  return '<select id="'+cid+'" '+attr+' aria-label="'+esc(label)+'"><option value="">Choose</option>'+opts.map(function(o){return '<option value="'+esc(o.v)+'"'+(v===o.v?' selected':'')+'>'+esc(o.label)+'</option>';}).join('')+'</select>';
}
function rowsHtml(qn){
  var v=state.a[qn.id],rows=(v&&v.length)?v:[Object.assign({},qn.rowDefault||{})];
  return rows.map(function(r,ri){
    var cells=qn.fields.filter(function(f){return F.fieldShown(f,r);}).map(function(f){
      var cid='r-'+qn.id+'-'+ri+'-'+f.k;
      return '<div class="ctlv"><label for="'+cid+'">'+esc(f.label.replace(/\s*\(optional\)\s*$/i,''))+(f.req===false?' <span class="muted">(optional)</span>':'')+'</label>'+inputFor(cid,f,r,'data-rep="'+qn.id+'|'+ri+'|'+f.k+'"',f.label+', line '+(ri+1))+'</div>';
    }).join('');
    return '<div class="rowcard"><div class="rgrid">'+cells+'</div>'+(qn.single?'':'<button type="button" class="link" data-delrow="'+qn.id+'|'+ri+'" aria-label="Remove line '+(ri+1)+'">Remove this line</button>')+'</div>';
  }).join('')+'<div class="row">'+(qn.single?'':'<button type="button" class="btn ghost" data-addrow="'+qn.id+'">'+esc(qn.addLabel||'Add another')+'</button>')+'<button type="button" class="btn" data-ok="'+qn.id+'">Save</button></div>';
}
function relevantCats(){
  var a=state.a,rel={};F.srcTags(a).forEach(function(t){TAX.TAGS[t].s3.forEach(function(n){rel[n]=1;});});
  TAX.tagsOf(a.i_sector,a.i_sub).forEach(function(t){TAX.TAGS[t].s3.forEach(function(n){if(!rel[n])rel[n]=0.5;});});
  if(a.i_sector==='finance'||a.o_fin_book==='Yes')rel[15]=1;
  return rel;
}
function matrixHtml(qn){
  var v=state.a[qn.id]||{},rel=relevantCats();
  var h='<div class="rowcard"><div class="mx">';
  Object.keys(qn.cats).forEach(function(c){
    var opts=F.matrixOptions(c);
    h+='<div class="mxr"><div class="mxn"><strong>'+c+'. '+esc(qn.cats[c])+'</strong>'+(rel[c]?'<span class="chip st-applies">Often relevant to your industry</span>':'')+'</div><select id="mx-'+c+'" data-mx="'+c+'" aria-label="Data for category '+c+', '+esc(qn.cats[c])+'"><option value="">Choose</option>'+opts.map(function(o){return '<option value="'+o[0]+'"'+(v[c]===o[0]?' selected':'')+'>'+esc(o[1])+'</option>';}).join('')+'</select></div>';
  });
  return h+'</div></div><div class="row"><button type="button" class="btn ghost" data-mxnone>Mark every unanswered category as "No data yet"</button></div>';
}
function monthsHtml(qn){
  var v=state.a[qn.id]||[],names=CA.monthOrder(state.a.c_fy),h='<div class="rowcard"><div class="mo">';
  names.forEach(function(m,i){var r=v[i]||{};
    h+='<div class="mor"><span class="mol">'+m+'</span><input type="number" min="0" step="any" inputmode="decimal" id="mo-'+i+'-kwh" data-mo="'+i+'|kwh" value="'+(typeof r.kwh==='number'?r.kwh:'')+'" placeholder="kWh" aria-label="'+m+' electricity in kWh"><input type="number" min="0" step="any" inputmode="decimal" id="mo-'+i+'-cost" data-mo="'+i+'|cost" value="'+(typeof r.cost==='number'?r.cost:'')+'" placeholder="Amount paid" aria-label="'+m+' amount paid"></div>';});
  return h+'</div></div><p class="tiny muted" style="margin-top:8px">Faster: scan or paste your bills in the Energy audit tab.</p>';
}

function gasHtml(qn){
  var v=state.a[qn.id]||{};
  function grp(title,list){return '<h4>'+title+'</h4><div class="grid g2">'+list.map(function(g){return '<div class="ctlv"><label for="g-'+g.id+'">'+esc(g.label)+', kg refilled</label><input type="number" min="0" step="any" inputmode="decimal" id="g-'+g.id+'" data-gas="'+g.id+'" value="'+(typeof v[g.id]==='number'?v[g.id]:'')+'"></div>';}).join('')+'</div>';}
  return '<div class="rowcard">'+grp('Single gases',FAC.REFRIG.filter(function(g){return g.comp.length===1&&g.id!=='sf6';}))+grp('Blends',FAC.REFRIG.filter(function(g){return g.comp.length>1;}))+grp('Other',FAC.REFRIG.filter(function(g){return g.id==='sf6';}))+'</div>';
}
function evidenceHtml(qn){
  var L=F.evidenceList(state.a),ev=state.a.ev||{};
  if(!L.length)return '<p class="muted">No documents are listed yet. Answer the earlier steps first.</p>';
  var up=!!state.assets;
  var h='<div class="notice">'+(up?'Uploads are stored with this page in the account of whoever owns it, and that person can open them. Only PDF, images, CSV and text files are accepted (up to 20 MB). FriVis lists the files in your report but does not read them. Do not upload anything you are not allowed to share.':'Uploading files is not available in this copy of FriVis. Mark the status of each document below and keep the files yourself for your reviewer. FriVis lists the status in your report but does not read or store the files.')+'</div>';
  h+=L.map(function(d,i){
    var s=ev[d.id]||{},files=s.files||[];
    return '<div class="rowcard"><div><strong>'+esc(d.label)+'</strong><div class="muted small">'+esc(d.why)+'</div></div><div class="row"><select id="ev-'+i+'" data-ev="'+esc(d.id)+'" aria-label="Status of: '+esc(d.label)+'"><option value="">Mark status</option><option value="have"'+(s.status==='have'?' selected':'')+'>I have it</option><option value="getting"'+(s.status==='getting'?' selected':'')+'>I am getting it</option><option value="none"'+(s.status==='none'?' selected':'')+'>I cannot get it</option></select>'
     +(up?'<label class="btn ghost filebtn">Attach a file<input type="file" class="sr" data-up="'+esc(d.id)+'" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt,.md,.json,image/*,application/pdf"></label>':'')+'</div>'
     +(files.length?'<ul class="plain small">'+files.map(function(f,k){return '<li>'+esc(f.name)+' <span class="muted">('+fmt(f.size/1024,0)+' KB)</span> <button type="button" class="link" data-rmfile="'+esc(d.id)+'|'+k+'">Remove from list</button></li>';}).join('')+'</ul>':'')+'</div>';
  }).join('');
  if(state.upMsg)h+='<div class="msg" role="status">'+esc(state.upMsg)+'</div>';
  return h;
}
function ctlHtml(qn,active){
  var a=state.a,id=qn.id,opts=F.optionsOf(qn,a),v=a[id],h='';
  if(qn.type==='choice'){
    h='<div class="opts'+(qn.chips||opts.length<=2&&opts.some(function(o){return o.desc;})?' one':'')+'" role="group" aria-labelledby="ql-'+id+'">'+opts.map(function(o,i){
      var chip='';if(qn.chips){var c=F.chipFor(a,o.v);chip=chipSt(c.st,c.label);}
      return '<button type="button" class="opt" id="o-'+id+'-'+i+'" data-pick="'+id+'|'+i+'" aria-pressed="'+(v===o.v)+'"><span class="ot">'+esc(o.label)+'</span>'+(o.desc?'<span class="od">'+esc(o.desc)+'</span>':'')+chip+'</button>';
    }).join('')+'</div>';
  }else if(qn.type==='select'){
    h='<div class="ctl"><select id="s-'+id+'" data-sel="'+id+'" aria-labelledby="ql-'+id+'"><option value="">Choose</option>'+opts.map(function(o,i){return '<option value="'+i+'"'+(v===o.v?' selected':'')+'>'+esc(o.label)+'</option>';}).join('')+'</select></div>';
  }else if(qn.type==='text'){
    h='<div class="inline ctl"><input type="text" id="t-'+id+'" data-text="'+id+'" value="'+esc(v||'')+'" placeholder="'+esc(qn.placeholder||'')+'" aria-labelledby="ql-'+id+'" autocomplete="off">'+(qn.req!==false?'<button type="button" class="btn ghost" data-ok="'+id+'">OK</button>':'')+'</div>';
  }else if(qn.type==='number'){
    h='<div class="inline ctl"><input type="number" min="0" step="any" inputmode="decimal" id="n-'+id+'" data-num="'+id+'" value="'+(typeof v==='number'?v:'')+'" aria-labelledby="ql-'+id+'">'+(qn.unitField?'<input type="text" id="nu-'+id+'" data-numunit="'+qn.unitField+'" value="'+esc(a[qn.unitField]||'')+'" placeholder="'+esc(qn.unitHelp||'Unit')+'" aria-label="Unit">':'')+'</div>';
  }else if(qn.type==='multi'){
    h='<div role="group" aria-labelledby="ql-'+id+'">'+opts.map(function(o,i){
      return '<label class="chk"><input type="checkbox" id="m-'+id+'-'+i+'" data-multi="'+id+'|'+i+'"'+(F.has(v,o.v)?' checked':'')+'>'+esc(o.label)+'</label>';
    }).join('')+'</div>';
  }else if(qn.type==='rows')h=rowsHtml(qn);
  else if(qn.type==='gasqty')h=gasHtml(qn);
  else if(qn.type==='matrix')h=matrixHtml(qn);
  else if(qn.type==='months')h=monthsHtml(qn);
  else if(qn.type==='evidence')h=evidenceHtml(qn);
  if(state.hint[id])h+='<p class="hint" role="alert">'+esc(state.hint[id])+'</p>';
  return h;
}
function refHtml(qn){
  var R=(typeof REFS!=='undefined'&&REFS[qn.id])||null;if(!R)return '';
  var h='<details class="ref" data-refid="'+qn.id+'"'+(state.refOpen[qn.id]?' open':'')+'><summary>Reference: what this means</summary><div class="refbody">';
  if(R.w)h+='<p><strong>What it means.</strong> '+esc(R.w)+'</p>';
  if(R.f)h+='<p><strong>Where to find it.</strong> '+esc(R.f)+'</p>';
  if(R.n)h+='<p><strong>If you do not have it.</strong> '+esc(R.n)+'</p>';
  if(R.o)h+='<dl class="refopts">'+Object.keys(R.o).map(function(k){return '<dt>'+esc(k)+'</dt><dd>'+esc(R.o[k])+'</dd>';}).join('')+'</dl>';
  return h+'</div></details>';
}
function qHtml(qn,active){
  if(qn.type==='note')return '<div class="q info"><p>'+esc(qn.text)+'</p></div>';
  return '<div class="q'+(active?' active':'')+'" id="q-'+qn.id+'"><h3 id="ql-'+qn.id+'">'+esc(qn.label)+'</h3>'+(qn.help?'<p class="help">'+esc(qn.help)+'</p>':'')+ctlHtml(qn,active)+refHtml(qn)+'</div>';
}

/* ---------- plan stage extras ---------- */
function guidelinesHtml(){
  var a=state.a,parts=F.partsOf(a),fs=F.rulesForParts(a);
  var h='<div class="card"><h3>Guideline chosen for your report</h3><p class="small muted" style="margin:4px 0 10px">FriVis picked these from your answers. Each rule below shows whether it applies to you, and why.</p><ul class="plain">'
   +parts.map(function(p){return '<li><strong>'+esc(F.PART_NAMES[p])+'</strong>: '+esc(GUIDE[p]||'')+'</li>';}).join('')+'</ul>';
  h+='<h4>Rules checked ('+fs.length+')</h4>'+fs.map(function(f){return '<div class="find"><div class="fh">'+chipSt(f.st,F.ST[f.st])+'<strong>'+esc(f.title)+'</strong></div><p>'+esc(f.why)+'</p>'+(f.watch?'<p class="small muted">Still moving: '+esc(f.watch)+'</p>':'')+(f.chk?'<p class="tiny muted">Checked '+esc(f.chk)+'</p>':'')+'</div>';}).join('');
  return h+'</div>';
}

function ctxFor(){return {FLOW:F,DATA:DATA,convert:convert,FACTORS:FAC,CALC:CA,TAXONOMY:TAX,ECM:ECM,FRAMEWORKS:FRAMEWORKS,MODS:MODS,today:nowStr(),PLANT:plantCtx()};}
function nowStr(){var d=new Date(),M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return d.getDate()+' '+M[d.getMonth()]+' '+d.getFullYear();}
function slug(s){return String(s||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'report';}
function repSel(sel){
  var a=JSON.parse(JSON.stringify(state.a));
  if(sel==='master'){a.g_report='master';a.r_master=(state.rp&&state.rp.master&&state.rp.master.length)?state.rp.master.slice():['ghg','energy'];}
  else if(sel){a.g_report=sel;delete a.r_master;}
  return R.buildReport(F.prune(a),ctxFor());
}
function repFor(part){return repSel(part||null);}
/* ---------- views: reference ---------- */
function gasName(id){return DATA.gases.filter(function(g){return g.id===id;})[0];}
function arLabel(a){return AR.filter(function(x){return x[0]===a;})[0][1];}
function chip(st,long){return '<span class="chip c-'+st+'">'+esc(long?STATUS_TEXT[st]:STATUS_SHORT[st])+'</span>';}
function srcList(readings){return readings.map(function(r){var s=DATA.sources[r.s];return '<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.short)+'</a> reads <span class="mono">'+fmt(r.v,3)+'</span> <span class="muted tiny">'+esc(s.tier)+'</span></li>';}).join('');}
function cellHtml(g,ar,hz,on){var c=cellOf(DATA,g.id,ar,hz);return '<div'+(on?' class="on"':'')+'>'+(c.value==null?'<span class="muted">—</span>':'<span class="mono" style="font-size:18px">'+fmt(c.value,3)+'</span>')+chip(c.status)+'</div>';}
function viewRules(){
  var h='<div><h2>Rules register</h2><p class="lead">Every rule FriVis can apply, with the sources behind it. Last checked '+esc(F.CHECKED)+'. A source marked as commentary is a second-hand reading, so the rule should be checked against the original before you file anything.</p></div>';
  h+=F.RULES.map(function(r){
    var m=F.RULE_META[r.id]||{};return '<div class="card"><h3>'+esc(r.title)+'</h3><p class="tiny muted" style="margin-top:4px">Checked '+esc(F.CHECKED)+'</p>'+(m.watch?'<p class="small" style="margin-top:6px"><strong>Still moving:</strong> '+esc(m.watch)+'</p>':'')+(r.src.length?'<ul class="plain small" style="margin-top:8px">'+r.src.map(function(id){var s=F.SRC[id];return '<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+'</a> <span class="tier'+(s.low?' low':'')+'">'+esc(s.tier)+'</span></li>';}).join('')+'</ul>':'<p class="small muted" style="margin-top:8px">No source has been checked in FriVis for this rule yet.</p>')+'</div>';
  }).join('');
  return h;
}
function viewGases(){
  var rows=DATA.gases.map(function(g){var c=cellOf(DATA,g.id,state.ar,state.hz);
    return '<tr class="pick'+(g.id===state.gas?' sel':'')+'" data-gas-row="'+g.id+'" tabindex="0" role="button" aria-label="Show sources for '+esc(g.name)+'"><td><strong>'+esc(g.name)+'</strong><div class="muted tiny">'+esc(g.formula)+' · '+esc(g.cls)+'</div></td><td class="num">'+(c.value==null?'<span class="muted">—</span>':fmt(c.value,3))+'</td><td>'+chip(c.status)+'</td></tr>';}).join('');
  var g=gasName(state.gas),cur=cellOf(DATA,g.id,state.ar,state.hz);
  var m='<div class="matrix"><div class="h"></div>'+AR.map(function(a){return '<div class="h">'+a[1]+'</div>';}).join('');
  HZ.forEach(function(hz){m+='<div class="h">'+hz[1]+'</div>';AR.forEach(function(a){m+=cellHtml(g,a[0],hz[0],a[0]===state.ar&&hz[0]===state.hz);});});m+='</div>';
  var det='<div class="card" id="detail"><h3>'+esc(g.name)+' <span class="muted mono">'+esc(g.formula)+'</span></h3><p class="small muted" style="margin:4px 0 12px">All six readings for this gas. The outlined cell is the one selected above.</p>'+m+'<div style="margin-top:14px"><h4>Sources for '+esc(arLabel(state.ar))+', '+state.hz+'-year</h4>';
  if(g.id==='co2')det+='<p class="small muted">Carbon dioxide is the reference gas, so its value is 1 for every report and horizon by definition.</p>';
  else{det+=(cur.readings.length?'<ul class="plain small">'+srcList(cur.readings)+'</ul>':'<p class="small muted">No source has been read for this cell yet.</p>');if(cur.note)det+='<div class="notice'+(cur.status==='held'?' bad':'')+'" style="margin-top:10px">'+esc(cur.note)+'</div>';}
  det+='</div></div>';
  return '<div><h2>Gas library</h2><p class="lead">Warming potential (GWP) tells you how much one tonne of a gas warms the planet compared with one tonne of CO2 over a chosen number of years. It changes with the IPCC report and the time horizon, so FriVis stores each combination separately.</p></div>'
   +'<div class="row"><div class="seg" role="group" aria-label="IPCC report">'+AR.map(function(a){return '<button type="button" data-ar="'+a[0]+'" aria-pressed="'+(state.ar===a[0])+'">'+a[1]+'</button>';}).join('')+'</div><div class="seg" role="group" aria-label="Time horizon">'+HZ.map(function(a){return '<button type="button" data-hz="'+a[0]+'" aria-pressed="'+(state.hz===a[0])+'">'+a[1]+'</button>';}).join('')+'</div></div>'
   +'<div class="legend">'+['verified','single','held','none'].map(function(s){return chip(s,true);}).join('')+'</div>'
   +'<div class="tblwrap"><table><thead><tr><th>Gas</th><th class="num">GWP (tCO2e per tonne)</th><th>Status</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+det
   +'<p class="tiny muted">HFCs and PFCs are families of many gases. This library holds the common species whose values have been read from the sources. More are added as they are read.</p>';
}
function viewCalc(){
  var qty=parseFloat(state.qty),r=convert(DATA,state.gas,state.ar,state.hz,qty,state.unit),g=gasName(state.gas),res;
  if(r.ok){
    res='<div class="bignum">'+fmt(r.co2e)+' <span style="font-size:16px;font-weight:400" class="muted">tCO2e</span></div><p class="mono small" style="margin:8px 0">'+fmt(r.tonnes,6)+' t × '+fmt(r.factor,3)+' = '+fmt(r.co2e)+' tCO2e</p>'
     +'<div class="row" style="margin-bottom:10px">'+chip(r.status,true)+'<span class="muted small">'+esc(arLabel(state.ar))+' · '+state.hz+'-year</span></div>'
     +(r.cell.readings.length?'<ul class="plain small">'+srcList(r.cell.readings)+'</ul>':'<p class="small muted">Carbon dioxide is 1 by definition.</p>')
     +(r.status==='single'?'<div class="notice" style="margin-top:10px">Only one source has been read for this value. Confirm it before it goes into a filed report.</div>':'')
     +(r.cell.note?'<div class="notice" style="margin-top:10px">'+esc(r.cell.note)+'</div>':'');
  }else res='<div class="notice bad"><strong>FriVis cannot calculate this yet.</strong><br>'+esc(r.reason)+'</div><p class="small muted" style="margin-top:10px">Pick another report or time horizon, or see Open issues.</p>';
  var meth=(g.cls==='CH4')?'<div class="notice" style="margin-top:12px"><strong>Which methane?</strong> Use <em>fossil</em> for leaks and process releases of methane from fossil carbon (oil and gas systems, coal mining). Use <em>non-fossil</em> for everything else, including methane from burning fuels, so the carbon is not counted twice. Source: GHG Protocol GWP values document, 2024.</div>':'';
  var form='<div class="card"><h3>Convert a gas quantity to CO2e</h3><div class="grid g2" style="margin-top:12px"><div class="ctlv"><label for="f-gas">Gas</label><select id="f-gas">'+DATA.gases.map(function(x){return '<option value="'+x.id+'"'+(x.id===state.gas?' selected':'')+'>'+esc(x.name)+' ('+esc(x.formula)+')</option>';}).join('')+'</select></div>'
   +'<div class="ctlv"><label for="f-qty">Quantity</label><div class="row" style="flex-wrap:nowrap"><input id="f-qty" type="number" inputmode="decimal" min="0" step="any" value="'+esc(state.qty)+'"><select id="f-unit" style="width:110px" aria-label="Unit"><option value="tonne"'+(state.unit==='tonne'?' selected':'')+'>tonnes</option><option value="kg"'+(state.unit==='kg'?' selected':'')+'>kg</option></select></div></div>'
   +'<div class="ctlv"><label>Report and horizon</label><div class="row"><div class="seg" role="group" aria-label="IPCC report">'+AR.map(function(a){return '<button type="button" data-ar="'+a[0]+'" aria-pressed="'+(state.ar===a[0])+'">'+a[1].split(' ')[0]+'</button>';}).join('')+'</div><div class="seg" role="group" aria-label="Time horizon">'+HZ.map(function(a){return '<button type="button" data-hz="'+a[0]+'" aria-pressed="'+(state.hz===a[0])+'">'+a[1]+'</button>';}).join('')+'</div></div></div></div>'+meth+'</div>';
  return '<div><h2>CO2e calculator</h2><p class="lead">Multiply the mass of a gas by its warming potential. The calculation is plain arithmetic, the same every time, and each result names the source behind its factor.</p></div><div class="grid g2" style="align-items:start">'+form+'<div class="card"><h3>Result</h3><div style="margin-top:10px">'+res+'</div></div></div>';
}
var WATCH=[
 {t:'GHG Protocol Corporate Standard revision',s:'Organizational boundaries are still under discussion (October 2026 minutes). The Scope 2 revision proposes hourly matching and deliverability for market-based claims. A consolidated draft Corporate Standard is expected for public consultation in Q2 2027, so the 2004 standard and 2015 Scope 2 Guidance are what apply today.',a:'Keep all three consolidation approaches and both Scope 2 methods, version each rule, and update when the final standard is published.',u:'https://ghgprotocol.org/public-consultations'},
 {t:'CCTS: iron and steel, fertilisers, trading start',s:'Iron and steel is a revised draft for 255 units (26 June 2026, FY 2026-27 only). Fertiliser has no targets. Refinery and textile targets were amended on 21 Sep 2026. CERC trading rules exist (27 Feb 2026) but the first certificates had not been issued in the latest source read (21 Oct 2026).',a:'Treat steel and fertiliser as not yet binding until a final notification is read at the Ministry. Re-check certificate issuance and trading start.',u:'https://pib.gov.in/PressReleasePage.aspx?PRID=2223703'},
 {t:'Energy Conservation Act: designated consumers',s:'FriVis now holds the sector thresholds from BEE\'s list (up to S.O. 2523(E), 6 June 2023). Later notifications were not read at BEE. A legal-update service reports a BEE notice of 29 Oct 2026 that sets 31 Dec 2026 as the deadline for annual energy consumption reports from 27 notified sectors (read in that summary, not on BEE\'s site).',a:'Re-read the BEE notified list before telling a plant it is or is not a designated consumer.',u:'https://beeindia.gov.in/sites/default/files/List%20of%20DCs%20for%20RCO_based%20on%20the%20threshold%20limit%20of%20energy%20consumption%20defined%20in%20EC%20Act%202001.pdf'},
 {t:'CBAM: downstream goods',s:'About 180 downstream steel and aluminium goods are proposed from 1 January 2028. The Council (12 June 2026) and Parliament (15 September 2026, 457 goods) have positions, and talks are pending. It is not law.',a:'Keep to the current goods list. Re-check after the talks end.',u:'https://oeil.europarl.europa.eu/oeil/en/document-summary?id=1879956'},
 {t:'CSRD: revised ESRS and voluntary standard',s:'The Commission adopted both delegated acts on 3 July 2026. Law-firm and audit-firm summaries report publication in the Official Journal on 21 September 2026: revised ESRS (2026/1563) in force from 10 November 2026 and applying to financial years from 1 January 2027; voluntary standard (2026/1560) in force three days after publication. The Official Journal text itself was not opened here.',a:'Confirm the text in EUR-Lex. Member states have about 12 months from 18 March 2026 to transpose Omnibus I.',u:'https://www.efrag.org/en/news-and-calendar/news/european-commission-publishes-delegated-act-on-revised-esrs-and-voluntary-sustainability-reporting'},
 {t:'BRSR Core: assurance standards',s:'The glide path (top 150 in FY 2023-24, top 250, top 500, then the top 1,000 in FY 2026-27) is confirmed by a SEBI document of July 2025 and by the text of the amended circular as reproduced on a tax-news site. The 30 January 2026 Master Circular was located but its own table was not read. ICAI is preparing assurance standards (press, September 2026).',a:'Read the glide-path table in the Master Circular itself before quoting it in a filing, and add the ICAI standard when published.',u:'https://www.sebi.gov.in/legal/master-circulars/jan-2026/master-circular-for-compliance-with-the-provisions-of-the-securities-and-exchange-board-of-india-listing-obligations-and-disclosure-requirements-regulations-2015-by-listed-entities_99432.html'},
 {t:'Renewable Consumption Obligation',s:'Section 14 obligation in force from 1 April 2024, amended 27 Sept 2025, with BEE operating procedures in draft. Targets are not loaded.',a:'Load the sector targets from the current notification.',u:'https://powermin.gov.in/en/content/rulesregulations-under-energy-conservation-act-2001'}
];
function viewIssues(){
  var held=[],single=[],none=[];
  DATA.gases.forEach(function(g){AR.forEach(function(a){HZ.forEach(function(hz){var c=cellOf(DATA,g.id,a[0],hz[0]);var it={g:g,a:a,hz:hz,c:c};if(c.status==='held')held.push(it);else if(c.status==='single')single.push(it);else if(c.status==='none')none.push(it);});});});
  function lab(i){return esc(i.g.name)+' · '+i.a[1].split(' ')[0]+' · '+i.hz[1];}
  var h='<div><h2>Open issues</h2><p class="lead">What FriVis could not settle, and what each item blocks. The calculator refuses on-hold values and warns on single-source ones.</p></div>';
  h+='<div class="card"><h3>Not built yet</h3><ul class="plain small" style="margin-top:8px"><li>Spend-based Scope 3 factors come from one source (US EPA, 2022 US dollars, 94 industries). They are not specific to India, and the exchange step is your input.</li><li>Process emissions (cement, steel, chemicals and similar), fugitive methane, land and livestock, wastewater, steam and heat, vehicle methane and nitrous oxide. The industry list flags each one and says what to collect.</li><li>Grid emission factors for any country except India (and for India only some years). Other countries need a factor and its source typed in.</li><li>Fuel factors come from the US EPA tables. The heat content of coal and other solid fuels differs by country and grade.</li><li>Rules of countries other than India and the EU, official filing templates (SEBI, EU CBAM registry, XBRL), SASB and ecoinvent (licensed), live meter or IoT feeds, scenario datasets, and assurance. These cannot be done inside a web page.</li><li>Reading uploaded documents. Only electricity-bill photos are read, by Claude, and you must check each figure.</li><li>Answers stay in this browser only, with several companies kept side by side. There are no accounts, no sharing between people and no role-based access.</li></ul></div>';
  h+='<div class="card"><h3>On hold ('+held.length+'): the calculator will not use these</h3><ul class="plain small" style="margin-top:10px">'+held.map(function(i){return '<li><strong>'+lab(i)+'</strong><br><span class="muted">'+esc(i.c.note)+'</span>'+(i.c.readings.length>1?'<ul class="plain">'+srcList(i.c.readings)+'</ul>':'')+'</li>';}).join('')+'</ul><p class="small" style="margin-top:12px"><strong>What settles all of these:</strong> the printed IPCC AR6 Table 7.15 (WGI Chapter 7, Section 7.6). The chapter text could be read only up to Section 7.5. Sending that page as a PDF or screenshot closes this.</p></div>';
  h+='<div class="card"><h3>One source only ('+single.length+'): usable, with a warning</h3><p class="tiny" style="margin-top:10px">'+single.map(lab).join(' · ')+'</p></div>';
  h+='<div class="card"><h3>Not loaded yet ('+none.length+')</h3><p class="tiny" style="margin-top:10px">'+none.map(lab).join(' · ')+'</p></div>';
  h+='<div class="card"><h3>Rules being revised or not fully checked</h3><p class="small muted" style="margin-top:8px">Last checked '+esc(F.CHECKED)+'. Reviewer: you, until a named owner is set.</p><ul class="plain small" style="margin-top:10px">'+WATCH.map(function(w){return '<li><strong>'+esc(w.t)+'</strong><br>'+esc(w.s)+'<br><span class="muted">Plan: '+esc(w.a)+'</span>'+(w.u?' <a href="'+esc(w.u)+'" target="_blank" rel="noopener noreferrer">Source</a>':'')+'</li>';}).join('')+'</ul></div>';
  h+='<div class="card"><h3>Gas sources read</h3><ul class="plain small" style="margin-top:10px">'+Object.keys(DATA.sources).map(function(k){var s=DATA.sources[k];return '<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.name)+'</a><br><span class="muted tiny">'+esc(s.tier)+' · '+esc(s.covers)+'</span></li>';}).join('')+'</ul></div>';
  return h;
}

/* ---------- coverage view ---------- */
var CSTAT={built:['Built','c-verified'],guided:['Guided','c-single'],ref:['Reference only','c-none'],learn:['Learning only','c-none'],gap:['Not built','c-held']};
function viewCoverage(){
  if(typeof COVERAGE==='undefined')return '<p>Coverage data is not loaded.</p>';
  var cnt={built:0,guided:0,ref:0,learn:0,gap:0},tot=0;
  COVERAGE.chapters.forEach(function(c){c.points.forEach(function(p){cnt[p[1]]++;tot++;});});
  var h='<div><h2>Coverage check</h2><p class="lead">Every one of the '+tot+' points in your 26-chapter list, and every layer of the blueprint, with an honest status. "Built" means FriVis calculates or produces it. "Guided" means FriVis asks for it, flags it, or says what to collect, but does not calculate it. "Reference only" means it is explained or listed in the reference library. "Learning only" means it is a concept to learn, not a software feature. "Not built" means it belongs in the software and is missing.</p></div>';
  h+='<div class="card"><h3>Summary of '+tot+' curriculum points</h3><div class="legend" style="margin-top:8px">'+Object.keys(cnt).map(function(k){return '<span class="chip '+CSTAT[k][1]+'">'+CSTAT[k][0]+': '+cnt[k]+'</span>';}).join('')+'</div></div>';
  h+='<div class="card"><h3>Blueprint: layers, engines and phases</h3><div class="tblwrap"><table><thead><tr><th>Item</th><th>Status</th><th>Note</th></tr></thead><tbody>'+COVERAGE.blueprint.map(function(b){return '<tr><td>'+esc(b[0])+'</td><td><span class="chip '+CSTAT[b[1]][1]+'">'+CSTAT[b[1]][0]+'</span></td><td class="small">'+esc(b[2])+'</td></tr>';}).join('')+'</tbody></table></div></div>';
  if(COVERAGE.landscape)h+='<div class="card"><h3>The reports and frameworks in the sustainability market</h3><p class="small">No tool can honestly claim to cover every report. This is the list of what FriVis covers and what it does not. It was put together from the curriculum and from the frameworks found in research, and may miss newer or local schemes.</p><div class="tblwrap"><table><thead><tr><th>Report or framework</th><th>Status</th><th>Note</th></tr></thead><tbody>'+COVERAGE.landscape.map(function(b){return '<tr><td class="small">'+esc(b[0])+'</td><td><span class="chip '+CSTAT[b[1]][1]+'">'+CSTAT[b[1]][0]+'</span></td><td class="small">'+esc(b[2])+'</td></tr>';}).join('')+'</tbody></table></div></div>';
  h+=COVERAGE.chapters.map(function(c){
    var n={built:0,guided:0,ref:0,learn:0,gap:0};c.points.forEach(function(p){n[p[1]]++;});
    return '<details class="card"><summary><strong>Chapter '+c.n+': '+esc(c.title)+'</strong> <span class="muted small">('+c.points.length+' points: '+Object.keys(n).filter(function(k){return n[k];}).map(function(k){return n[k]+' '+CSTAT[k][0].toLowerCase();}).join(', ')+')</span></summary><div class="tblwrap"><table><thead><tr><th>Point</th><th>Status</th><th>Where in FriVis</th></tr></thead><tbody>'+c.points.map(function(p){return '<tr><td class="small">'+esc(p[0])+'</td><td><span class="chip '+CSTAT[p[1]][1]+'">'+CSTAT[p[1]][0]+'</span></td><td class="small">'+esc(p[2]||'')+'</td></tr>';}).join('')+'</tbody></table></div></details>';
  }).join('');
  return h;
}
function viewGuide(){
  var h='<div><h2>Question guide</h2><p class="lead">Every question in the form, with what it means, where to find the answer, and what to do if you do not have it. The same text opens under each question while you fill the form.</p>';
  F.STAGES.forEach(function(s){
    var qs=F.Q.filter(function(q){return q.stage===s.id&&q.type!=='note'&&REFS[q.id];});
    if(!qs.length)return;
    h+='<h3 style="margin-top:22px">'+esc(s.name)+'</h3>'+qs.map(function(q){var R=REFS[q.id];
      return '<details class="card"><summary><strong>'+esc(q.label)+'</strong></summary><div class="refbody">'
       +(R.w?'<p><strong>What it means.</strong> '+esc(R.w)+'</p>':'')+(R.f?'<p><strong>Where to find it.</strong> '+esc(R.f)+'</p>':'')+(R.n?'<p><strong>If you do not have it.</strong> '+esc(R.n)+'</p>':'')
       +(R.o?'<dl class="refopts">'+Object.keys(R.o).map(function(k){return '<dt>'+esc(k)+'</dt><dd>'+esc(R.o[k])+'</dd>';}).join('')+'</dl>':'')+'</div></details>';}).join('');
  });
  return h+'</div>';
}
var REFTABS=[['rules','Rules register',viewRules],['guide','Question guide',viewGuide],['gases','Gas library',viewGases],['calculator','CO2e calculator',viewCalc],['coverage','Coverage check',viewCoverage],['issues','Open issues',viewIssues]];
/* ---------- downloads and uploads ---------- */
function dlError(err){var c=err&&err.code;return c==='declined'?'The download was cancelled.':c==='rate_limited'?'Another download prompt is open. Wait a moment and try again.':c==='host_unavailable'?'This app cannot save files. Open the page in a browser to download.':'The download did not go through. Try again, or use "Copy report as text".';}
function savePdf(sel){
  var rep,out,key=sel||state.a.g_report||'energy';
  try{rep=repSel(key);out=PDFW.build(rep);}catch(e){state.dlMsg='The PDF could not be built: '+e.message;render();return;}
  var name='frivis-'+slug(state.a.c_name)+'-'+slug(key)+'-'+slug(state.a.g_period)+'.pdf';
  state.dlMsg='';
  saveFile(name,new Blob([out.bytes],{type:'application/pdf'}),'application/pdf','Saved '+name+' ('+out.pages+' pages).');
}
function saveCsv(sel){
  var rep,key=sel||state.a.g_report||'energy';
  try{rep=repSel(key);}catch(e){state.dlMsg='The file could not be built: '+e.message;render();return;}
  var name='frivis-'+slug(state.a.c_name)+'-'+slug(key)+'-calculation-lines.csv';
  state.dlMsg='';
  saveFile(name,R.toCsv(rep),'text/csv','Saved '+name+'.');
}
function doCopy(sel){
  var rep,txt;try{rep=repSel(sel||state.a.g_report||'energy');txt=R.toText(rep);}catch(e){return;}
  function fail(){state.copyText='fail';render();setTimeout(function(){var b=document.getElementById('copybox');if(b){b.focus();b.select();}},0);}
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(function(){state.copyText='ok';render();},fail);}
    else fail();
  }catch(e){fail();}
}
function doUpload(id,file){
  if(!state.assets||!file)return;
  state.upMsg='Uploading '+file.name+'...';render();
  state.assets.upload(file).then(function(res){
    var ev=JSON.parse(JSON.stringify(state.a.ev||{}));ev[id]=ev[id]||{};ev[id].files=(ev[id].files||[]).concat([{id:res.id,url:res.url,name:file.name,size:res.sizeBytes||file.size}]);
    if(!ev[id].status)ev[id].status='have';
    quietSet('ev',ev);state.upMsg='Attached '+file.name+'.';render();
  },function(err){state.upMsg='The file was not uploaded ('+((err&&(err.message||err.code))||'error')+'). Only PDF, images, CSV and text up to 20 MB are accepted, and only some viewers may upload.';render();});
}

