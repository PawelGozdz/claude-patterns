#!/usr/bin/env node
// scripts/gate-after-verifier-report.mjs — K5 z TASK-ORC-VERIFY-SAMPLING-001: co bramka końcowa łapie po GO weryfikatorów warstw.
//
// Tylko odczyt `telemetry/events/*.jsonl` (proces `orchestrate`). Bramka końcowa startuje dopiero, gdy każda warstwa zamknęła się GO
// (albo GO_WITH_GAPS), więc KAŻDY jej NO_GO jest „po GO weryfikatora”. Skrypt liczy to, co zdarzenia faktycznie niosą:
//   - `step.ruleHits[].ruleId` kroków roli `gate` z wynikiem `no_go` (pole od 2026-11-11, TASK-OBS-018): ile kroków i przebiegów na regułę;
//   - pokrycie: ile NO_GO ma pole `ruleHits` (brak pola = agent nie raportował), ile z nich tylko `new` (ustalenie bez znanej reguły);
//   - przypisanie do warstw z `step.blamed` / `step.unblamed` (TASK-OBS-012): 1 warstwa, ≥2 warstwy, nieprzypisane, brak pola.
// Zdarzenie NIE niesie tekstu powodu NO_GO ani przypisania reguła → warstwa; skrypt niczego z tego nie zgaduje.
//
// Użycie: node scripts/gate-after-verifier-report.mjs [--dir <katalog zdarzeń>] [--months 2026-10,2026-11] [--json]
// Domyślnie katalog zdarzeń to `telemetry/events` tego repo (albo CLAUDE_TELEMETRY_DIR, jak w pozostałych skryptach telemetrii).

import fs from 'node:fs';
import path from 'node:path';
import { eventsDir } from './lib/telemetry-events.mjs';

const GATE_STEP = /^final/;

function parseArgs(argv) {
  const out = { dir: null, months: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir') out.dir = argv[++i];
    else if (argv[i] === '--months') out.months = String(argv[++i] || '').split(',').filter(Boolean);
    else if (argv[i] === '--json') out.json = true;
  }
  return out;
}

export function readGateEvents(dir, months) {
  const files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f) && (!months || months.includes(f.slice(0, 7)))).sort();
  const events = [];
  for (const f of files) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (e && e.process === 'orchestrate' && e.kind === 'step.end' && e.step && e.step.role === 'gate' && GATE_STEP.test(e.step.id || '')) events.push(e);
    }
  }
  return { files, events };
}

const layerClass = (s) => {
  const b = s.blamed;
  const u = s.unblamed || 0;
  if (!Array.isArray(b)) return 'brak pola blamed';
  if (b.length === 1 && !u) return '1 warstwa, 0 nieprzypisanych';
  if (b.length >= 2 && !u) return '>=2 warstwy, 0 nieprzypisanych';
  if (b.length >= 1) return 'warstwa(y) + nieprzypisane';
  return u ? 'tylko nieprzypisane' : 'puste (0 warstw, 0 nieprzypisanych)';
};

export function summarize(events) {
  const noGo = events.filter((e) => e.outcome === 'no_go');
  const withHits = noGo.filter((e) => Array.isArray(e.step.ruleHits));
  const byRule = new Map();
  for (const e of withHits) {
    for (const id of new Set(e.step.ruleHits.map((h) => h.ruleId))) {
      const r = byRule.get(id) || { ruleId: id, steps: 0, runs: new Set() };
      r.steps++;
      r.runs.add(`${e.project}|${e.runId}`);
      byRule.set(id, r);
    }
  }
  const layers = {};
  for (const e of noGo) layers[layerClass(e.step)] = (layers[layerClass(e.step)] || 0) + 1;
  const nonEmpty = withHits.filter((e) => e.step.ruleHits.length);
  return {
    gateSteps: events.length,
    noGoSteps: noGo.length,
    noGoRuns: new Set(noGo.map((e) => `${e.project}|${e.runId}`)).size,
    noGoWithRuleHitsField: withHits.length,
    noGoWithRuleHitsRuns: new Set(withHits.map((e) => `${e.project}|${e.runId}`)).size,
    noGoOnlyNew: nonEmpty.filter((e) => e.step.ruleHits.every((h) => h.ruleId === 'new')).length,
    noGoNonEmptyRuleHits: nonEmpty.length,
    firstRuleHitsTs: withHits.map((e) => e.ts).sort()[0] || null,
    layerAttribution: layers,
    rules: [...byRule.values()].map((r) => ({ ruleId: r.ruleId, steps: r.steps, runs: r.runs.size })).sort((a, b) => b.steps - a.steps || a.ruleId.localeCompare(b.ruleId)),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  const dir = args.dir || eventsDir();
  const { files, events } = readGateEvents(dir, args.months);
  const s = summarize(events);
  if (args.json) {
    process.stdout.write(JSON.stringify({ files, ...s }, null, 2) + '\n');
  } else {
    process.stdout.write(`pliki: ${files.join(', ') || '(brak)'}\n`);
    process.stdout.write(`kroki bramki końcowej: ${s.gateSteps}; NO_GO: ${s.noGoSteps} w ${s.noGoRuns} przebiegach\n`);
    process.stdout.write(`NO_GO z polem ruleHits: ${s.noGoWithRuleHitsField} (${s.noGoWithRuleHitsRuns} przebiegów), od ${s.firstRuleHitsTs}; niepuste: ${s.noGoNonEmptyRuleHits}, same \`new\`: ${s.noGoOnlyNew}\n`);
    process.stdout.write('przypisanie do warstw (step.blamed/unblamed), wszystkie NO_GO:\n');
    for (const [k, v] of Object.entries(s.layerAttribution)) process.stdout.write(`  ${k}: ${v}\n`);
    process.stdout.write('reguły (kroki / przebiegi):\n');
    for (const r of s.rules) process.stdout.write(`  ${r.ruleId}: ${r.steps} / ${r.runs}\n`);
  }
}
