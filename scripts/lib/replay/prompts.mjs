// scripts/lib/replay/prompts.mjs — prompty weryfikatora warstwy i bramki końcowej dla przypadku korpusu (TASK-EVAL-003).
//
// Prompty składają PRAWDZIWE buildery silnika (`buildVerifierPrompt`, `buildFinalGatePrompt` z CORE szablonu, przez
// scripts/workflow/orchestrate-core.mjs), na wejściu w kształcie wyjścia `orchestrate-prepare`. Nic tu nie parafrazuje
// promptu: zmiana buildera w szablonie zmienia to, co dostaje model w odtwarzaniu, i właśnie o to chodzi.
// Czyste (poza odczytem kart z `patterns/`); bez wywołań modelu.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import core from '../../workflow/orchestrate-core.mjs';
import { ALWAYS_CARDS } from './corpus-profiles.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const { VERDICT_SCHEMA } = core;
export const ROLES = ['verifier', 'gate'];
// Agenci takie, jak w runtime.yml juz-ide-api (`inner_loop.verify`, `final_gate.agent`).
export const AGENTS = { verifier: 'code-quality-verifier', gate: 'security-e2e-verifier' };
// Sonda w fixture: wszystkie kontrole zielone, jak u weryfikatora, który nie ma powodu kwestionować kompilacji.
export const PROBE = { typecheck: 'pass', tests: 'pass' };

/**
 * Definicja agenta roli z `agents/stacks/nestjs-ddd/` (to samo, na co wskazują symlinki `.claude/agents/` w juz-ide-api):
 * `{ name, description, prompt }`. Treść bierze się z TEGO worktree, więc zmiana agenta zmienia wynik odtwarzania.
 */
export function agentDefinition(role, repo = REPO) {
  const name = AGENTS[role];
  const text = readFileSync(join(repo, 'agents', 'stacks', 'nestjs-ddd', `${name}.md`), 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`agent ${name}: brak frontmattera`);
  const fm = parseYaml(m[1]) || {};
  return { name, description: String(fm.description || name).trim(), prompt: m[2].trim() };
}

const cardPatternPath = (cardFile) => cardFile.replace(/_summary\.md$/, '.md');

/** Karty profilu jako wpisy `args.patterns` (jak z prepare: `card: true`, `origin: always | layer:<id>`). */
export function cardEntries(profile, readCard = (f) => readFileSync(join(REPO, 'patterns', f), 'utf8')) {
  const layerId = profile.layer.id;
  return profile.cards.map((file) => {
    const name = file.replace(/_summary\.md$/, '');
    return {
      path: cardPatternPath(file), card: true, source: file, content: readCard(file),
      origin: ALWAYS_CARDS.includes(name) ? 'always' : `layer:${layerId}`, matchedKeywords: [],
    };
  });
}

/** `args` w kształcie `orchestrate-prepare`, ograniczone do pól czytanych przez buildery promptów. */
export function fixtureArgs(def, profile, overrides = {}, readCard) {
  return {
    task: { id: `REPLAY-${def.id}`, title: 'Odtwarzanie korpusu wstrzykniętych błędów (TASK-EVAL-003)', securitySensitive: false },
    layers: [{ ...profile.layer, agent: 'domain-application-implementer', checks: ['typecheck'], skip: false, tests: false, optional: false }],
    patterns: cardEntries(profile, readCard),
    budgets: {}, humanVoice: { language: 'pl' },
    verifiers: { layer: AGENTS.verifier, maxAttempts: 3, finalGate: AGENTS.gate },
    gateDiff: false, gateDelta: false, dirtyAtStart: [], baseSha: 'HEAD',
    ...overrides,
  };
}

/** Prompt dla roli `verifier` (weryfikator warstwy) albo `gate` (bramka końcowa) na jednym zmienionym pliku. */
export function buildCasePrompt(role, def, profile, { overrides = {}, readCard } = {}) {
  if (!ROLES.includes(role)) throw new Error(`nieznana rola: ${role}`);
  const a = fixtureArgs(def, profile, overrides, readCard);
  const files = [def.file];
  if (role === 'verifier') {
    return core.buildVerifierPrompt(a, a.layers[0], PROBE, files, 'verify', null, null, [], null);
  }
  return core.buildFinalGatePrompt(a, ['typecheck', 'test'], files, 'tree', [], PROBE, [], null);
}
