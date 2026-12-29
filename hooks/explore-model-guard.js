#!/usr/bin/env node
// PreToolUse(Agent|Task) hook — model agentów eksplorujących kod.
//
// Why: /usage 2026-12-29 — `ecc:code-explorer` to 14% zużycia, wywoływany z `model: sonnet|opus`
// mimo globalnej instrukcji o Haiku. Instrukcja w tekście nie jest wiążąca, hook jest.
//
// Reguły: `Explore` (wyszukiwanie plików) → haiku; `ecc:code-explorer` (śledzenie przepływów)
// zachowuje sonneta, ale nie dostaje opusa ani fable. Pozostałe typy bez zmian.
// Wyłączenie: EXPLORE_MODEL_GUARD=off. Każdy błąd → exit 0 bez zmian.

const RULES = {
  Explore: (model) => (model === 'haiku' ? null : 'haiku'),
  'ecc:code-explorer': (model) => (model === 'opus' || model === 'fable' ? 'sonnet' : null),
};

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  if (process.env.EXPLORE_MODEL_GUARD === 'off') return;
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  const args = input && input.tool_input;
  const rule = args && Object.hasOwn(RULES, args.subagent_type) && RULES[args.subagent_type];
  const model = rule && rule(args.model);
  if (!model) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      updatedInput: { ...args, model },
      additionalContext: `explore-model-guard: ${args.subagent_type} uruchomiony na modelu ${model}.`,
    },
  }));
});
