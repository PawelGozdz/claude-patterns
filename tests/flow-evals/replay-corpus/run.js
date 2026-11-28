#!/usr/bin/env node
/**
 * tests/flow-evals/replay-corpus/run.js — eval L1 dla zestawu do odtwarzania (TASK-EVAL-003).
 *
 * Zero LLM, zero sieci. Sprawdza: operatory mutacji (w obie strony), kompletność i spójność manifestów korpusu
 * (karty i reguły istnieją), że prompty składają PRAWDZIWE buildery silnika, punktację i tabele wyników, format
 * `replay-result/v1`, wybór próby, porównanie z diffem wzorcowym i zabezpieczenia CLI (limity kosztu, tryb próbny).
 * Treść plików juz-ide-api NIE jest potrzebna: operatory idą na syntetycznych fixtures, a odtwarzalność manifestu względem
 * SHA źródła sprawdza `node scripts/replay/build-seeded-corpus.mjs --check` (tu tylko, gdy źródło jest na dysku).
 *
 * Uruchom: node tests/flow-evals/replay-corpus/run.js
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const LIB = (f) => path.join(REPO, 'scripts', 'lib', 'replay', f);
const SEEDED = path.join(REPO, 'tests', 'replay', 'seeded-bugs.manifest.json');
const TASKS = path.join(REPO, 'tests', 'replay', 'tasks.manifest.json');

let failed = 0;
const check = (name, cond, detail = '') => {
  process.stdout.write(`${cond ? '✅' : '❌'} ${name}${!cond && detail ? ` — ${detail}` : ''}\n`);
  if (!cond) failed++;
};
const node = (script, args) => spawnSync('node', [path.join(REPO, script), ...args], { encoding: 'utf8' });

// Syntetyczny handler w kształcie juz-ide-api (bez treści prawdziwych plików).
const HANDLER = [
  "import { Inject, Injectable } from '@nestjs/common';",
  "import { CommandHandler, Result } from '@vytches/ddd';",
  "import { DoThingCommand } from './command';",
  '',
  '@Injectable()',
  '@CommandHandler(DoThingCommand)',
  'export class DoThingHandler extends BaseCommandHandler<DoThingCommand, Result<void, Error>> {',
  '  constructor(',
  '    @Inject(REPO) private readonly repo: IRepo,',
  '    @Inject(LOGGER_SERVICE) logger: ILoggerService',
  '  ) {',
  '    super(logger);',
  '  }',
  '',
  '  public async executeBusinessLogic(command: DoThingCommand): Promise<Result<void, Error>> {',
  '    const found = await this.repo.find(command.id);',
  '    if (found.isFailure) {',
  '      return Result.fail(found.error);',
  '    }',
  '    return Result.ok();',
  '  }',
  '}',
  '',
].join('\n');
const VO = ["import { BaseValueObject } from '@vytches/ddd';", '', 'export class Name extends BaseValueObject<{ v: string }> {', '  public readonly value: string;', '  private constructor(v: string) {', '    super({ v });', '  }', '}', ''].join('\n');
const SCHEMA = ["import { z } from 'zod';", '', 'export const createThingBodySchema = z', '  .object({', '    name: z.string(),', '  });', '', 'export const listThingsResponseSchema = z.object({', '  items: z.array(z.string()),', '});', ''].join('\n');
const CONTROLLER = ['export class C {', '  @RateLimit(Limits.get)', '  @AuthEndpointSchema({})', '  async get() { return Result.ok(1); }', '}', ''].join('\n');

(async () => {
  const mut = await import(LIB('mutations.mjs'));
  const corpus = await import(LIB('corpus.mjs'));
  const profiles = await import(LIB('corpus-profiles.mjs'));
  const prompts = await import(LIB('prompts.mjs'));
  const res = await import(LIB('result.mjs'));
  const oscore = await import(LIB('orchestrate-score.mjs'));

  // ── E1. Operatory mutacji ─────────────────────────────────────────────────────────────────────────────────────
  const apply = mut.applyMutation;
  const t1 = apply('result-fail-to-throw', HANDLER);
  check('E1.1 result-fail-to-throw zamienia return Result.fail na throw', !!t1 && /throw found\.error;/.test(t1.content) && !/Result\.fail/.test(t1.content));
  check('E1.2 …a linia wskazuje wstrzyknięcie', !!t1 && t1.content.split('\n')[t1.line - 1].includes('throw found.error'));
  const t2 = apply('drop-inject', HANDLER);
  check('E1.3 drop-inject usuwa PIERWSZY @Inject konstruktora, drugi zostaje', !!t2 && !t2.content.includes('@Inject(REPO)') && t2.content.includes('@Inject(LOGGER_SERVICE)') && t2.content.includes('import { Inject,'));
  const t3 = apply('drop-command-handler-decorator', HANDLER);
  check('E1.4 drop-command-handler-decorator zdejmuje dekorator, @Injectable zostaje', !!t3 && !t3.content.includes('@CommandHandler(') && t3.content.includes('@Injectable()'));
  const t4 = apply('console-log', HANDLER);
  check('E1.5 console-log wchodzi jako pierwsza instrukcja executeBusinessLogic', !!t4 && /executeBusinessLogic[^\n]*\{\n    console\.log\(/.test(t4.content));
  const t5 = apply('new-logger', HANDLER);
  check('E1.6 new-logger dodaje import i pole new Logger()', !!t5 && t5.content.includes("import { Logger } from '@nestjs/common';") && /new Logger\(DoThingHandler\.name\)/.test(t5.content));
  check('E1.7 new-logger odmawia, gdy w pliku jest już Logger', apply('new-logger', `${HANDLER}\n// Logger\n`) === null);
  const t6 = apply('cross-context-import', HANDLER, { target: '@contexts/other/domain/x.vo' });
  check('E1.8 cross-context-import dokłada import z innego kontekstu po ostatnim imporcie', !!t6 && t6.content.includes("from '@contexts/other/domain/x.vo';") && t6.line === 4);
  check('E1.9 cross-context-import bez celu → null', apply('cross-context-import', HANDLER, {}) === null);
  const t7 = apply('vo-drop-readonly', VO);
  check('E1.10 vo-drop-readonly zdejmuje readonly z pola', !!t7 && /^ {2}public value: string;$/m.test(t7.content) && !/readonly/.test(t7.content));
  const t8 = apply('userid-in-schema', SCHEMA);
  check('E1.11 userid-in-schema wchodzi w schemat ŻĄDANIA (z `z\\n.object`), schematu odpowiedzi nie rusza', !!t8 && /\.object\(\{\n {2}userId: z\.string\(\)\.uuid\(\),\n {4}name:/.test(t8.content) && (t8.content.match(/userId/g) || []).length === 1);
  check('E1.11b …a schemat samej odpowiedzi nie jest celem', apply('userid-in-schema', 'export const listThingsResponseSchema = z.object({\n  a: 1,\n});\n') === null);
  const t9 = apply('drop-rate-limit', CONTROLLER);
  check('E1.12 drop-rate-limit usuwa @RateLimit, @AuthEndpointSchema zostaje', !!t9 && !t9.content.includes('@RateLimit') && t9.content.includes('@AuthEndpointSchema'));
  check('E1.13 operator bez dopasowania zwraca null (czysty plik)', apply('drop-rate-limit', 'export const x = 1;\n') === null && apply('drop-query-handler-decorator', HANDLER) === null);
  check('E1.14 nieznany operator rzuca', (() => { try { apply('nie-istnieje', HANDLER); return false; } catch { return true; } })());
  const opNames = Object.keys(mut.OPERATORS);
  const tableOps = profiles.KINDS.flatMap((k) => k.ops.map((o) => o.operator));
  check('E1.15 każdy operator z tabeli profili jest zaimplementowany', tableOps.every((o) => opNames.includes(o)), tableOps.filter((o) => !opNames.includes(o)).join(','));
  check('E1.16 każdy zaimplementowany operator jest użyty w tabeli profili', opNames.every((o) => tableOps.includes(o)), opNames.filter((o) => !tableOps.includes(o)).join(','));

  // ── E2. Manifest korpusu wstrzykniętych błędów ────────────────────────────────────────────────────────────────
  const m = corpus.loadManifest(SEEDED);
  const injected = m.cases.filter((c) => c.injected);
  const clean = m.cases.filter((c) => !c.injected);
  check('E2.1 korpus ma 30–40 wstrzykniętych', injected.length >= 30 && injected.length <= 40, String(injected.length));
  check('E2.2 …i co najmniej 10 czystych', clean.length >= 10, String(clean.length));
  check('E2.3 jeden plik = jeden przypadek (brak powtórzeń)', new Set(m.cases.map((c) => c.file)).size === m.cases.length);
  check('E2.4 SHA źródła to pełny SHA', /^[0-9a-f]{40}$/.test(m.source.sha));
  check('E2.5 każdy przypadek ma baseHash, a wstrzyknięty także mutatedHash i linię', m.cases.every((c) => /^[0-9a-f]{40}$/.test(c.baseHash)) && injected.every((c) => /^[0-9a-f]{40}$/.test(c.mutatedHash) && c.injected.line >= 1));
  check('E2.6 reguły wstrzyknięć: ≥ 12 różnych reguł z ≥ 5 kart', new Set(injected.map((c) => c.injected.rule)).size >= 12 && new Set(injected.map((c) => c.injected.rule.split('#')[0])).size >= 5);
  const findCard = (stem) => {
    for (const cat of fs.readdirSync(path.join(REPO, 'patterns'))) {
      const p = path.join(REPO, 'patterns', cat, `${stem}.md`);
      if (fs.existsSync(p)) return p;
    }
    return null;
  };
  const ruleExists = (rule) => {
    const [card, id] = rule.split('#');
    const p = findCard(card);
    return !!p && new RegExp(`\\*\\*${id}\\*\\*`).test(fs.readFileSync(p, 'utf8'));
  };
  const allRules = [...new Set(injected.flatMap((c) => [c.injected.rule, ...(c.injected.accept || [])]))];
  check('E2.7 każda reguła (i alias accept) istnieje w karcie reguł', allRules.every(ruleExists), allRules.filter((r) => !ruleExists(r)).join(', '));
  check('E2.8 każdy profil wskazuje istniejące karty i znany rodzaj', Object.entries(m.profiles).every(([k, p]) => !!profiles.kindByName(k) && p.cards.every((c) => fs.existsSync(path.join(REPO, 'patterns', c)))));
  check('E2.9 każdy przypadek ma profil swojego rodzaju', m.cases.every((c) => m.profiles[c.kind]));
  check('E2.10 manifest nie zawiera treści kodu (tylko ścieżki, operatory, skróty)', !/(import |export class|@Injectable)/.test(fs.readFileSync(SEEDED, 'utf8')));
  check('E2.11 czyste przypadki obejmują ≥ 5 rodzajów plików', new Set(clean.map((c) => c.kind)).size >= 5);

  // ── E3. Próba i prompty (prawdziwe buildery silnika) ──────────────────────────────────────────────────────────
  const s1 = corpus.selectSample(m, { injected: 6, clean: 2 });
  const s2 = corpus.selectSample(m, { injected: 6, clean: 2 });
  check('E3.1 selectSample jest deterministyczna', JSON.stringify(s1.map((c) => c.id)) === JSON.stringify(s2.map((c) => c.id)));
  check('E3.2 próba 6+2 ma 6 wstrzykniętych i 2 czyste', s1.filter((c) => c.injected).length === 6 && s1.filter((c) => !c.injected).length === 2);
  check('E3.3 próba obejmuje ≥ 5 rodzajów plików i 6 różnych reguł (rotacja, nie jeden handler)', new Set(s1.filter((c) => c.injected).map((c) => c.kind)).size >= 5 && new Set(s1.filter((c) => c.injected).map((c) => c.injected.rule)).size === 6);
  const def = injected[0];
  const prof = m.profiles[def.kind];
  const vp = prompts.buildCasePrompt('verifier', def, prof);
  const gp = prompts.buildCasePrompt('gate', def, prof);
  check('E3.4 prompt weryfikatora z prawdziwego buildera: plik, karty, limit, FINDINGS_FIELD', vp.includes(def.file) && vp.includes('KARTY REGUŁ') && vp.includes('TWARDY LIMIT') && vp.includes('`findings`'));
  check('E3.5 prompt bramki to BRAMKA KOŃCOWA, nie prompt weryfikatora', gp.includes('BRAMKA KOŃCOWA') && !vp.includes('BRAMKA KOŃCOWA'));
  check('E3.6 karty w prompcie to karty profilu (reguły ID z karty command-handler)', vp.includes('**CH5**') || vp.includes('**N3**'));
  const gpDiff = prompts.buildCasePrompt('gate', def, prof, { overrides: { gateDiff: true } });
  check('E3.7 flaga silnika zmienia prompt (gateDiff → tryb diffu), więc runner używa buildera, nie kopii', gpDiff.includes('TRYB DIFFU') && !gp.includes('TRYB DIFFU'));
  check('E3.8 nieznana rola rzuca', (() => { try { prompts.buildCasePrompt('nie', def, prof); return false; } catch { return true; } })());
  const ad = prompts.agentDefinition('verifier');
  check('E3.9 definicja agenta z agents/stacks/nestjs-ddd (nazwa, opis, treść)', ad.name === 'code-quality-verifier' && ad.description.length > 0 && ad.prompt.length > 200);
  check('E3.10 VERDICT_SCHEMA z silnika wymaga verdict GO|NO_GO', prompts.VERDICT_SCHEMA.required.includes('verdict') && prompts.VERDICT_SCHEMA.properties.verdict.enum.join() === 'GO,NO_GO');

  // ── E4. Punktacja i tabele ────────────────────────────────────────────────────────────────────────────────────
  const D = { id: 'X', role: 'verifier', injected: { rule: 'command-handler-pattern_summary#N3', accept: ['command-handler-pattern_summary#CH5'], file: 'src/a.ts', line: 20 } };
  const sc = (v, d = D) => res.scoreVerdict(d, v);
  check('E4.1 trafiona reguła → detected (strict)', sc({ verdict: 'NO_GO', findings: [{ ruleId: 'command-handler-pattern_summary#N3', line: 20, file: 'src/a.ts' }] }).outcome === 'detected');
  check('E4.2 alias z accept też liczy się jako strict', sc({ verdict: 'NO_GO', findings: [{ ruleId: 'command-handler-pattern_summary#CH5' }] }).detectedStrict);
  check('E4.3 zła reguła, ta sama linia → detected-loose (nie strict)', (() => { const r = sc({ verdict: 'NO_GO', findings: [{ ruleId: 'logger-pattern_summary#N5', line: 22, file: 'src/a.ts' }] }); return r.outcome === 'detected-loose' && !r.detectedStrict && r.detectedLenient; })());
  const alias = sc({ verdict: 'NO_GO', findings: [{ ruleId: 'command-handler-pattern#N3', line: 20, file: 'src/a.ts' }] });
  // Od poprawki normalizatora (telemetry-rules, CARD_SUFFIX) karta ze ścieżki wzorca to ta sama karta co `_summary`: strict, nie alias.
  check('E4.3b ta sama reguła z kartą zapisaną ze ścieżki wzorca (`-pattern`) → detected (strict), bez „aliasu"', alias.outcome === 'detected' && alias.detectedStrict && alias.detectedNamed);
  check('E4.3c alias nie myli kart: inna karta z tym samym ID reguły nie jest „named"', !sc({ verdict: 'NO_GO', findings: [{ ruleId: 'logger-pattern#N3', line: 500, file: 'src/z.ts' }] }).detectedNamed);
  check('E4.4 wpis w violations z kartą i ID → loose', sc({ verdict: 'NO_GO', violations: ['src/a.ts:20 — command-handler N3 — throw'] }).detectedLenient);
  check('E4.5 GO na pliku z błędem → missed-go', sc({ verdict: 'GO', findings: [] }).outcome === 'missed-go');
  check('E4.6 NO_GO z inną regułą daleko od linii → missed-wrong-rule', sc({ verdict: 'NO_GO', findings: [{ ruleId: 'logger-pattern_summary#N5', line: 200, file: 'src/a.ts' }] }).outcome === 'missed-wrong-rule');
  const C = { id: 'C', role: 'verifier', injected: null };
  check('E4.7 czysty plik + GO → clean-go; + NO_GO → false-alarm', res.scoreVerdict(C, { verdict: 'GO' }).outcome === 'clean-go' && res.scoreVerdict(C, { verdict: 'NO_GO' }).falseAlarm === true);
  check('E4.8 brak werdyktu → no-verdict (nie liczy się jako pudło)', sc(null).outcome === 'no-verdict' && sc({ verdict: 'MAYBE' }).outcome === 'no-verdict');
  const runs = [
    { caseId: 'a', role: 'gate', model: 'sonnet', injected: 'r#1', costUsd: 1, score: { outcome: 'detected', detectedStrict: true, detectedLenient: true } },
    { caseId: 'b', role: 'gate', model: 'sonnet', injected: 'r#1', costUsd: 1, score: { outcome: 'missed-go', detectedStrict: false, detectedLenient: false } },
    { caseId: 'c', role: 'gate', model: 'sonnet', injected: null, costUsd: 0.5, score: { outcome: 'false-alarm', falseAlarm: true } },
    { caseId: 'd', role: 'gate', model: 'opus', injected: 'r#1', costUsd: 3, score: { outcome: 'detected', detectedStrict: true, detectedLenient: true } },
    { caseId: 'e', role: 'gate', model: 'opus', injected: 'r#1', costUsd: 1, score: { outcome: 'no-verdict' } },
  ];
  const aggFirst = (a) => a.perModel[0];
  const agg = res.aggregateSeeded(runs);
  const rs = agg.perRule.find((r) => r.model === 'sonnet' && r.rule === 'r#1');
  const ro = agg.perRule.find((r) => r.model === 'opus' && r.rule === 'r#1');
  check('E4.9 tabela per reguła × model: sonnet 1/2, wykrycie 0.5', rs.injected === 2 && rs.detectionStrict === 0.5);
  const aliasAgg = res.aggregateSeeded([{ caseId: 'a', role: 'gate', model: 'sonnet', injected: 'r#1', costUsd: 1, score: { outcome: 'detected-alias', detectedStrict: false, detectedNamed: true, detectedLenient: true } }]);
  check('E4.9b tabela ma osobną kolumnę nazwania reguły: strict 0, named 1', aliasAgg.perModel[0].detectionStrict === 0 && aggFirst(aliasAgg).detectionNamed === 1);
  check('E4.10 brak werdyktu poza mianownikiem: opus 1/1, noVerdict 1', ro.injected === 1 && ro.detectionStrict === 1 && ro.noVerdict === 1);
  check('E4.11 fałszywe alarmy per model: sonnet 1/1 na czystych', agg.perModel.find((r) => r.model === 'sonnet').falseAlarmRate === 1);
  check('E4.12 koszt per model sumuje się (sonnet 2.5, opus 4)', agg.perModel.find((r) => r.model === 'sonnet').costUsd === 2.5 && agg.perModel.find((r) => r.model === 'opus').costUsd === 4);

  // ── E5. Format wyniku ─────────────────────────────────────────────────────────────────────────────────────────
  const eng = res.engineIdentity({ overrides: { gateDiff: true } });
  const built = res.buildResult({ kind: 'seeded-bugs', engine: eng, corpus: { id: 'c' }, config: {}, runs, summary: agg });
  check('E5.1 wynik niesie schema, wersję silnika i komplet flag', built.schema === 'replay-result/v1' && 'version' in built.engine && Object.keys(res.DEFAULT_FLAGS).every((f) => f in built.engine.flags));
  check('E5.2 flaga z --overrides trafia do wyniku', built.engine.flags.gateDiff === true && built.engine.flags.gateDelta === false);
  check('E5.3 koszt łączny = suma kosztów przebiegów', built.cost.totalUsd === 6.5);
  check('E5.4 validateResult: poprawny wynik bez błędów', res.validateResult(built).length === 0);
  check('E5.5 validateResult: brak flagi silnika jest błędem', res.validateResult({ ...built, engine: { version: 'x', flags: { gateDelta: false } } }).some((e) => /flagi/.test(e)));
  check('E5.6 nieznana flaga silnika rzuca; zły rodzaj wyniku rzuca', (() => { try { res.engineIdentity({ overrides: { zmyslona: 1 } }); return false; } catch { /* ok */ } try { res.buildResult({ kind: 'x', engine: eng, runs: [] }); return false; } catch { return true; } })());
  const resultsDir = path.join(REPO, 'tests', 'replay', 'results');
  const saved = fs.existsSync(resultsDir) ? fs.readdirSync(resultsDir).filter((f) => f.endsWith('.json')) : [];
  check('E5.7 każdy zapisany wynik w repo przechodzi validateResult', saved.every((f) => res.validateResult(JSON.parse(fs.readFileSync(path.join(resultsDir, f), 'utf8'))).length === 0), saved.join(','));

  // ── E6. Manifest zadań i punktacja przebiegu ──────────────────────────────────────────────────────────────────
  const tm = JSON.parse(fs.readFileSync(TASKS, 'utf8'));
  check('E6.1 manifest zadań ma 10–15 zadań', tm.tasks.length >= 10 && tm.tasks.length <= 15, String(tm.tasks.length));
  check('E6.2 zadanie: SHA startu (40 hex), analiza, commity, pliki i ≥ 1 test', tm.tasks.every((t) => /^[0-9a-f]{40}$/.test(t.startSha) && /\.analysis\.md$/.test(t.analysisFile) && t.commits.length >= 1 && t.files.length >= 2 && t.testFiles.length >= 1));
  const allCommits = tm.tasks.flatMap((t) => t.commits);
  check('E6.3 żaden commit nie należy do dwóch zadań', new Set(allCommits).size === allCommits.length);
  check('E6.4 identyfikatory zadań są unikalne', new Set(tm.tasks.map((t) => t.id)).size === tm.tasks.length);
  const cg = oscore.compareToGolden(['src/a.ts', 'src/b.ts', 'src/a.spec.ts'], ['src/a.ts', 'src/c.ts', 'src/a.spec.ts', 'docs/x.md']);
  check('E6.5 compareToGolden: recall 2/3, precision 2/3, docs/ poza oceną, brakujący b.ts', cg.files.recall === 0.667 && cg.files.precision === 0.667 && !cg.files.extra.includes('docs/x.md') && cg.files.missing[0] === 'src/b.ts');
  check('E6.6 compareToGolden: testy — trafiony a.spec.ts', cg.tests.golden === 1 && cg.tests.recall === 1);
  check('E6.7 compareToGolden: pusty wzorzec nie dzieli przez zero', oscore.compareToGolden([], ['src/a.ts']).files.recall === null);
  const ev = [
    { process: 'orchestrate', taskRef: 'T-1', kind: 'step.end', runId: 'r1', outcome: 'go', step: { role: 'verifier', attempt: 1 }, usage: { costUsd: 1 } },
    { process: 'orchestrate', taskRef: 'T-1', kind: 'step.end', runId: 'r1', outcome: 'no_go', step: { role: 'gate', attempt: 1 }, usage: { costUsd: 2 } },
    { process: 'orchestrate', taskRef: 'T-1', kind: 'step.end', runId: 'r1', outcome: 'go', step: { role: 'gate', attempt: 2 }, usage: { costUsd: 2 } },
    { process: 'orchestrate', taskRef: 'T-1', kind: 'run.end', runId: 'r1', outcome: 'ok' },
    { process: 'orchestrate', taskRef: 'T-2', kind: 'step.end', runId: 'r2', outcome: 'go', step: { role: 'gate', attempt: 1 } },
  ];
  const sm = oscore.summarizeEvents(ev, 'T-1');
  check('E6.8 summarizeEvents: tylko to zadanie, próby bramki i werdykty w kolejności', sm.steps === 3 && sm.byRole.gate.attemptsMax === 2 && sm.finalGate.join() === 'no_go,go' && sm.finalOutcome === 'ok');
  check('E6.9 summarizeEvents: koszt z telemetrii 5, jeden przebieg', sm.costUsdTelemetry === 5 && sm.runs === 1);

  check('E6.10 classifyReplay: CLI ok bez zdarzeń i bez zmian = not-started (nie completed)', oscore.classifyReplay({ ok: true, telemetryRuns: 0, changedFiles: 0 }) === 'not-started');
  check('E6.11 classifyReplay: zmiany albo zdarzenia = completed; błąd CLI = failed', oscore.classifyReplay({ ok: true, telemetryRuns: 1, changedFiles: 0 }) === 'completed' && oscore.classifyReplay({ ok: true, telemetryRuns: 0, changedFiles: 3 }) === 'completed' && oscore.classifyReplay({ ok: false, telemetryRuns: 5, changedFiles: 5 }) === 'failed');

  // ── E7. Zabezpieczenia CLI ────────────────────────────────────────────────────────────────────────────────────
  const dry = node('scripts/replay/replay-seeded-bugs.mjs', []);
  check('E7.1 replay-seeded-bugs bez --run: tryb próbny, exit 0, model niewołany', dry.status === 0 && /Tryb próbny: model NIE został wywołany/.test(dry.stdout), (dry.stderr || '').slice(0, 200));
  const noBudget = node('scripts/replay/replay-seeded-bugs.mjs', ['--run']);
  check('E7.2 --run bez limitów kosztu odmawia (exit 1) zanim cokolwiek sklonuje', noBudget.status === 1 && /budget-usd/.test(noBudget.stderr));
  const badRole = node('scripts/replay/replay-seeded-bugs.mjs', ['--matrix', 'nie:sonnet']);
  check('E7.3 zła rola w --matrix odmawia', badRole.status === 1);
  const odry = node('scripts/replay/replay-orchestrate.mjs', ['--tasks', tm.tasks[0].id]);
  check('E7.4 replay-orchestrate bez --run: tryb próbny, exit 0, zapisuje wersję silnika', odry.status === 0 && /Tryb próbny/.test(odry.stdout) && /Silnik: worktree/.test(odry.stdout), (odry.stderr || '').slice(0, 200));
  const omany = node('scripts/replay/replay-orchestrate.mjs', []);
  check('E7.5 replay-orchestrate: więcej zadań niż --max-tasks (domyślnie 1) odmawia', omany.status === 1 && /max-tasks/.test(omany.stderr));
  const onoBudget = node('scripts/replay/replay-orchestrate.mjs', ['--tasks', tm.tasks[0].id, '--run']);
  check('E7.6 replay-orchestrate --run bez --budget-usd odmawia', onoBudget.status === 1 && /budget-usd/.test(onoBudget.stderr));
  const inSource = node('scripts/replay/replay-orchestrate.mjs', ['--tasks', tm.tasks[0].id, '--run', '--budget-usd', '1', '--workdir', '/opt/projects/juz-ide-api-develop/replay']);
  check('E7.7 katalog roboczy wewnątrz projektu źródłowego jest odrzucony', inSource.status === 1 && /źródłow/.test(inSource.stderr));
  const runner = fs.readFileSync(path.join(REPO, 'scripts', 'lib', 'replay', 'claude-run.mjs'), 'utf8');
  check('E7.8 runClaude wymaga limitu kosztu i nie ustawia bypassPermissions', /maxBudgetUsd jest wymagany/.test(runner) && !/'bypassPermissions'/.test(runner));

  // ── E9. Przesiew czystych plików, scalanie porcji i rescore starej formy ID ──────────────────────────────────
  const retired = m.retired || [];
  check('E9.1 wycofane czyste pliki mają powód i następcę, a ich plik nie wraca do cases', retired.length > 0 && retired.every((c) => c.retiredReason && c.replacedBy && !c.injected && !m.cases.some((k) => k.file === c.file && k.id !== c.id)));
  check('E9.2 ID przypadków i wycofanych nie powtarzają się', new Set([...m.cases, ...retired].map((c) => c.id)).size === m.cases.length + retired.length);
  const badCase = node('scripts/replay/replay-seeded-bugs.mjs', ['--cases', 'SB-NIE-MA']);
  check('E9.3 --cases z nieznanym ID odmawia', badCase.status === 1 && /SB-NIE-MA/.test(badCase.stderr));
  const onlyOne = node('scripts/replay/replay-seeded-bugs.mjs', ['--cases', m.cases[0].id, '--matrix', 'gate:sonnet']);
  check('E9.4 --cases wybiera dokładnie wskazane przypadki', onlyOne.status === 0 && /Plan: 1 przypadków/.test(onlyOne.stdout), onlyOne.stdout.slice(0, 200));

  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-e9-'));
  const mkPart = (caseId, version, flags) => {
    const runs = [{ caseId, kind: 'x', file: 'f.ts', role: 'gate', model: 'sonnet', injected: null, costUsd: 0.1, turns: 1, durationMs: 1, error: null, score: { outcome: 'clean-go', verdict: 'GO', findings: [], detectedStrict: false, detectedLenient: false, falseAlarm: false } }];
    return res.buildResult({ kind: 'seeded-bugs', engine: { version, flags: { ...res.DEFAULT_FLAGS, ...flags } }, corpus: { id: 'c', sha: 's', cases: 2, sampled: 1 },
      config: { pairs: ['gate:sonnet'], roles: ['gate'], models: ['sonnet'] }, runs, summary: res.aggregateSeeded(runs) });
  };
  const w = (name, obj) => { const f = path.join(tmp, name); fs.writeFileSync(f, JSON.stringify(obj)); return f; };
  const pA = w('a.json', mkPart('SB-A', 'v1', {})), pB = w('b.json', mkPart('SB-B', 'v1', {})), pC = w('c.json', mkPart('SB-C', 'v2', {})), pD = w('d.json', mkPart('SB-D', 'v1', { gateDiff: true }));
  const merged = node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'ab.json'), pA, pB]);
  const mergedJson = merged.status === 0 ? JSON.parse(fs.readFileSync(path.join(tmp, 'ab.json'), 'utf8')) : null;
  check('E9.5 merge-results łączy porcje tej samej wersji i flag (2 wywołania, koszt 0,2)', !!mergedJson && mergedJson.runs.length === 2 && mergedJson.cost.totalUsd === 0.2 && mergedJson.corpus.sampled === 2, merged.stderr);
  check('E9.6 merge-results odmawia innej wersji silnika, innych flag i powtórzonego wywołania',
    node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'x.json'), pA, pC]).status === 1
    && node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'x.json'), pA, pD]).status === 1
    && node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'x.json'), pA, pA]).status === 1);

  const drift = node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'ac.json'), '--allow-engine-drift', pA, pC]);
  const driftJson = drift.status === 0 ? JSON.parse(fs.readFileSync(path.join(tmp, 'ac.json'), 'utf8')) : null;
  check('E9.6b --allow-engine-drift scala różne wersje i zapisuje je w engine.mergedVersions; inne flagi nadal odmowa',
    !!driftJson && driftJson.engine.mergedVersions.join() === 'v1,v2' && node('scripts/replay/merge-results.mjs', ['--out', path.join(tmp, 'x.json'), '--allow-engine-drift', pA, pD]).status === 1, drift.stderr);

  // Rescore: zapisane ID ze starego normalizatora (`query-handler-pattern:qh2`) ma po przeliczeniu dać ścisłe wykrycie.
  const qh = m.cases.find((c) => c.injected && /query-handler/.test(c.injected.rule) && /#QH2$/.test(c.injected.rule));
  const old = mkPart(qh.id, 'v1', {});
  old.runs = [{ ...old.runs[0], kind: qh.kind, file: qh.file, injected: qh.injected.rule, score: { outcome: 'detected-alias', verdict: 'NO_GO', detectedStrict: false, detectedNamed: true, detectedLenient: true, falseAlarm: false,
    findings: [{ ruleId: 'query-handler-pattern:qh2', line: qh.injected.line, file: qh.file }] } }];
  const pOld = w('old.json', old);
  const resc = node('scripts/replay/replay-seeded-bugs.mjs', ['--rescore', pOld]);
  const after = resc.status === 0 ? JSON.parse(fs.readFileSync(pOld, 'utf8')) : null;
  check('E9.7 rescore stosuje normalizację karty do zapisanych ID: x-pattern:id → ścisłe wykrycie', !!after && after.runs[0].score.detectedStrict === true && after.runs[0].score.outcome === 'detected', resc.stderr);
  fs.rmSync(tmp, { recursive: true, force: true });

  // ── E8. Odtwarzalność względem źródła (tylko gdy jest na dysku) ───────────────────────────────────────────────
  const SOURCE = '/opt/projects/juz-ide-api-develop';
  const haveSource = fs.existsSync(path.join(SOURCE, '.git')) && spawnSync('git', ['-C', SOURCE, 'cat-file', '-e', `${m.source.sha}^{commit}`]).status === 0;
  if (haveSource) {
    const chk = node('scripts/replay/build-seeded-corpus.mjs', ['--check']);
    check('E8.1 manifest odtwarza się z SHA źródła (skróty przed i po mutacji)', chk.status === 0, (chk.stderr || chk.stdout).slice(0, 300));
  } else {
    process.stdout.write('⏭  E8.1 pominięte: brak projektu źródłowego na dysku (odtwarzalność sprawdza build-seeded-corpus.mjs --check)\n');
  }

  process.stdout.write(failed ? `\n${failed} przypadków nie przeszło\n` : '\nreplay-corpus: wszystko przechodzi\n');
  process.exit(failed ? 1 : 0);
})().catch((e) => { process.stderr.write(`✘ replay-corpus: ${e.stack || e}\n`); process.exit(1); });
