/**
 * session-usage.js — przyrostowy odczyt liczników `usage` z transkryptu sesji interaktywnej (TASK-COST-CONTEXT-001, K6).
 *
 * Czemu przyrostowo: transkrypt sesji interaktywnej rośnie do kilkudziesięciu MB, a hook Stop odpala się co turę.
 * Czytanie całości przy każdej turze (i drugi raz przy SessionEnd) to koszt, którego nie warto płacić za cztery liczby.
 * Stan trzyma OFFSET: każde wywołanie czyta tylko bajty dopisane od poprzedniego, do ostatniego pełnego znaku nowej linii
 * (niedopisana linia zostaje na następny raz).
 *
 * Streaming: jedno `message.id` występuje w wielu kolejnych liniach z rosnącym `usage` — liczy się OSTATNIA (jak w
 * transcript-usage.js, K77). Linie jednego id są sąsiednie, więc wystarczy trzymać jedno otwarte `cur` i zatwierdzać je,
 * gdy pojawi się inne id albo sesja się kończy.
 *
 * Czego tu NIE ma: treści wiadomości, promptów, ścieżek. Z linii czytamy tylko `type`, `timestamp`, `message.id`,
 * `message.model` i `message.usage`; nic innego nie trafia do stanu ani do zdarzenia.
 */

const fs = require('fs');

const DEFAULT_MAX_READ = 8 * 1024 * 1024;

function emptyState() {
  return { offset: 0, cur: null, models: {}, msgs: 0, firstTs: null, lastTs: null, flushed: { models: {}, msgs: 0 } };
}

function zero() {
  return { in: 0, out: 0, cw: 0, cr: 0 };
}

function addUsage(models, model, u) {
  const t = (models[model] ||= zero());
  t.in += u.input_tokens || 0;
  t.out += u.output_tokens || 0;
  t.cw += u.cache_creation_input_tokens || 0;
  t.cr += u.cache_read_input_tokens || 0;
}

function commitCur(state) {
  if (!state.cur) return;
  addUsage(state.models, state.cur.model, state.cur.u);
  state.msgs += 1;
  state.cur = null;
}

/**
 * Czyta nowe bajty i aktualizuje `state` (mutuje przekazany obiekt — to lokalny stan hooka, nie dane współdzielone).
 * @returns {{ bytes: number, more: boolean }} ile bajtów przeczytano; `more` = w pliku zostało więcej niż limit jednego odczytu
 */
function readIncrement(file, state, maxBytes = DEFAULT_MAX_READ) {
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch { return { bytes: 0, more: false }; }
  try {
    const size = fs.fstatSync(fd).size;
    // plik krótszy niż offset = transkrypt podmieniony (kompakcja/rotacja): liczymy od początku, stan zostaje
    if (size < state.offset) { state.offset = 0; state.cur = null; }
    const want = Math.min(maxBytes, size - state.offset);
    if (want <= 0) return { bytes: 0, more: false };
    const buf = Buffer.allocUnsafe(want);
    const n = fs.readSync(fd, buf, 0, want, state.offset);
    const end = buf.lastIndexOf(0x0a, n - 1);
    if (end < 0) {
      // Brak \n w całym bloku: albo niedopisana linia (krótsza niż limit — dopiszemy przy następnym razie),
      // albo pojedyncza linia dłuższa niż limit odczytu (np. wielki załącznik). Drugiego przypadku nie wolno
      // czekać, bo offset stałby w miejscu na zawsze i licznik sesji przestałby rosnąć: pomijamy blok,
      // a resztę tej linii parser odrzuci jako niepoprawny JSON (do najbliższego \n).
      if (n < maxBytes) return { bytes: 0, more: false };
      state.offset += n;
      return { bytes: n, more: size - state.offset > 0 };
    }
    const text = buf.toString('utf8', 0, end + 1);
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      let o;
      try { o = JSON.parse(line); } catch { continue; }
      const ts = o && o.timestamp ? Date.parse(o.timestamp) : NaN;
      if (Number.isFinite(ts)) {
        if (state.firstTs === null || ts < state.firstTs) state.firstTs = ts;
        if (state.lastTs === null || ts > state.lastTs) state.lastTs = ts;
      }
      const m = o && o.type === 'assistant' ? o.message : null;
      if (!m || !m.id || !m.usage || typeof m.usage.output_tokens !== 'number') continue;
      if (typeof m.model !== 'string' || !m.model || m.model === '<synthetic>') continue; // linie własne Claude Code (błędy API)
      if (state.cur && state.cur.id === m.id) { state.cur.u = m.usage; state.cur.model = m.model; }
      else { commitCur(state); state.cur = { id: m.id, model: m.model, u: m.usage }; }
    }
    state.offset += end + 1;
    return { bytes: end + 1, more: size - state.offset > 0 };
  } catch {
    return { bytes: 0, more: false };
  } finally {
    try { fs.closeSync(fd); } catch { /* ignore */ }
  }
}

/** Różnica między sumami a tym, co już zapisano jako zdarzenie. Zatwierdza otwarte `cur`. */
function takeDelta(state) {
  commitCur(state);
  const delta = {};
  let msgs = state.msgs - state.flushed.msgs;
  for (const [model, t] of Object.entries(state.models)) {
    const f = state.flushed.models[model] || zero();
    const d = { in: t.in - f.in, out: t.out - f.out, cw: t.cw - f.cw, cr: t.cr - f.cr };
    if (d.in || d.out || d.cw || d.cr) delta[model] = d;
  }
  return { models: delta, msgs };
}

function markFlushed(state) {
  state.flushed = { models: JSON.parse(JSON.stringify(state.models)), msgs: state.msgs };
}

module.exports = { emptyState, readIncrement, takeDelta, markFlushed, DEFAULT_MAX_READ };
