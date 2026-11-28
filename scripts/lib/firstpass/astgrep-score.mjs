// scripts/lib/firstpass/astgrep-score.mjs — ocena reguł ast-grep na korpusie wstrzykniętych błędów (TASK-ORC-FIRSTPASS-001).
//
// Czyste funkcje bez wejścia/wyjścia: parsowanie wyniku `ast-grep scan --json=stream`, dopasowanie reguły ast-grep do
// reguły z karty i liczenie trafień. Odtwarzanie plików z korpusu i uruchamianie narzędzia robi
// `scripts/firstpass/eval-astgrep.mjs`; tu zostaje to, co da się sprawdzić testem bez projektu źródłowego.

/** Zapis reguły z karty z manifestu (`command-handler-pattern_summary#CH2`) do postaci porównywalnej z `card_rule:` reguł. */
export const normalizeCardRule = (id) => String(id).trim();

/**
 * `card_rule:` z pliku reguły ast-grep (jedna albo kilka reguł z kart, po przecinku) → lista.
 * Czytamy tekst pliku wprost, bez parsera YAML: format jest nasz i płaski.
 */
export function cardRulesOf(ruleYaml) {
  const m = /^\s*card_rule:\s*(.+?)\s*$/m.exec(ruleYaml);
  if (!m) return [];
  return m[1].split(',').map((s) => normalizeCardRule(s)).filter(Boolean);
}

export function ruleIdOf(ruleYaml) {
  const m = /^id:\s*(\S+)\s*$/m.exec(ruleYaml);
  return m ? m[1] : null;
}

/** Wynik `--json=stream`: jedna linia JSON na trafienie. Linie, których nie da się sparsować, rzucają (cisza ukryłaby błąd narzędzia). */
export function parseHits(streamText) {
  const hits = [];
  for (const line of String(streamText).split('\n')) {
    const t = line.trim();
    if (!t) continue;
    let o;
    try { o = JSON.parse(t); } catch (e) { throw new Error(`nieczytelna linia wyniku ast-grep: ${t.slice(0, 80)}`); }
    // ast-grep numeruje linie od 0; manifest korpusu od 1.
    hits.push({ ruleId: o.ruleId, file: o.file, line: (o.range?.start?.line ?? -1) + 1 });
  }
  return hits;
}

/** Mapa `ruleId reguły ast-grep → karty reguł`, z listy `[{ id, cardRules }]`. */
export function buildRuleMap(rules) {
  const map = new Map();
  for (const r of rules) map.set(r.id, new Set(r.cardRules));
  return map;
}

/** Które reguły ast-grep dotyczą wstrzykniętej reguły przypadku (`injected.rule` albo któraś z `injected.accept`). */
export function rulesCovering(injected, ruleMap) {
  const wanted = new Set([injected.rule, ...(injected.accept || [])].map(normalizeCardRule));
  const ids = [];
  for (const [id, cards] of ruleMap) if ([...cards].some((c) => wanted.has(c))) ids.push(id);
  return ids;
}

const count = (hits, ids) => hits.filter((h) => ids.includes(h.ruleId)).length;

/**
 * Linia w manifeście to linia instrukcji, którą operator zmienił albo przy której wstawił kod. Operator
 * `userid-in-schema` wstawia pole w linii po `z.object({`, a reguła trafia w to pole, więc „dokładnie w linii"
 * byłoby zaniżone. Okno `[line, line + LINE_WINDOW]` obejmuje taką wstawkę i nie wchodzi w sąsiednie instrukcje.
 */
export const LINE_WINDOW = 3;

/**
 * Ocena jednego przypadku z wstrzyknięciem.
 *  - applicable: czy któraś reguła ast-grep dotyczy wstrzykniętej reguły (inaczej przypadek nie mierzy tych reguł),
 *  - strict:     trafienie właściwej reguły w linii wstrzyknięcia albo do LINE_WINDOW linii niżej,
 *  - lenient:    trafień właściwej reguły po mutacji jest więcej niż przed (wzrost, niezależnie od linii).
 */
export function scoreInjectedCase(def, { baseHits, mutatedHits }, ruleMap) {
  const ids = rulesCovering(def.injected, ruleMap);
  if (ids.length === 0) return { id: def.id, applicable: false, strict: false, lenient: false };
  const near = (h) => h.line >= def.injected.line && h.line <= def.injected.line + LINE_WINDOW;
  const strict = mutatedHits.some((h) => ids.includes(h.ruleId) && near(h));
  const lenient = count(mutatedHits, ids) > count(baseHits, ids);
  return { id: def.id, applicable: true, rules: ids, strict, lenient, hitLines: mutatedHits.filter((h) => ids.includes(h.ruleId)).map((h) => h.line) };
}

/** Trafienia dowolnej reguły na pliku bez wstrzyknięcia (czysty plik albo plik przed mutacją). */
export function scoreCleanCase(def, hits) {
  return { id: def.id, file: def.file, hits: hits.map((h) => ({ ruleId: h.ruleId, line: h.line })) };
}

export function summarize(injectedScores, cleanScores, baseScores) {
  const app = injectedScores.filter((s) => s.applicable);
  const rate = (n, d) => (d === 0 ? null : Math.round((1000 * n) / d) / 10);
  const falseAlarms = (list) => list.reduce((n, s) => n + s.hits.length, 0);
  const filesWithHits = (list) => list.filter((s) => s.hits.length > 0).length;
  return {
    injected: {
      total: injectedScores.length,
      applicable: app.length,
      strict: app.filter((s) => s.strict).length,
      lenient: app.filter((s) => s.lenient).length,
      strictPct: rate(app.filter((s) => s.strict).length, app.length),
      lenientPct: rate(app.filter((s) => s.lenient).length, app.length),
    },
    clean: { files: cleanScores.length, filesWithHits: filesWithHits(cleanScores), hits: falseAlarms(cleanScores) },
    base: { files: baseScores.length, filesWithHits: filesWithHits(baseScores), hits: falseAlarms(baseScores) },
  };
}
