# FriVis source

`../index.html` is generated from these files. Do not edit `index.html` directly; change a source file, then rebuild.

## Rebuild

Needs Python 3 only.

    python build.py            # writes ../index.html
    python build.py test.html  # writes a file you name

The build joins the pieces into one self-contained page: no external scripts, fonts or images.

## What is where

| File | What it holds |
|---|---|
| `template.html` | Page shell with placeholders |
| `ui.css` | All styling |
| `core.js`, `calc.js` | Calculation engine for Scope 1, 2 and 3 |
| `factors.js`, `eeio.js`, `gwp.json` | Emission factors with sources, spend-based factors, warming potentials |
| `flow.js` | Question rooms and the applicability rules, with sources and the date each was checked |
| `report.js`, `pdf.js` | Reports, assumptions and status section, PDF writer |
| `net.js` | Plant network engine and sector starting points |
| `ecm.js`, `mods.js` | Energy measures and the other calculation modules |
| `bills.js`, `certs.js` | Bill reading and certificate readiness |
| `store.js` | Company accounts, encryption, backup |
| `refs.js`, `taxonomy.js`, `countries.js`, `frameworks.js` | Reference text, industries, countries, framework tables |
| `old_parts.js`, `app1_core.js` to `app9_events.js` | The screens |
| `coverage.json` | Which of the 217 curriculum topics are built, guided, taught or not built |
| `demo.js` | The sample company |
| `test_*.js` | Automated checks. Run with Node, for example `node test_calc.js` |

## Keeping the rules current

Rules live in `flow.js`. Each has a state, a source list and a "watch" note. When a notice changes, edit the rule and its watch text, update the `CHECKED` date near the top of `flow.js`, rebuild and run `node test_compliance.js`.
