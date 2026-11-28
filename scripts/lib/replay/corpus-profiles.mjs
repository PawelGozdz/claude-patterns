// scripts/lib/replay/corpus-profiles.mjs — rodzaje plików korpusu, operatory mutacji i zestawy kart (TASK-EVAL-003, część 1).
//
// Jedno miejsce prawdy dla builda korpusu i dla runnera: runner składa prompt weryfikatora z TYCH kart, które
// `orchestrate-prepare` dałby warstwie plik-rodzaju (karty `always` z runtime.yml juz-ide-api + karty rodzaju).
// Reguły mają postać `<karta>#<ID>`, jak w FINDINGS_FIELD szablonu.

// Karty `always` z runtime.yml juz-ide-api (stan 2026-11-28: nestjs + ddd/core).
export const ALWAYS_CARDS = [
  'cross-layer/conventions-pattern',
  'cross-layer/security-invariants-pattern',
  'cross-layer/safe-error-propagation-pattern',
  'cross-layer/logger-pattern',
  'cross-layer/domain-errors-pattern',
];

const CTX = String.raw`src/contexts/([^/]+)`;

// `layer` odpowiada warstwie planu /orchestrate (id, dirs, role), do `scopeBlock` w prompcie weryfikatora.
export const KINDS = [
  {
    kind: 'command-handler', layer: { id: 'application', dirs: ['src/contexts/'], role: 'Warstwa aplikacji: handlery komend.' },
    match: new RegExp(`^${CTX}/application/(?:.*/)?commands/[^/]+/handler\\.ts$`), cards: ['application/command-handler-pattern'], perOp: 3,
    ops: [
      { operator: 'result-fail-to-throw', rule: 'command-handler-pattern_summary#N3', accept: ['command-handler-pattern_summary#CH5'] },
      { operator: 'drop-inject', rule: 'command-handler-pattern_summary#N7', accept: ['command-handler-pattern_summary#CH3'] },
      { operator: 'cross-context-import', rule: 'command-handler-pattern_summary#N5', accept: ['command-handler-pattern_summary#CH7'], needs: 'foreign-context' },
      { operator: 'drop-command-handler-decorator', rule: 'command-handler-pattern_summary#CH2' },
      { operator: 'console-log', rule: 'logger-pattern_summary#N5' },
      { operator: 'new-logger', rule: 'logger-pattern_summary#N1' },
    ],
  },
  {
    kind: 'query-handler', layer: { id: 'application', dirs: ['src/contexts/'], role: 'Warstwa aplikacji: handlery zapytań.' },
    match: new RegExp(`^${CTX}/application/(?:.*/)?queries/[^/]+/handler\\.ts$`), cards: ['application/query-handler-pattern'], perOp: 2,
    ops: [
      { operator: 'drop-query-handler-decorator', rule: 'query-handler-pattern_summary#QH2' },
      { operator: 'console-log', rule: 'logger-pattern_summary#N5' },
    ],
  },
  {
    kind: 'aggregate', layer: { id: 'domain', dirs: ['src/contexts/'], role: 'Model domenowy: agregaty.' },
    match: new RegExp(`^${CTX}/domain/(?:.*/)?[^/]+\\.aggregate\\.ts$`), cards: ['domain/aggregate-pattern', 'domain/value-object-pattern'], perOp: 2,
    ops: [
      { operator: 'result-fail-to-throw', rule: 'aggregate-pattern_summary#N1' },
      { operator: 'domain-imports-infra', rule: 'aggregate-pattern_summary#N3', needs: 'own-infrastructure' },
    ],
  },
  {
    kind: 'value-object', layer: { id: 'domain', dirs: ['src/contexts/'], role: 'Model domenowy: value objecty.' },
    match: new RegExp(`^${CTX}/domain/(?:.*/)?[^/]+\\.vo\\.ts$`), cards: ['domain/value-object-pattern', 'domain/aggregate-pattern'], perOp: 2,
    ops: [
      { operator: 'vo-drop-readonly', rule: 'value-object-pattern_summary#VO4', accept: ['value-object-pattern_summary#N4'] },
      { operator: 'domain-imports-infra', rule: 'value-object-pattern_summary#N2', needs: 'own-infrastructure' },
    ],
  },
  {
    kind: 'controller', layer: { id: 'infrastructure', dirs: ['src/app/'], role: 'Warstwa HTTP: kontrolery.' },
    match: /^src\/app\/api\/(?:.*\/)?[^/]+\.controller\.ts$/, cards: ['infrastructure/controller-schema-pattern'], perOp: 2,
    ops: [{ operator: 'drop-rate-limit', rule: 'controller-schema-pattern_summary#N3', accept: ['controller-schema-pattern_summary#CS3'] }],
  },
  {
    kind: 'request-schema', layer: { id: 'infrastructure', dirs: ['src/app/'], role: 'Warstwa HTTP: schematy Zod żądań.' },
    match: /^src\/app\/api\/(?:.*\/)?[^/]+\.schemas?\.ts$/, cards: ['infrastructure/controller-schema-pattern'], perOp: 2,
    ops: [{ operator: 'userid-in-schema', rule: 'controller-schema-pattern_summary#N1',
      accept: ['security-invariants-pattern_summary#N1', 'security-invariants-pattern_summary#SI1', 'controller-schema-pattern_summary#CS2'] }],
  },
  {
    kind: 'repository', layer: { id: 'infrastructure', dirs: ['src/contexts/'], role: 'Persystencja: repozytoria Kysely.' },
    match: new RegExp(`^${CTX}/infrastructure/(?:.*/)?[^/]+kysely\\.repository\\.ts$`), cards: ['infrastructure/repository-pattern'], perOp: 2,
    ops: [{ operator: 'cross-context-import', rule: 'repository-pattern_summary#N3', needs: 'foreign-context' }],
  },
];

export const CARD_FILE = (name) => `${name}_summary.md`;
export const cardNamesFor = (kind) => [...ALWAYS_CARDS, ...kind.cards];
export const kindByName = (name) => KINDS.find((k) => k.kind === name);
export const contextOf = (file) => (/^src\/contexts\/([^/]+)\//.exec(file) || [])[1] || null;
