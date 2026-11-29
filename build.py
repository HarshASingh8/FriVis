"""Rebuilds ../index.html from the source files in this folder.

Needs Python 3 only (no other installs).
  python build.py              writes ../index.html
  python build.py other.html   writes the file you name
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))

def read(name):
    with open(os.path.join(HERE, name), encoding='utf-8') as f:
        return f.read()

template = read('template.html')
data = json.loads(read('gwp.json'))
coverage = json.loads(read('coverage.json'))

APP_PARTS = ['old_parts.js', 'app1_core.js', 'app2_auth.js', 'app3_home.js', 'app4_data.js',
             'app5_plant.js', 'app6_audit.js', 'app7_reports.js', 'app8_comply.js', 'app9_events.js']
APP = '\n'.join(read(n) for n in APP_PARTS)

parts = {
    '/*DATA*/': 'var DATA = ' + json.dumps(data, separators=(',', ':')) + ';',
    '/*CORE*/': read('core.js'), '/*COUNTRIES*/': read('countries.js'), '/*TAXONOMY*/': read('taxonomy.js'),
    '/*FACTORS*/': read('factors.js'), '/*FRAMEWORKS*/': read('frameworks.js'), '/*EEIO*/': read('eeio.js'),
    '/*MODS*/': read('mods.js'), '/*ECM*/': read('ecm.js'), '/*CALC*/': read('calc.js'), '/*FLOW*/': read('flow.js'),
    '/*REPORT*/': read('report.js'), '/*PDF*/': read('pdf.js'), '/*REFS*/': read('refs.js'), '/*DASH*/': read('dash.js'),
    '/*COVERAGE*/': 'var COVERAGE = ' + json.dumps(coverage, separators=(',', ':')).replace('<', '\\u003c') + ';',
    '/*NET*/': read('net.js'), '/*STORE*/': read('store.js'), '/*BILLS*/': read('bills.js'), '/*CERTS*/': read('certs.js'),
    '/*DEMO*/': read('demo.js'), '/*APP*/': APP,
}
html = template
for key, value in parts.items():
    assert '</script>' not in value, key + ' contains a closing script tag'
    html = html.replace(key, value, 1)
css = read('ui.css')
assert '</style>' not in css
html = html.replace('/*UICSS*/', css, 1)

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print(len(html), 'characters written to', os.path.abspath(out))
