// scripts/lib/replay/claude-run.mjs — jedno wywołanie `claude -p` z pomiarem kosztu (TASK-EVAL-003).
//
// Różnice wobec spike'u promptfoo (tests/flow-evals/promptfoo-spike/provider.js): bez `bypassPermissions` (tryb `dontAsk`
// + jawna lista narzędzi tylko do odczytu), katalog roboczy i agent podawane przez wołającego, schemat wyniku wymuszony
// `--json-schema`, a limit kosztu pojedynczego wywołania jest obowiązkowy (`maxBudgetUsd`): runner bez limitu nie powstaje.
// Koszt z `total_cost_usd` odpowiedzi CLI, czyli z cennika Claude Code (bez rozbicia cache).

import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Stały katalog odtwarzania. Jego zaufanie w `~/.claude.json` (hasTrustDialogAccepted) odtwarza w klonie hooki i reguły
 * allow projektu; Claude Code sprawdza też katalogi nadrzędne, więc wystarczy ten jeden. Prefiks `_` = pomijany w skanach.
 */
export const REPLAY_ROOT = process.env.REPLAY_ROOT || '/opt/projects/_replay';

function parseStructured(parsed) {
  if (parsed.structured_output && typeof parsed.structured_output === 'object') return parsed.structured_output;
  if (typeof parsed.result === 'string') {
    try { return JSON.parse(parsed.result); } catch { /* wynik tekstowy bez JSON */ }
  }
  return null;
}

/**
 * @param {object} o
 * @param {string} o.prompt        pełny prompt (jak w skrypcie /orchestrate)
 * @param {string} o.cwd           katalog roboczy agenta (klon projektu źródłowego)
 * @param {string} [o.agent]       nazwa agenta z `.claude/agents/` projektu
 * @param {string} [o.model]       sonnet | opus | haiku
 * @param {object} [o.schema]      JSON Schema wyniku
 * @param {number} o.maxBudgetUsd  twardy limit kosztu tego wywołania
 * @param {string[]} [o.tools]     narzędzia dostępne agentowi (domyślnie tylko odczyt)
 * @param {number} [o.timeoutMs]
 * @param {object} [o.env]         dodatkowe zmienne środowiska (np. CLAUDE_TELEMETRY_DIR, żeby odtwarzanie nie zapisywało do telemetrii produkcyjnej)
 * @param {string} [o.permissionMode] tryb uprawnień (domyślnie dontAsk; pełny przebieg /orchestrate potrzebuje acceptEdits)
 */
export function runClaude(o) {
  if (!(o.maxBudgetUsd > 0)) throw new Error('runClaude: maxBudgetUsd jest wymagany (> 0)');
  const tools = o.tools || ['Read', 'Grep', 'Glob'];
  const args = ['-p', o.prompt, '--output-format', 'json', '--no-session-persistence',
    '--permission-mode', o.permissionMode || 'dontAsk', '--tools', tools.join(','), '--allowedTools', ...(o.allowedTools || tools),
    '--max-budget-usd', String(o.maxBudgetUsd)];
  // Klon projektu nie jest zaufany, więc jego `.claude/agents/` jest ignorowane (a zaufania w ~/.claude.json nie nadajemy):
  // definicję agenta podajemy wprost (`--agents`), z tego samego pliku, który projekt ma jako symlink.
  if (o.agentDef) {
    // Bez `tools` w definicji: lista z definicji agenta wycinałaby narzędzie StructuredOutput, które dokłada `--json-schema`
    // (agent kończył wtedy tekstem zamiast werdyktu). Ograniczenie narzędzi robi flaga `--tools` sesji.
    const def = { description: o.agentDef.description || o.agentDef.name, prompt: o.agentDef.prompt };
    args.push('--agents', JSON.stringify({ [o.agentDef.name]: def }), '--agent', o.agentDef.name);
  } else if (o.agent) args.push('--agent', o.agent);
  if (o.model) args.push('--model', o.model);
  if (o.schema) args.push('--json-schema', JSON.stringify(o.schema));
  const started = Date.now();
  // Telemetria odtwarzania nigdy nie trafia do produkcyjnej (hook session-usage-log zapisywał zdarzenia `session` z każdego wywołania).
  const env = { ...process.env, CLAUDE_TELEMETRY_DIR: join(tmpdir(), 'replay-telemetry'), ...(o.env || {}) };
  const r = spawnSync('claude', args, { cwd: o.cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: o.timeoutMs || 600000 });
  const durationMs = Date.now() - started;
  const raw = r.stdout || '';
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { /* obsłużone niżej */ }
  if (!parsed) {
    // Ostrzeżenia „Ignoring … not been trusted" nie niosą przyczyny; pokazujemy resztę stderr.
    const why = (r.stderr || raw).split('\n').filter((l) => l && !l.startsWith('Ignoring ')).join(' ').slice(0, 400);
    return { ok: false, output: null, costUsd: 0, turns: null, durationMs, error: `brak JSON z CLI (status ${r.status}${r.signal ? `, sygnał ${r.signal}` : ''}): ${why}` };
  }
  const costUsd = typeof parsed.total_cost_usd === 'number' ? parsed.total_cost_usd : 0;
  const base = { costUsd, turns: parsed.num_turns ?? null, durationMs, subtype: parsed.subtype || null };
  if (parsed.is_error) return { ...base, ok: false, output: null, error: `agent zakończył błędem (${parsed.subtype || 'error'}): ${String(parsed.result || '').slice(0, 300)}` };
  const output = o.schema ? parseStructured(parsed) : parsed.result;
  const tail = typeof parsed.result === 'string' ? parsed.result.replace(/\s+/g, ' ').slice(0, 160) : '';
  return { ...base, ok: output != null, output, error: output != null ? null : `brak wyniku zgodnego ze schematem (stop: ${parsed.stop_reason}; tekst: ${tail})` };
}
