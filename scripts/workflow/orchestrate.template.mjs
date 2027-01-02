export const meta = {
  name: 'orchestrate',
  description: 'Pętla implement→verify→fix po warstwach z runtime.yml, bramka końcowa, staged not committed',
  phases: [
    { title: 'Warstwy', detail: 'implement → sonda → verify → fix, sekwencyjnie po warstwach' },
    { title: 'Bramka końcowa', detail: 'VETO na całości zmiany' },
  ],
}

// scripts/workflow/orchestrate.template.mjs — KANONICZNY skrypt Workflow dla /orchestrate.
// (TASK-KAIZEN-002 / K93; audyt 2026-09-07 §E7)
//
// ─── Dlaczego plik, a nie named workflow w `.claude/workflows/` ────────────────────
// Rozważane były dwie lokalizacje. Wybrano plik + `scriptPath`, bo:
//   1. `Workflow({scriptPath, resumeFromRunId})` jest udokumentowanym, sprawdzonym wejściem
//      narzędzia. Katalog rejestru named workflows nie jest w tym harnessie udokumentowany
//      ani obecny (`.claude/workflows/` nie istnieje ani globalnie, ani w żadnym projekcie),
//      a oparcie silnika na zgadniętej konwencji ładowania to dokładnie ta klasa błędu,
//      którą repo już raz zapisało jako „zweryfikowane funkcje kontra halucynacje".
//   2. `scripts/orchestrate-prepare.mjs` (K92) wypisuje ABSOLUTNĄ ścieżkę tego pliku w polu
//      `scriptPath`. Satelita nie musi więc nic symlinkować, a `setup-project.sh` nie zyskuje
//      kolejnego kroku instalacyjnego, który mógłby się rozjechać.
//   3. `resumeFromRunId` działa z `scriptPath` tak samo — a wznowienie po awarii jest w tym
//      przebiegu normą, nie wyjątkiem.
//
// ─── Kontrakt ─────────────────────────────────────────────────────────────────────
// WSZYSTKIE parametry przychodzą w `args` = JSON z `orchestrate-prepare.mjs`. Zero ścieżek,
// zero nazw agentów, zero komend wpisanych na sztywno. Skrypt Workflow NIE MA dostępu do
// filesystemu — karty reguł (`patterns[].content`) wczytał za niego krok przygotowania.
//
// ─── Czego ten plik jest zapisem ──────────────────────────────────────────────────
// Reguł ORC-* z `commands/orchestrate.md` (uzasadnienia: docs/decisions/orchestrate-rule-history.md).
// Egzekwuje je `hooks/workflow-lint.js` WL1-WL16 — ten plik jest jego fixture'em „musi przejść",
// więc każda zmiana kształtu tutaj jest widoczna w evalu, a nie dopiero w przebiegu za $40.
//
// ─── Świadome odstępstwo od „verifiery równolegle" ────────────────────────────────
// Warstwy idą SEKWENCYJNIE, a verify NIGDY nie jest zrównoleglony — WL2 (CONFORMANCE §3:
// 9/9 martwych wywołań verify szło przez zrównoleglenie). `inner_loop` w runtime.yml ma
// jeden slot weryfikatora na warstwę, więc nie ma czego zrównoleglać; gdyby kiedyś było,
// obowiązuje kolejność, nie wachlarz.

// ══════════════════════════════════════════════════════════════════════════════════
// CORE START — czysta logika bez `agent()`. Testowana bez Workflow przez
// `scripts/workflow/orchestrate-core.mjs` (wycina TEN blok z tego pliku i eksportuje).
// Nie przenoś stąd niczego do osobnego modułu: skrypt Workflow nie ma `import`.
// Sentinele poniżej są PARSOWANE — nie zmieniaj ich treści bez zmiany orchestrate-core.mjs.
// ══════════════════════════════════════════════════════════════════════════════════
// >>> CORE

// Domyślne budżety — miękkie bezpieczniki, nie sufit ambicji. Nadpisuje je `args.budgets`
// (runtime.yml → `budgets:`), bo blok wie o stacku więcej niż ten plik.
const DEFAULTS = { implTurns: 40, verifyCalls: 15, probeTurns: 8, diffProbeTurns: 5, maxAttempts: 3 }

// Routing modeli — JAWNIE, nie dziedziczeniem. `agent()` bez `model:` bierze model głównej
// pętli, więc na drogiej sesji każda sonda liczy kontekst po najwyższej stawce (a kontekst
// to ~91% rachunku przebiegu). Jakość chronią weryfikatory, nie drogi implementer.
function modelFor(role, a) {
  if (role === 'probe') return { model: 'haiku', effort: 'low' }
  if (role === 'implement') return { model: 'sonnet' }
  if (role === 'verify') return { model: 'sonnet' }
  // ORC-097: bramka końcowa dziedziczyła model sesji, czyli Opusa (39 z 46 bramek od 10-01), a
  // oddaje średnio 27 tys. tokenów wyjścia na werdykt — najdroższy pojedynczy krok przebiegu.
  // Domyślnie ('auto'): Sonnet, a model sesji TYLKO dla tasków wrażliwych na bezpieczeństwo
  // (analiza ma threat_model). `final_gate.model` w runtime.yml wymusza: inherit | sonnet | opus.
  const m = a && a.finalGateModel
  if (m === 'inherit') return {}
  if (m && m !== 'auto') return { model: m }
  return a && a.task && a.task.securitySensitive ? {} : { model: 'sonnet' }
}

function budgetFor(a, slot, fallback) {
  const b = (a && a.budgets && a.budgets[slot]) || {}
  const n = b.max_tool_calls != null ? b.max_tool_calls : b.max_turns
  return typeof n === 'number' && n > 0 ? n : fallback
}

// `inner_loop.verify`/`final_gate.agent` w runtime.yml dopuszczają zapis "agent-a | agent-b"
// (alternatywa — patrz clean-arch.yml: "flutter-quality-verifier | flutter-ui-verifier"),
// ale agent() przyjmuje jeden agentType. Bez tego rozbicia string leciał całościowo jako
// nazwa agenta, agent() rzucał natychmiast, ask() łapał to jako "cichą śmierć", i po dwóch
// takich próbach warstwa kończyła ESCALATE_AND_HALT mimo że verifier nigdy się nie odpalił
// (zaobserwowane w juz-ide-mobile-app, 2026-09-09). Minimalna łatka: pierwsza alternatywa
// zawsze wygrywa, druga jest dziś martwa — wybór per warstwa albo uruchomienie obu i
// scalenie werdyktów to osobna decyzja projektowa, nie bugfix.
function firstAgentName(raw) {
  if (!raw) return null
  return String(raw).split('|')[0].trim() || null
}

// Kolejność warstw = kolejność z runtime.yml. Pominięte to te z `layers_done` w artefakcie
// (checkpoint wznowienia) oraz warunkowe `optional: true`, których `create_when` nie trafia.
function layerPlan(a, createWhenHits) {
  const hits = createWhenHits || {}
  return (a.layers || []).map((l) => {
    if (l.skip) return { layer: l, run: false, reason: l.skipReason || 'layers_done' }
    if (l.optional && hits[l.id] !== true) {
      return { layer: l, run: false, reason: 'warstwa warunkowa — create_when nie trafił: ' + (l.createWhen || '') }
    }
    return { layer: l, run: true, reason: null }
  })
}

// Karty dla warstwy: wzorce przypisane wprost do niej + wszystko, co weszło globalnie.
// Implementer dostaje KARTĘ (forma decyzyjna, ~2-8 KB); pełny wzorzec (20-36 KB) trafia tu
// tylko wtedy, gdy karty po prostu nie ma — i `orchestrate-prepare` mówi o tym w warnings.
// `layerId` to id warstwy BAZOWEJ: pod-warstwa z `units[]` (`infrastructure:audience`) niesie
// `base: 'infrastructure'` i dostaje karty swojej warstwy, nie pustą listę.
function cardsFor(a, layerId) {
  const all = a.patterns || []
  const own = all.filter((p) => p.origin === 'layer:' + layerId)
  // `forLayers` (ORC-163, wypełnia prepare po tagach) zawęża kartę do wymienionych warstw bazowych; brak pola = wszystkie.
  const rest = all.filter((p) => p.origin !== 'layer:' + layerId && !String(p.origin || '').startsWith('layer:') &&
    (!Array.isArray(p.forLayers) || p.forLayers.includes(layerId)))
  return own.concat(rest)
}

// Poprawka (próba ≥ 2): implementer ma listę „plik/linia/reguła", więc dostaje karty, których reguły ustalenia cytują
// (po ID reguły albo po nazwie karty), a nie komplet warstwy. Zawężeniu NIE podlega to, czego nie da się rozstrzygnąć:
// pełny wzorzec w miejsce brakującej karty i karta bez numerów reguł zostają. Tryb pliku z kartami (`content` nie jest
// napisem) też zostaje w całości — plik jest jedną sztuką. `kept` = pozycje, `cut` = pominięte karty (do informacji w prompcie).
function ruleIdsOf(content) {
  const ids = []
  const re = /\*\*([A-Z][A-Za-z0-9._-]*\d)\*\*/g
  let m
  while ((m = re.exec(String(content || '')))) if (ids.indexOf(m[1]) === -1) ids.push(m[1])
  return ids
}

function cites(text, token) {
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp('(^|[^A-Za-z0-9._-])' + esc + '($|[^A-Za-z0-9_-])', 'i').test(text)
}

function cardsForFix(a, layerId, findings) {
  const cards = cardsFor(a, layerId)
  const text = String(findings || '')
  if (!text) return { kept: cards, cut: [] }
  const kept = []
  const cut = []
  for (const p of cards) {
    const ids = p.card === true && typeof p.content === 'string' ? ruleIdsOf(p.content) : []
    if (!ids.length) { kept.push(p); continue }
    const name = cardNameOf(p)
    if (ids.some((id) => cites(text, id)) || cites(text, name) || cites(text, name.replace(/_summary$/, ''))) kept.push(p)
    else cut.push(p)
  }
  return { kept, cut }
}

// Weryfikator warstwy dostaje karty BEZ zawężenia `forLayers` (ORC-164): na archiwum werdyktów 9 z 25 NO_GO weryfikatorów
// warstw miało blokujące naruszenie reguły z karty, której zawężenie po tagach by tej warstwie nie dało (zob.
// TASK-ORC-CONTEXT-CURATION-001). Implementer i naprawa zostają przy zawężeniu: jego brak karty wyłapie weryfikator w pętli warstwy.
function cardsForVerifier(a, layerId) {
  const all = a.patterns || []
  const own = all.filter((p) => p.origin === 'layer:' + layerId)
  const rest = all.filter((p) => p.origin !== 'layer:' + layerId && !String(p.origin || '').startsWith('layer:'))
  return own.concat(rest)
}

function baseId(layer) {
  return layer.base || layer.id
}

// Stopka kart wspólna dla trybu wbudowanego i trybu pliku (treść kart nie zmienia reguł poza nimi).
const CARDS_FOOTER =
  'NIE czytaj pełnych wzorców i nie szukaj ich w repo ani ' +
  'w innych projektach. Gdy brakuje Ci PRZYKŁADU istniejącej implementacji (sygnatura ' +
  'helpera, użycie biblioteki, referencyjny handler), zadaj JEDNO celowane zapytanie ' +
  'retrievalu kodu (max 2 na cały Twój przebieg, zero gdy karta wystarcza). Gdy karta ' +
  'nie rozstrzyga Twojego przypadku — zgłoś to w `deviation_note` (category: pattern_card, ' +
  'card: nazwa karty, text: czego brakuje) i zaimplementuj najbliższy wariant zgodny z kartą. ' +
  'Luka w karcie to nasz błąd, nie Twój powód do eksploracji.\n'

// Plik z kartami dla warstwy bazowej (`a.cardBundles[<baseId>]`) albo dla całego przebiegu
// (`a.cardBundles.__all`). Wypełnia go `orchestrate-prepare` TYLKO wtedy, gdy wbudowanie treści kart
// w skrypt przekroczyłoby limit okna zatwierdzenia (scripts/lib/script-offload.mjs); wtedy
// `patterns[].content` jest puste, a prompt wysyła agenta po komplet kart jednym Readem.
function cardBundle(a, key) {
  return (a.cardBundles && a.cardBundles[key]) || null
}

function renderCards(cards, heading, bundleFile) {
  if (!cards.length) return ''
  const title = heading || 'obowiązujące dla tej warstwy'
  if (bundleFile && cards.some((p) => typeof p.content !== 'string')) {
    const files = [].concat(bundleFile)
    const where = files.length === 1
      ? 'leżą w jednym pliku: ' + files[0]
      : 'są podzielone na ' + files.length + ' pliki:\n' + files.join('\n') + '\nLista kart:'
    const firstMove = files.length === 1
      ? 'jedno wywołanie Read na ten plik, w całości (bez offset/limit)'
      : 'po jednym wywołaniu Read na KAŻDY z ' + files.length + ' plików, w całości (bez offset/limit)'
    return '\n=== KARTY REGUŁ — ' + title + ' ===\n' +
      'Karty (' + cards.length + ') ' + where + '\n' +
      cards.map((p) => '- ' + p.path + (p.card ? ' (karta reguł)' : ' (PEŁNY wzorzec — karty brak)')).join('\n') + '\n' +
      'PIERWSZY RUCH, przed czymkolwiek innym: ' + firstMove + '. To są Twoje reguły; bez nich nie zaczynaj pracy.\n' +
      '=== koniec kart ===\n\nMasz komplet reguł w ' + (files.length === 1 ? 'tym pliku' : 'tych plikach') + '. ' + CARDS_FOOTER
  }
  const body = cards.map((p) =>
    '--- ' + p.path + (p.card ? ' (karta reguł)' : ' (PEŁNY wzorzec — karty brak)') + ' ---\n' + p.content,
  ).join('\n')
  return '\n=== KARTY REGUŁ — ' + title + ' ===\n' + body +
    '\n=== koniec kart ===\n\nMasz komplet reguł POWYŻEJ. ' + CARDS_FOOTER
}

// Koszt implementera to w ~90% cache-read, czyli kontekst rosnący z każdą turą (metryki
// 2026-09-15: ~2,5 M tokenów cache-read na krok implementera). Każdy wynik Grepa i każdy pełny
// Read zostaje w kontekście do końca i jest płacony przy każdej kolejnej turze. Lokalizowanie
// idzie więc do Explore (Haiku, osobny kontekst — wraca sam wniosek), a własny Read/Grep tylko
// tam, gdzie implementer faktycznie edytuje. Agenci stackowi mają to w swoich plikach; ten blok
// obowiązuje też `general-purpose`, który żadnego pliku agenta nie ma.
const SEARCH_BUDGET =
  '\n\nSZUKANIE W REPO — trzy zasady, bo Twój kontekst jest kosztem:\n' +
  '1. LOKALIZOWANIE („gdzie jest X", „które pliki dotykają Y", „czy istnieje helper Z", ' +
  '„jak wygląda podobny handler") → JEDNO zbiorcze wywołanie subagenta Explore (Task, ' +
  'subagent_type: Explore) z listą wszystkich pytań naraz; z jego odpowiedzi bierzesz ścieżki ' +
  'i linie, nie treść. Sam nie grepuj po src/ ani po całym pakiecie.\n' +
  '2. CZYTANIE → Read wyłącznie plików, które będziesz edytować, i tych, których sygnatury ' +
  'importujesz; plik > 300 linii czytaj z offset/limit wokół miejsca, które Cię interesuje.\n' +
  '3. WŁASNY Grep/Glob tylko celowany: konkretny symbol w konkretnym katalogu, z limitem ' +
  'wyników — nigdy wzorzec ogólny po całym drzewie.\n' +
  'Zbiorczy Explore na starcie warstwy jest tańszy niż trzy własne grepy; dziesięć własnych ' +
  'grepów jest droższych niż cała implementacja.'

// Zakaz cofania — obowiązuje KAŻDY prompt implementera i KAŻDY prompt naprawczy.
// Cofnięcie to jedyny sposób, w jaki zweryfikowana praca znika NIE ZOSTAWIAJĄC ŚLADU
// w diffie, który człowiek ogląda przed commitem.
const NO_REVERT =
  '\n\nZAKAZ COFANIA: `git checkout`, `git restore`, `git stash` i `git reset` są zakazane ' +
  'na KAŻDEJ ścieżce, zero wyjątków — także „to tylko mój plik" i „przywracam, jak było". ' +
  'Plik, który uważasz za spoza swojego zakresu, ZGŁOŚ w raporcie i zostaw nietknięty. ' +
  'Do zapisania i przywrócenia stanu używaj `cp`, nigdy gita.' +
  // ORC-087: ai-os-bot BOT-023 — implementery warstwy zacommitowały 4 commity mimo
  // STAGE_NOT_COMMIT; prompt nigdzie tego nie zakazywał (tylko cofanie).
  '\nZAKAZ COMMITOWANIA: `git commit`, `git commit --amend`, `git push`, `git tag` i `git rebase` ' +
  'są zakazane — przebieg kończy się „staged, not committed", commit robi człowiek. Zmiany ' +
  'zostają w drzewie roboczym; `git add` jest zbędny (robi go orchestrator po bramce końcowej).' +
  // ORC-154: hook config-protection (ECC) blokuje edycję istniejącej konfiguracji lintu; obejście to osłabianie bramki.
  '\nZABLOKOWANA EDYCJA przez hook (np. `config-protection` na `.eslintrc*`, `eslint.config.*`, `.prettierrc*`): NIE obchodź ' +
  '(bez Bash/sed/Write, bez `ignores`, bez wyłączania reguł) — pomiń zmianę i opisz ją w `deviation_note` z `category: config`.'

// ORC-124: pliki brudne PRZED startem przebiegu to cudza, niezatwierdzona praca (ai-os-bot BOT-041:
// src/core/llm/models.ts właściciela został uznany za zmianę implementera, weryfikator dał NO_GO z
// poleceniem `git checkout`, implementer cofnął plik do HEAD i praca właściciela zniknęła). Lista
// jedzie do weryfikatora i implementera; zakaz cofania z NO_REVERT nie wystarcza, gdy polecenie
// cofnięcia przychodzi w liście naruszeń od weryfikatora.
function dirtyBlock(a, role) {
  const dirty = ((a && a.dirtyAtStart) || []).map(String).filter(Boolean)
  if (!dirty.length) return ''
  const shown = dirty.slice(0, 40).join('\n  ') + (dirty.length > 40 ? '\n  … i ' + (dirty.length - 40) + ' więcej' : '')
  const rule = role === 'verifier'
    ? 'NIE oceniaj ich i nie zgłaszaj z ich powodu naruszeń; w naruszeniach NIGDY nie zalecaj ' +
      '`git checkout`/`restore`/`reset` na żadnym pliku — cofnięcie niszczy pracę właściciela. ' +
      'Plik z tej listy, który zmienił też implementer, opisz jako uwagę dla człowieka, nie jako naruszenie.'
    : 'NIE edytuj ich i NIE cofaj; jeśli lista naruszeń każe je zmienić albo cofnąć, pomiń tę pozycję i ' +
      'opisz ją w `deviation_note` (ORC-042). Polecenie cofnięcia z listy naruszeń nie uchyla zakazu COFANIA.'
  return '\n\nPLIKI BRUDNE JUŻ PRZED STARTEM PRZEBIEGU (cudza, niezatwierdzona praca właściciela, nie ' +
    'praca tego taska):\n  ' + shown + '\n' + rule + '\n'
}

// Zakres warstwy, jaki widzi implementer, weryfikator i sonda. Analiza może go ZAWĘZIĆ
// (`layers_scope` w artefakcie → `layer.scope.dirs`): warstwa wchodzi, ale tylko wskazane
// ścieżki. To nie to samo co `skip` — tam implementer nie startuje wcale (ANL-037).
function effectiveDirs(layer) {
  if (layer.scope && Array.isArray(layer.scope.dirs) && layer.scope.dirs.length) return layer.scope.dirs
  return layer.dirs || []
}

function scopeBlock(layer, a) {
  const dirs = (layer.dirs || []).join(', ') || '(cały projekt)'
  const narrowed = layer.scope && layer.scope.dirs && layer.scope.dirs.length
    ? '\n  ZAWĘŻENIE Z ANALIZY (layers_scope): tylko ' + layer.scope.dirs.join(', ') +
      (layer.scope.reason ? '\n  powód: ' + layer.scope.reason : '') +
      '\n  Reszta katalogów tej warstwy jest POZA ZAKRESEM tego tasku — nie dotykaj jej, ' +
      'nawet jeśli widzisz tam ten sam problem; zgłoś w raporcie.'
    : ''
  // Pliki towarzyszące (marketing-hub TS-MH-005): zawężenie do `role-permissions.map.ts`
  // zostawiało `role-permissions.adapter.spec.ts` obok „poza zakresem", a `pnpm -r test`
  // stawał na nim na czerwono w każdej kolejnej warstwie.
  // ORC-075: WYJĄTEK towarzyszący zakłada, że test tego pliku to praca TEJ warstwy — fałsz,
  // gdy ten sam przebieg ma osobną, późniejszą jednostkę `tests: true` (np. `testing:testing`
  // z units[], ORC-064), której `dirs` i tak pokrywają te same katalogi. Bez tego zastrzeżenia
  // implementer bez uprawnień do pisania testów (rola zakazuje delegacji, layer bez Task) i
  // weryfikator NO_GO'owali brak pliku towarzyszącego 3x, mimo że test-authoring już jest
  // zaplanowany w tym samym przebiegu (grant-flow TS-RATE-003, application:application).
  const testingUnits = layer.tests
    ? []
    : (a && Array.isArray(a.layers) ? a.layers : []).filter((l) => l && l.tests === true)
  const deferNote = testingUnits.length
    ? '\n  Jeśli katalog brakującego pliku towarzyszącego pokrywa się z zakresem osobnej ' +
      'jednostki tego przebiegu z `tests: true` (' + testingUnits.map((l) => l.id).join(', ') +
      ') — to JEJ praca, nie luka tej warstwy; nie zgłaszaj tego jako naruszenie tutaj.'
    : ''
  // ORC-127: jednostki tego samego przebiegu dzielą bazę diffu (HEAD), a plik bywa wspólny — w diffie
  // względem HEAD są też hunki wcześniejszych jednostek. Weryfikator jednostki wpisywał taki plik do
  // unverified_scope („1099 linii, hunki innych warstw") i 3 próby kończyły halt (juz-ide-api-1
  // TS-SEC-D0-FOLLOWUPS-001, infrastructure:retry-const).
  const sharedNote = String(layer.id).indexOf(':') !== -1
    ? '\n  Jednostka tego przebiegu: plik z zakresu może zawierać też zmiany INNYCH jednostek (diff względem ' +
      'HEAD jest wspólny). Oceniaj i zmieniaj wyłącznie fragmenty wynikające z powodu tej jednostki; hunki ' +
      'pozostałych ocenia ich własny weryfikator — nie wpisuj pliku do `unverified_scope` z tego powodu.'
    : ''
  return 'ZAKRES WARSTWY\n  id: ' + layer.id + '\n  katalogi: ' + dirs + sharedNote +
    (layer.role ? '\n  rola: ' + layer.role : '') + narrowed +
    '\nPlik spoza tych katalogów jest POZA ZAKRESEM, nie brakujący.' +
    '\nWYJĄTEK — pliki towarzyszące: test (*.spec.*, *.test.*, test_*.py, *_test.py) w tym samym katalogu i z tym samym ' +
    'rdzeniem nazwy co plik z zakresu (x.map.ts → x.adapter.spec.ts) należy do zakresu. Gdy ' +
    'zmieniasz kontrakt pliku, zaktualizuj jego test obok.' +
    // ORC-087: ai-gateway TS-AIG-013 — zatwierdzona zależność (prom-client) nie mogła zostać
    // dodana, bo `package.json`/lockfile leżą poza `src/`; warstwa stanęła na BLOCKED_BY_PRIOR.
    // grant-flow TS-UI-003 dotknął .npmrc/package.json/pnpm-workspace.yaml z tego samego powodu.
    '\nWYJĄTEK — manifesty zależności: `package.json` (korzenia i pakietu warstwy), lockfile ' +
    '(`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`), `pnpm-workspace.yaml` i `.npmrc` ' +
    'wolno zmienić WYŁĄCZNIE wtedy, gdy zatwierdzona analiza/decyzja wymaga nowej zależności ' +
    'lub konfiguracji workspace — to praca tej warstwy, nie plik spoza zakresu. Weryfikator ' +
    'nie zgłasza ich jako „poza zakresem".' +
    (layer.tests
      ? '\nBUSINESS_RULES (`.md`/`.yaml`): ta warstwa ich NIE edytuje (hook `check-test-implementer-scope` to blokuje). ' +
        'Znaczniki testów (TP5) wpisuje warstwa, która dodaje regułę; brak lub zła ścieżka = notatka w raporcie, ' +
        'nie naruszenie tej warstwy.'
      : '\nWYJĄTEK — `BUSINESS_RULES.md`/`.yaml` kontekstu: dodajesz lub zmieniasz regułę → zaktualizuj wpis razem ze ' +
        'znacznikami testów (TP5), wskazując spec zaplanowany dla tej reguły. To praca tej warstwy, nie plik spoza zakresu.') +
    deferNote
}

// Czerwień sondy, której implementer nie może naprawić w swoim zakresie, nie jest „brakiem
// zmian" — to blokada. Bez tej instrukcji implementer zwracał no-op, weryfikator no-op
// oceniał samo twierdzenie (bez wyniku sondy) i warstwa dostawała GO (TS-MH-005: 4/4 warstwy).
const RED_PROBE_RULE =
  '\n\nCZERWONA SONDA: poprzednia próba skończyła się czerwonym typecheckiem/testami (szczegóły ' +
  'w POPRAWCE niżej). Napraw to, jeśli przyczyna leży w Twoim zakresie. Jeśli leży POZA nim ' +
  '(plik innej warstwy, wcześniejszy błąd w repo) — NIE poprawiaj cudzego pliku i zwróć ' +
  'changed_files: [] z no_changes_reason „POZA ZAKRESEM: <plik:linia> — <co jest czerwone>". ' +
  'Przebieg zatrzyma się jako BLOCKED_BY_PRIOR do decyzji człowieka; to poprawny wynik, ' +
  'nie porażka.'

function buildImplPrompt(a, layer, attempt, violations, silentDeaths, probeRed, turnsLimit) {
  const spec = 'ZADANIE ' + a.task.id + (a.task.title ? ' — ' + a.task.title : '') +
    (a.task.taskFile ? '\nSpec: ' + a.task.taskFile + ' (przeczytaj go)' : '') +
    (a.task.analysisFile ? '\nAnaliza (zatwierdzona): ' + a.task.analysisFile : '')
  const decisions = (a.task.decisions || []).length
    ? '\n\nDECYZJE ZATWIERDZONE PRZEZ CZŁOWIEKA — stosuj, nie re-decyduj:\n' +
      a.task.decisions.map((d) => '- ' + d.id + ' ' + (d.topic || '') + ': ' + (d.choice || '')).join('\n')
    : ''
  // ORC-182: ta sama liczba trafia do `maxTurns` kroku (wołający podaje `turnsLimit`) i do promptu.
  // Bez `turnsLimit` (poprawka po bramce, testy) liczymy ją tak samo z samego zakresu warstwy.
  const turns = typeof turnsLimit === 'number' && turnsLimit > 0 ? turnsLimit : implBudget(a, layer, 0)
  const warnAt = Math.max(1, Math.floor(turns * IMPL_WARN_RATIO))
  const soft = '\n\nBUDŻET: twardy limit ' + turns + ' wywołań narzędzi (Read, Edit, Bash i każde inne). ' +
    'Po przekroczeniu krok kończy się BEZ wyniku, a cała praca z niego przepada. Licz wywołania. ' +
    // ORC-182: dotąd prompt mówił „~40 tur", a krok i tak padał na dokładnie 40. wywołaniu: agent mierzył w limit,
    // nie w margines przed nim. Próg ostrzegawczy leży przed limitem i jest liczbą, nie „gdy się kończy".
    'Przy ' + warnAt + '. wywołaniu PRZESTAŃ zaczynać nowe pliki: dokończ ten, który edytujesz, i ' +
    'NATYCHMIAST oddaj wynik w wymaganej formie ze stanem częściowym (w `changed_files` tylko to, co ' +
    'faktycznie zapisałeś; ścieżki plików, których NIE zdążyłeś zrobić, wpisz do `unfinished` i opisz w `summary`). Częściowy wynik jest wart więcej niż ' +
    'brak wyniku, a brak wyniku kosztuje powtórkę całej pracy. ' +
    // TS-MH-005: 4/4 ciche śmierci implementera infra na dokładnie 40. turze, po 13-35 wywołaniach
    // Bash — głównie pętle kompilacji. Sonda robi to samo raz, tanio, zaraz po implementerze.
    'Nie uruchamiaj kompilacji ani testów w pętli — sonda zrobi to zaraz po Tobie, a czerwień ' +
    'wróci do Ciebie jako lista poprawek.'
  const silent = silentDeaths
    ? '\n\nUWAGA: ' + silentDeaths + ' poprzednia(e) próba(y) tej warstwy skończyły się BEZ wyniku ' +
      '— budżet tur wyczerpany. Zakres jest najpewniej za duży. Zrób NAJMNIEJSZY kompletny ' +
      'fragment i oddaj wynik, zamiast zaczynać całość od nowa. Pliki mogły zostać częściowo ' +
      'zmodyfikowane przez poprzednią próbę — SPRAWDŹ ich stan przed edycją, nie zakładaj czystego drzewa.'
    : ''
  const fix = violations
    ? '\n\nPOPRAWKA (próba ' + attempt + ') — napraw dokładnie te naruszenia i nic poza nimi:\n' + violations
    : ''
  // ORC-091: drobne rzeczy znalezione w ANALIZIE (nie blokujące, łatwe) — tylko przy pierwszej
  // próbie warstwy (przy poprawce implementer ma już konkretną listę).
  const minorFromAnalysis = !violations && (a.task.minorFixes || []).length && a.autoFixMinor !== false
    ? '\n\nDROBNE POPRAWKI Z ANALIZY (nie blokujące, łatwe): wykonaj te, które leżą w zakresie TEJ warstwy, ' +
      'przy okazji, mechanicznie (bez zmiany zachowania i bez refaktoru); resztę pomiń:\n' +
      a.task.minorFixes.map((x, i) => (i + 1) + '. ' + x).join('\n')
    : ''
  const noop = '\n\nGDY WARSTWA NIE WYMAGA ZMIAN: jeśli po przeczytaniu specu i analizy stwierdzisz, że ' +
    'ten task nie dotyka tej warstwy (np. zmiana czysto infrastrukturalna, model domenowy bez zmian), ' +
    'NIE pisz niczego na siłę. Zwróć changed_files: [] i no_changes_reason z konkretnym uzasadnieniem: ' +
    'co sprawdziłeś i dlaczego nic tu nie trzeba (odwołaj się do decyzji D-x lub jednostek pracy z analizy). ' +
    'Pusta lista BEZ no_changes_reason liczy się jako niewykonana praca.'
  // ORC-135: plik do usunięcia wskazuje się w wyniku, nie zastępuje tombstone'em.
  const del = '\n\nUSUWANIE PLIKÓW: gdy zadanie wymaga USUNIĘCIA pliku z zakresu tej warstwy, wpisz jego ścieżkę ' +
    '(względną od korzenia repo) do `deleted_files`; usunie go silnik (`git rm`), także gdy nie masz Bash. ' +
    'NIE zostawiaj pustego pliku, `export {}` ani samego komentarza w miejsce usuwanego — pusty spec to ' +
    'czerwony test („No test suite found"). Usunięty plik nie wchodzi do `changed_files`. ' +
    'Silnik odrzuci ścieżkę spoza zakresu warstwy, bezwzględną, z `..`, ze spacją albo metaznakiem powłoki.'
  // Przy poprawce (violations) nie powtarzamy bloku SZUKANIE — implementer ma listę
  // plik/linia/reguła, nie ma czego lokalizować; blok tylko dokładałby kontekstu.
  const fixCards = violations ? cardsForFix(a, baseId(layer), violations) : null
  const cardsText = renderCards(fixCards ? fixCards.kept : cardsFor(a, baseId(layer)), undefined, cardBundle(a, baseId(layer))) +
    (fixCards && fixCards.cut.length
      ? '\nKarty pominięte w poprawce (' + fixCards.cut.length + '): ustalenia poniżej nie cytują ich reguł. ' +
        'Poprawiasz dokładnie te ustalenia i nic poza nimi; kartami powyżej się nie rozgałęziaj.\n'
      : '')
  return spec + decisions + '\n\n' + scopeBlock(layer, a) + '\n' + cardsText +
    (violations ? '' : SEARCH_BUDGET) + soft + silent + (probeRed ? RED_PROBE_RULE : '') + fix + minorFromAnalysis + noop + del +
    dirtyBlock(a, 'implementer') + NO_REVERT
}

// Pliki w drzewie roboczym — JEDNO polecenie dla bramki „kod istnieje", diff-sondy po cichej
// śmierci i listy plików bramki końcowej, żeby nie rozjechały się ponownie.
//   • `git diff --name-only <baza>` — śledzone, zmienione względem bazy, staged i unstaged
//     razem (sam `git diff --name-only` porównuje working tree z INDEKSEM, więc plik w pełni
//     zestage'owany — `A` — był niewidoczny);
//   • `git ls-files --others --exclude-standard` — nieśledzone, KAŻDY plik osobno (`git status
//     --short` zwija nowy katalog do jednej pozycji `?? contexts/audience/`).
// ai-gateway TS-AIG-015 i marketing-hub TS-MH-003/005: fałszywe „żaden plik nie zmieniony"
// przy zadaniach tworzących same nowe pliki.
function treeFilesCmd(base) {
  return 'git diff --name-only ' + (base || 'HEAD') + '; git ls-files --others --exclude-standard'
}

function buildTreeProbePrompt(base) {
  return 'W repo uruchom dokładnie: ' + treeFilesCmd(base) + '\nNIC więcej — nie czytaj plików, ' +
    'nie analizuj, nie poprawiaj. Zwróć połączoną listę ścieżek z obu poleceń (bez duplikatów).' +
    // ORC-087: wykrycie commitów implementera mimo STAGE_NOT_COMMIT (liczba commitów od bazy).
    (base ? ' Dodatkowo zwróć w `commits` wynik `git rev-list --count ' + base + '..HEAD` (liczba).' : '')
}

// ORC-103: odcisk drzewa roboczego — hash treści plików zmienionych względem bazy i nieśledzonych oraz statusu.
// Runda naprawcza po bramce końcowej (ORC-091) raportowała naprawę 13 ustaleń, a żaden plik nie
// zmienił mtime (marketing-hub TS-MH-007): lista `changed_files` implementera to jego twierdzenie,
// nie fakt. Odcisk przed i po rundzie to fakt.
function treeFingerprintCmd(base) {
  return '( { git diff --name-only -z ' + (base || 'HEAD') + '; git ls-files -o --exclude-standard -z; } | ' +
    'xargs -0 -r sha1sum 2>/dev/null; git status --porcelain ) | sha1sum'
}

function buildFingerprintPrompt(base) {
  return 'W repo uruchom dokładnie: ' + treeFingerprintCmd(base) + '\nNIC więcej. Zwróć w `fingerprint` ' +
    'pierwsze pole wyniku (40 znaków hex), bez zmian.'
}

// Prawda tylko gdy OBA odciski są znane i identyczne — brak odpowiedzi sondy to „nie wiadomo", nie „bez zmian".
function fixLeftTreeUnchanged(before, after) {
  return !!(before && after && before === after)
}

// ORC-139: werdykt związany z hashem drzewa. GO weryfikatora dotyczy dokładnie tego stanu kodu, który
// sprawdził; zmiana po weryfikacji unieważnia GO. Hash to `git write-tree` z TYMCZASOWEGO indeksu
// (`GIT_INDEX_FILE`) po `git add -A`: prawdziwy indeks i HEAD zostają nietknięte, pliki nieśledzone
// wchodzą, ignorowane nie, wynik zależy od treści i trybów plików, nie od mtime ani od tego, co jest
// już staged. Do repo trafiają wyłącznie luźne obiekty blob/tree (nieosiągalne, sprząta je `git gc`).
// Wyjątek: artefakty, które sam silnik dopisuje w trakcie i po przebiegu (stan przebiegu, dziennik
// pracy, telemetria, skrzynka odstępstw, plik analizy i taska — `layers_done`, `status`).
// Skrypt Workflow nie ma dostępu do powłoki, więc polecenie biegnie w sondzie (tak jak odcisk z
// ORC-103): kod składa komendę i waliduje odpowiedź (`parseTreeHash`), model jej tylko uruchamia.
// `.claude/agent-memory`: weryfikatory zapisują tam swoją pamięć także w trakcie bramki końcowej (w repo
// juz-ide jest śledzona w gicie); zapis unieważniał GO (TS-GROUPS-REACTION-COUNTS-001) i wymuszał powtórkę bramki.
const TREE_HASH_EXCLUDES = ['.claude/run-state', '.claude/work', '.claude/agent-memory', 'telemetry/events', 'telemetry/rollups', 'docs/tasks/_inbox']

// Wykluczenia trafiają do powłoki w apostrofach — ścieżka z innym znakiem niż [\w./@+-] jest pomijana.
// Pominięcie jest bezpieczne w stronę „nieaktualne” (więcej plików w haszu), nigdy w stronę „aktualne”.
function treeHashExcludes(a) {
  const extra = []
  if (a && a.task) {
    for (const f of [a.task.analysisFile, a.task.taskFile]) if (typeof f === 'string' && f) extra.push(f)
  }
  if (a && Array.isArray(a.treeHashExclude)) {
    for (const p of a.treeHashExclude) if (typeof p === 'string' && p) extra.push(p)
  }
  // ORC-150: plik brudny PRZED startem (cudza praca, ORC-090/124), którego nie obejmuje żadna warstwa, nie wchodzi do
  // stagingu ani nie jest oceniany, więc jego edycja przez równoległą sesję nie ma unieważniać GO (juz-ide-api-1
  // TS-SEC-USER-BLOCK-002: `docs/founder/granty/*` → halt cause=machine). Plik w zakresie warstwy zostaje w haszu.
  if (a && Array.isArray(a.dirtyAtStart) && a.dirtyAtStart.length && Array.isArray(a.layers)) {
    const owned = a.layers.filter((l) => effectiveDirs(l).length)
    for (const f of a.dirtyAtStart.slice(0, 300)) {
      if (typeof f === 'string' && f && !ownerLayersOf(f, owned).length) extra.push(f)
    }
  }
  const all = TREE_HASH_EXCLUDES.concat(extra).map((p) => p.replace(/^\.\//, '').replace(/\/+$/, ''))
  return [...new Set(all)].filter((p) => /^[\w./@+-]+$/.test(p) && p.indexOf('..') === -1 && p.charAt(0) !== '/')
}

// Sonda i hash drzewa muszą liczyć repo PROJEKTU, nie katalog, w którym akurat stoi agent (subagent dziedziczy cwd
// sesji, np. scratchpad: pusty hash, checki „skipped" albo fałszywie czerwone). Ścieżkę podaje prepare.
function repoRootCmd(a) {
  const p = a && a.task && a.task.project
  const safe = typeof p === 'string' && /^\/[\w./@+ -]+$/.test(p)
  return 'git ' + (safe ? '-C "' + p + '" ' : '') + 'rev-parse --show-toplevel'
}

function treeHashCmd(excludes, a) {
  // Wykluczenia zdejmujemy z tymczasowego indeksu PO `git add -A -- .`, a nie pathspecem `:(exclude)` w `add`:
  // `git add` kończy się błędem („paths are ignored by one of your .gitignore files”), gdy wykluczona ścieżka
  // istnieje na dysku i jest w .gitignore (telemetry/events), a wtedy hash byłby zawsze pusty.
  const specs = (excludes || []).map((p) => "':(top,literal)" + p + "'").join(' ')
  const drop = specs
    ? 'git ls-files -z -- ' + specs + ' | git update-index --force-remove -z --stdin && '
    : ''
  return '( cd "$(' + repoRootCmd(a) + ')" && _i="$(mktemp -u)" && ' +
    '{ export GIT_INDEX_FILE="$_i"; git add -A -- . >/dev/null && ' + drop + 'git write-tree; _rc=$?; ' +
    'rm -f "$_i" "$_i.lock"; [ "$_rc" -eq 0 ]; } )'
}

function buildTreeHashPrompt(a) {
  return 'W repo uruchom dokładnie to jedno polecenie:\n' + treeHashCmd(treeHashExcludes(a), a) + '\n' +
    'NIC więcej — nie czytaj plików, nie analizuj, nie poprawiaj, nie ponawiaj. Zwróć w `tree_hash` jedyną linię ' +
    'jego wyjścia (40 albo 64 znaki hex), bez zmian. Gdy polecenie zakończy się błędem albo nic nie wypisze, ' +
    'zwróć pusty napis w `tree_hash`, a w `error` pierwsze 200 znaków komunikatu błędu (albo powód, dla którego ' +
    'polecenia nie uruchomiłeś, np. odmowa narzędzia) — nie zgaduj i nie licz hasha inaczej.'
}

// Odpowiedź sondy to twierdzenie modelu, więc przechodzi przez walidację kształtu: tylko pełny hash obiektu gita.
function parseTreeHash(raw) {
  if (typeof raw !== 'string') return null
  const h = raw.trim().toLowerCase()
  return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(h) ? h : null
}

// Zgodność hasha zapisanego przy werdykcie z bieżącym. Cztery stany:
//   fresh   — oba znane i równe: werdykt dotyczy obecnego kodu;
//   stale   — oba znane i różne: kod zmienił się po weryfikacji, werdykt NIEAKTUALNY;
//   missing — brak zapisanego hasha (artefakt sprzed ORC-139 albo sonda bez wyniku): OSTRZEŻENIE, nie błąd;
//   unknown — zapisany jest, ale bieżącego nie udało się policzyć albo któryś nie ma kształtu hasha.
function treeBinding(recorded, current) {
  if (recorded === undefined || recorded === null || recorded === '') {
    return { state: 'missing', warning: 'werdykt bez hasha drzewa — nie da się potwierdzić, że dotyczy obecnego kodu (artefakt sprzed ORC-139 albo sonda hasha bez wyniku)' }
  }
  const r = parseTreeHash(recorded)
  const c = parseTreeHash(current)
  if (!r || !c) {
    return { state: 'unknown', warning: 'hasha drzewa nie udało się porównać (' + (r ? 'bieżący' : 'zapisany') + ' nie jest poprawnym hashem obiektu gita)' }
  }
  if (r === c) return { state: 'fresh', hash: c }
  return {
    state: 'stale',
    before: r,
    after: c,
    reason: 'kod zmienił się po weryfikacji (drzewo ' + r.slice(0, 10) + ' → ' + c.slice(0, 10) + ') — werdykt nieaktualny',
  }
}

// ORC-140: wbudowana kontrola `conformance` (reguły ciała pliku z tools/conformance, ratchet względem SHA startu).
// W `checks:` stoi jako GOŁE id; komendę składa KOD (nie model i nie prepare), bo zakres zna dopiero ten moment:
// `effectiveDirs(layer)` (jednostka / layers_scope) i `a.dirtyAtStart` (cudza praca, ORC-124/130/132). Prepare podaje
// tylko `a.conformance.tool` (ścieżka do check.mjs) i `a.baseSha`. Ścieżki z frontmattera analizy trafiają do powłoki,
// więc przechodzą ten sam filtr co wykluczenia hasha drzewa (ORC-139).
const CONFORMANCE_ID = 'conformance'
const CONFORMANCE_MAX_SKIP = 60
function isConformanceCheck(c) { return String(c).trim() === CONFORMANCE_ID || /tools\/conformance\/check\.mjs/.test(String(c)) }
// Ścieżki trafiają do powłoki w apostrofach, więc litery (także spoza ASCII), cyfry, spacje i nawiasy z nazw Next.js
// (`[id]`, `(group)`) są bezpieczne; odrzucamy wszystko, co kończy apostrof albo coś uruchamia lub przekierowuje.
function conformancePathOk(p) {
  return typeof p === 'string' && /^[\p{L}\p{N} _.\/@+()[\],-]+$/u.test(p) && p.indexOf('..') === -1 && p.charAt(0) !== '-' && p.charAt(0) !== '/' && p.trim() === p
}
// Zakres kontroli: co wejdzie do komendy i co zostało odrzucone (raport w ostrzeżeniu, nie po cichu).
function conformanceScope(a, layer) {
  const dirs = effectiveDirs(layer || {})
  const dirty = a && Array.isArray(a.dirtyAtStart) ? a.dirtyAtStart : []
  const okDirty = dirty.filter(conformancePathOk)
  return {
    only: dirs.filter(conformancePathOk),
    droppedOnly: dirs.filter((d) => !conformancePathOk(d)),
    skip: okDirty.slice(0, CONFORMANCE_MAX_SKIP),
    droppedSkip: dirty.filter((d) => !conformancePathOk(d)),
    truncatedSkip: Math.max(0, okDirty.length - CONFORMANCE_MAX_SKIP),
  }
}
function conformanceBaseShaOk(a) { return !!a && typeof a.baseSha === 'string' && /^[0-9a-f]{40,64}$/.test(a.baseSha) }
function conformanceCommand(a, layer) {
  const tool = a && a.conformance && a.conformance.tool
  if (typeof tool !== 'string' || !/^\/[\w./@+-]+$/.test(tool) || tool.indexOf('..') !== -1) {
    // brak narzędzia = głośne "skipped" (exit 3), nigdy cichy sukces
    return 'sh -c \'echo "conformance: prepare nie podał ścieżki do tools/conformance/check.mjs (a.conformance.tool)" >&2; exit 3\''
  }
  const parts = ['node "' + tool + '" --changed --ratchet']
  if (conformanceBaseShaOk(a)) parts.push('--baseline-ref ' + a.baseSha)
  const sc = conformanceScope(a, layer)
  for (const d of sc.only) parts.push("--only '" + d + "'")
  for (const p of sc.skip) parts.push("--skip '" + p + "'")
  return parts.join(' ')
}

// ORC-149: każdy GOŁY check `test*` (`test`, `test:api`, `test:web`, `test:contracts`…) rozwija się do JEDNEJ komendy
// tools/scoped-tests/run.mjs, która woła `pnpm test:{integration|e2e} <pliki zmiany>`. Wcześniej sonda robiła `npm run <check>`,
// czyli CAŁĄ suitę pakietu (tysiące testów, testcontainers, wspólny flock repo) i nigdy nie uruchamiała testów integration/e2e,
// które napisał test-implementer (skrypt `test` je wyklucza). Hook block-unscoped-tests.js blokuje wszystkie inne formy, więc
// pozostawienie `npm run test` zepsułoby sondę. Komenda ze spacją (literalna) przechodzi bez zmian. Duplikaty po rozwinięciu
// (`test` + `test:api`) znikają: zakres jest jeden (pliki zmiany), więc drugi przebieg nic by nie dodał.
const SCOPED_TESTS_RE = /^test(:[A-Za-z0-9_-]+)*$/
function isScopedTestsCheck(c) { return SCOPED_TESTS_RE.test(String(c).trim()) }

// TASK-OBS-018: tryb cienia. Wpis `shadow:<skrypt>` (bez spacji) w `checks:` uruchamia skrypt package.json jak zwykły check,
// ale jego wynik trafia do OSOBNEGO pola `shadowLint` i do telemetrii (`step.checks`), nigdy do `lint`/`typecheck`/`tests`.
// Służy porównaniu kontroli deterministycznej z werdyktem weryfikatora tej samej warstwy i próby, bez wpływu na przebieg.
// Prefiks zostaje widoczny w wyjściu komendy (`SHADOW EXIT:<kod>`), bo sama nazwa skryptu (`lint:ddd`) zawiera „lint”
// i sonda zmapowałaby ją na blokujące pole `lint`.
const SHADOW_PREFIX = 'shadow:'
function isShadowCheck(c) {
  const s = String(c).trim()
  return s.startsWith(SHADOW_PREFIX) && s.length > SHADOW_PREFIX.length && !/\s/.test(s)
}
function shadowScript(c) { return String(c).trim().slice(SHADOW_PREFIX.length) }
function scopedTestsCommand(a, layer) {
  const tool = a && a.scopedTests && a.scopedTests.tool
  if (typeof tool !== 'string' || !/^\/[\w./@+-]+$/.test(tool) || tool.indexOf('..') !== -1) {
    // brak narzędzia = głośne "skipped" (exit 3), nigdy powrót do pełnej suity
    return 'sh -c \'echo "scoped-tests: prepare nie podał ścieżki do tools/scoped-tests/run.mjs (a.scopedTests.tool)" >&2; exit 3\''
  }
  const parts = ['node "' + tool + '"']
  if (conformanceBaseShaOk(a)) parts.push('--base ' + a.baseSha)
  for (const d of effectiveDirs(layer || {}).filter(conformancePathOk)) parts.push("--only '" + d + "'")
  return parts.join(' ')
}

// TASK-ORC-LINT-DELEGATION-001 (E1): wbudowana kontrola `lint-ratchet` — skrypt RATCHET PROJEKTU (np. `lint:ddd:ratchet`) na plikach
// zmiany warstwy. Jak `conformance`, w `checks:` stoi jako GOŁE id; skrypt i regex plików podaje projekt (runtime.yml →
// prepare → `a.projectLint`), a zakres liczy tools/lint-ratchet/run.mjs (git, --only, --skip), nie sonda. Wynik ma WŁASNE pole
// `projectLint` (nie `lint`: nazwa skryptu zawiera „lint", a pole `lint` ma historię, TASK-ORCH-LINT-BASELINE-001).
const LINT_RATCHET_ID = 'lint-ratchet'
function isLintRatchetCheck(c) { return String(c).trim() === LINT_RATCHET_ID || /tools\/lint-ratchet\/run\.mjs/.test(String(c)) }
const LINT_SCRIPT_RE = /^[A-Za-z0-9:_-]{1,64}$/
// regex trafia do powłoki w apostrofach: odrzucamy apostrof i znaki sterujące (reszta jest literalna w '...')
function lintMatchOk(m) { return typeof m === 'string' && m.length > 0 && m.length <= 200 && !/['\u0000-\u001f]/.test(m) }
function lintRatchetCommand(a, layer) {
  const cfg = (a && a.projectLint) || {}
  const tool = cfg.tool
  if (typeof tool !== 'string' || !/^\/[\w./@+-]+$/.test(tool) || tool.indexOf('..') !== -1) {
    return 'sh -c \'echo "lint-ratchet: prepare nie podał ścieżki do tools/lint-ratchet/run.mjs (a.projectLint.tool)" >&2; exit 3\''
  }
  if (typeof cfg.script !== 'string' || !LINT_SCRIPT_RE.test(cfg.script)) {
    return 'sh -c \'echo "lint-ratchet: projekt nie podał skryptu (verification.lint_ratchet.script w runtime.yml)"; exit 3\''
  }
  const parts = ['node "' + tool + '" --script ' + cfg.script]
  if (conformanceBaseShaOk(a)) parts.push('--base ' + a.baseSha)
  if (lintMatchOk(cfg.filesMatch)) parts.push("--match '" + cfg.filesMatch + "'")
  const sc = conformanceScope(a, layer)
  for (const d of sc.only) parts.push("--only '" + d + "'")
  for (const p of sc.skip) parts.push("--skip '" + p + "'")
  return parts.join(' ')
}
// Treść poprawki dla implementera przy czerwonym `projectLint`: dosłowny raport skryptu projektu + co z nim zrobić.
function lintRatchetFixText(probe) {
  return 'LINT PROJEKTU (ratchet względem SHA startu) — popraw KAŻDĄ regresję poniżej: wzrost liczby trafień reguły w pliku względem punktu ' +
    'odniesienia (dług sprzed zmiany się nie liczy; wzrost reguły na poziomie `warn` też blokuje). Napraw kod, NIE wyłączaj reguł ' +
    'i nie dopisuj komentarzy eslint-disable ani wpisów do ignore.\n' +
    String((probe && probe.projectLintReport) || '(sonda nie zwróciła raportu — uruchom skrypt lint-ratchet projektu na zmienionych plikach)')
}
function lintRatchetViolations(probe) {
  const lines = String((probe && probe.projectLintReport) || '').split('\n').map((l) => l.trim()).filter((l) => /\S/.test(l)).slice(0, 40)
  return lines.length ? ['lint projektu (ratchet): ' + lines.join(' | ')] : ['lint projektu (ratchet) zwrócił fail bez raportu (sprawdź ręcznie skrypt lint-ratchet projektu)']
}

// TASK-ORC-DEPVALIDATE-PROBE-001 (ORC-180): kontrola `dep:validate` (dependency-cruiser, blok dep-cruiser) ma WŁASNE pole sondy
// `depValidate` i `depValidateReport`. W `checks:` stoi jako zwykła nazwa skryptu package.json (jak `typecheck`), więc, inaczej niż
// `conformance` i `lint-ratchet`, silnik nie składa komendy: sonda uruchamia ją generycznie, a pole wskazuje PO NAZWIE skryptu w prompcie.
// Wcześniej pole wybierał model sondy wg tego, co komenda robi (`lint` albo `typecheck`), albo żadne: wtedy czerwone wyjście znikało
// bez śladu. Rozpoznajemy tylko dokładną nazwę (`shadow:dep:validate` zostaje w `shadowLint`, jak każda kontrola cienia).
const DEP_VALIDATE_ID = 'dep:validate'
function isDepValidateCheck(c) { return String(c).trim() === DEP_VALIDATE_ID }
// Treść poprawki dla implementera przy czerwonym `depValidate`: dosłowne linie błędów dependency-cruiser + co z nimi zrobić.
function depValidateFixText(probe) {
  return 'GRANICE WARSTW (dependency-cruiser, skrypt dep:validate) — popraw KAŻDE naruszenie reguły o severity `error` poniżej: zmień importy ' +
    'tak, żeby zależność szła w kierunku, który reguła dopuszcza. Napraw kod, NIE luzuj konfiguracji dependency-cruiser i nie dopisuj wyjątków ani ignorów.\n' +
    String((probe && probe.depValidateReport) || '(sonda nie zwróciła raportu — uruchom skrypt dep:validate projektu i popraw naruszenia reguł z severity error)')
}
function depValidateViolations(probe) {
  const lines = String((probe && probe.depValidateReport) || '').split('\n').map((l) => l.trim()).filter((l) => /\S/.test(l)).slice(0, 40)
  return lines.length ? ['granice warstw (dep:validate): ' + lines.join(' | ')] : ['granice warstw (dep:validate) zwróciły fail bez raportu (sprawdź ręcznie skrypt dep:validate projektu)']
}

// Jeden predykat „sonda czerwona" zamiast kopii warunku w każdej funkcji decyzyjnej: dopisanie kolejnego pola sondy nie może
// zgubić żadnego miejsca (odroczenia ORC-082/099/103 i flaky też muszą widzieć czerwone `conformance`).
function probeIsRed(probe) {
  return !!probe && (probe.typecheck === 'fail' || probe.tests === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail')
}

// Treść poprawki dla implementera przy czerwonym `conformance`: dosłowny raport narzędzia + co z nim zrobić.
function conformanceFixText(probe) {
  return 'REGUŁY CIAŁA PLIKU (tools/conformance, ratchet względem SHA startu) — popraw KAŻDE ustalenie NEW poniżej. ' +
    '`throw` w handlerze komendy → `Result.fail(...)` (także w metodach prywatnych); BullMQ/@InjectQueue w handlerze → port ' +
    '(karta command-handler-queue-port). Wyjątku nie dopisuj sam: ustalenie `exception-new` i zmiana .claude/conformance.json czekają na człowieka.\n' +
    String((probe && probe.conformanceReport) || '(sonda nie zwróciła raportu — uruchom tools/conformance/check.mjs --changed --ratchet)')
}

// Pojedyncze naruszenia z raportu narzędzia (linie `✗ NEW plik:linia [REGUŁA] metoda — tekst`), do `violations` bramki końcowej.
// ORC-167: która gałąź MASZYNOWA zmieniła (albo wymusiła) werdykt bramki końcowej — bez tego przebieg z bramką GO i końcowym
// NO_GO nie mówi, czy zadziałało conformance, unverified_scope, czy brak werdyktu. Krótkie kody `gałąź@runda`, bez treści ustaleń.
function noteGateOverride(report, branch, round) {
  report.finalGateOverrides = (report.finalGateOverrides || []).concat(branch + '@' + round)
}
// ORC-167: ratunek po cichej śmierci implementera (sonda diffu Haiku → weryfikacja istniejącego stanu). `files` = ile plików
// warstwy sonda znalazła; 0 = pracy nie było, następuje powtórka. Kolektor łączy wpis z krokiem `<warstwa>-impl` bez wyniku.
function noteSilentRescue(report, layerId, attempt, files) {
  report.silentRescues = (report.silentRescues || []).concat({ layer: layerId, attempt: attempt, files: files })
}
function isGoVerdict(v) {
  return !!v && String(v.verdict).toUpperCase() === 'GO'
}
function conformanceViolations(probe) {
  const lines = String((probe && probe.conformanceReport) || '').split('\n')
    .map((l) => l.trim().replace(/^[>*\-\s]+/, '')).filter((l) => /^✗/.test(l)).map((l) => l.replace(/^✗\s*(?:NEW\s*)?/, ''))
  return lines.length ? lines : ['conformance: kontrola reguł ciała pliku zwróciła fail bez raportu (sprawdź ręcznie: tools/conformance/check.mjs --changed --ratchet)']
}

// Sonda: deterministyczne bramki uruchomione RAZ, tanio, bez czytania kodu. Verifier
// dostaje jej wynik jako FAKT i ma zakaz ponawiania — inaczej ten sam typecheck wykonuje
// się kilkadziesiąt razy, a każde 16-23 KB wyjścia zostaje w kontekście na resztę przebiegu.
function buildProbePrompt(a, layer) {
  // ORC-140: wbudowane id `conformance` rozwija się tu do komendy dosłownej (zakres warstwy, SHA startu, pliki cudze)
  const checks = [...new Set((layer.checks || []).map((c) => (isConformanceCheck(c) && !/\s/.test(String(c).trim()) ? conformanceCommand(a, layer) : isScopedTestsCheck(c) ? scopedTestsCommand(a, layer) : isLintRatchetCheck(c) && !/\s/.test(String(c).trim()) ? lintRatchetCommand(a, layer) : c)))]
  // ORC-016 (2026-09-27 uzupełnienie kodem — do tej pory czysta proza): goły `npm run <check>`
  // w monorepo z turbo/nx (`dependsOn: ["^build"]`) buduje WSZYSTKIE zależności upstream, nie
  // tylko pakiet tej warstwy. Silnik Workflow nie ma dostępu do fs (patrz nagłówek pliku), więc
  // lookup najbliższego package.json robi SONDA (ma Bash) — jedna funkcja powłoki, nie Node.
  // Zaobserwowane jako powtarzalne uszkodzenie packages/contracts/src/generated/* w feature-flags
  // (2026-09-27, TASK-0010, 2x w tym samym przebiegu: root `lint`→`turbo run lint`, złej wersji
  // toolchainu AJV psującej build kontraktów, którego ta warstwa w ogóle nie dotykała).
  const dirs = effectiveDirs(layer)
  const firstDir = dirs.length
    ? (/\.[a-z0-9]+$/i.test(dirs[0]) ? splitPath(dirs[0]).dir : dirs[0]).replace(/\/+$/, '')
    : null
  const pkgLookup = firstDir
    ? '_pkgdir() { d="' + firstDir + '"; while [ "$d" != "." ] && [ "$d" != "/" ] && [ -n "$d" ]; do ' +
      '[ -f "$d/package.json" ] && { echo "$d"; return; }; d=$(dirname "$d"); done; echo "."; }; ' +
      'PKGROOT=$(_pkgdir)\n' +
      // ORC-085: nazwy `checks` z bloków monorepo to nazwy skryptów ROOTA (`typecheck:web`), a
      // sonda biegnie w katalogu pakietu, gdzie skrypt nazywa się `typecheck` — wszystko
      // wychodziło „skipped" (grant-flow TS-UI-003, apps/web). Kolejność: dokładna nazwa w
      // pakiecie → nazwa bez sufiksu po „:" w pakiecie → dokładna nazwa w korzeniu repo.
      // Sufiks wolno odciąć TYLKO gdy równa się nazwie katalogu pakietu (`:web` dla apps/web) i
      // tylko ostatni segment — inaczej `lint:check` → `lint` (z --fix) zmieniałoby pliki.
      '_chk() { s="$1"; b="${s%:*}"; sfx="${s##*:}"; bn=$(basename "$PKGROOT"); ' +
      'if [ "$PKGROOT" != "." ] && grep -q "\\"$s\\"[[:space:]]*:" "$PKGROOT/package.json" 2>/dev/null; then (cd "$PKGROOT" && npm run "$s"); ' +
      'elif [ "$PKGROOT" != "." ] && [ "$b" != "$s" ] && [ "$sfx" = "$bn" ] && grep -q "\\"$b\\"[[:space:]]*:" "$PKGROOT/package.json" 2>/dev/null; then (cd "$PKGROOT" && npm run "$b"); ' +
      'else npm run "$s"; fi; }\n'
    : ''
  // ORC-088: wpis `checks` ze spacją to KOMENDA dosłowna (`flutter analyze`, `go vet ./...`),
  // bez spacji — nazwa skryptu package.json. Flutter/Dart nie ma package.json, więc przy
  // samych nazwach skryptów checks było puste, sonda „skipped", weryfikatory nie kompilowały,
  // a realny błąd wychodził dopiero z ręcznego `flutter test` (juz-ide-mobile-app
  // DESIGN-SYSTEM-009, `presentation`, 9 wystąpień). Komendy dosłowne biegną z korzenia repo.
  const isLiteralCheck = (c) => /\s/.test(String(c).trim())
  const hasLiteral = checks.some(isLiteralCheck)
  const allLiteral = hasLiteral && checks.every(isLiteralCheck)
  const scriptOf = (c) => (isShadowCheck(c) ? shadowScript(c) : c)
  const cmds = checks.map((c) => isLiteralCheck(c) ? String(c).trim() : (firstDir ? '_chk ' + scriptOf(c) : 'npm run ' + scriptOf(c)))
  const scoped = effectiveDirs(layer).join(' ')
  // Pathspecy monorepo: `layer.dirs` to nazwy typu "__tests__/"/"domain/", nigdy katalogi
  // TOP-LEVEL repo (prawdziwa ścieżka to src/contexts/<ctx>/domain/...). Literalny pathspec
  // `-- domain/` czy `-- __tests__/` dopasowuje TYLKO katalog o tej dokładnej ścieżce od
  // korzenia repo — czyli nic, w monorepo z zagnieżdżeniem. Magic pathspec `:(glob)**/x/**`
  // dopasowuje x niezależnie od głębokości. Bez tego `newTestBlocks` liczy 0 zawsze,
  // niezależnie od realnej zawartości (zweryfikowane, TASK-KAIZEN-002 audyt 2026-09-09).
  // Zawężenie z `layers_scope` może wskazać pojedynczy PLIK (…/error-codes.ts) — wtedy
  // bez końcowego `/**`, bo `plik.ts/**` nie dopasuje niczego.
  // Dla pliku dochodzą testy z jego katalogu (pliki towarzyszące — patrz scopeBlock).
  // ORC-078 (docs/decisions/orchestrate-rule-history.md#orc-078): Flutter/Dart rozdziela
  // lib/ i test/ BEZ wspólnego segmentu (lib/core/design/x.dart -> test/core/design/
  // x_test.dart, NIE test/lib/core/design/...). `dirs` z prefiksem lib/ (pełna ścieżka od
  // korzenia repo, jak w --overrides) budowały pathspec `:(glob)**/lib/core/design/**`,
  // który nigdy nie trafia w drzewo testów — newTestBlocks liczyło 0 niezależnie od realnej
  // zawartości (juz-ide-mobile-app DESIGN-SYSTEM-009, DEV-orc-035-presentation). Dopisujemy
  // wariant BEZ segmentu lib/ OBOK oryginalnego (nie zamiast) — nie zawęża dopasowania dla
  // stacków, gdzie test/ faktycznie lustrzanie odwzorowuje lib/ z segmentem.
  const globScoped = effectiveDirs(layer)
    .flatMap((d) => (/^lib\//.test(d) ? [d, d.replace(/^lib\//, '')] : [d]))
    .map((d) => {
      if (!/\.[a-z0-9]+$/i.test(d)) return "':(glob)**/" + d.replace(/\/$/, '') + "/**'"
      const sp = splitPath(d)
      return "':(glob)**/" + d + "'" + companionGlobs(sp.dir, sp.stem).map((g) => " ':(glob)**/" + g + "'").join('')
    })
    .join(' ') || '.'
  // ORC-104: sonda biegnie z korzenia repo bez względu na cwd agenta. `_pkgdir` i `git ls-files` liczą ścieżki
  // względem cwd — po `cd` w podkatalog (juz-ide-api-1, wcześniej grant-flow) npm odpalał się w złym katalogu.
  // ORC-105: przypisanie z `|| exit 1`, dopiero potem cd — poza repo git `cd "$(…)"` robiło `cd ""` (sukces).
  const rootAnchor = '_root=$(' + repoRootCmd(a) + ') || exit 1\ncd "$_root" || exit 1\n'
  const run = cmds.length
    // ORC-094: OSOBNY log na każdy check. Wspólny `/tmp/check-<warstwa>.log` drugi check nadpisywał
    // pierwszy — marketing-hub TS-MH-013: po `lint:check:api` log nie zawierał już błędów `tsc`,
    // więc `tsErrors` było puste i odroczenie ORC-082 nie miało czego sparsować.
    // ORC-106: logi /tmp/check-<warstwa>-N.log z poprzednich przebiegów zostawały w /tmp, a grepy po
    // `-*.log` (tsErrors, testFailFiles) zbierały je razem z bieżącymi (18 ścieżek vs 1 plik w podsumowaniu).
    ? rootAnchor + 'rm -f /tmp/check-' + layer.id + '-*.log\n' + pkgLookup + cmds.map((c, i) => c + ' > /tmp/check-' + layer.id + '-' + (i + 1) + '.log 2>&1; echo "' + (isShadowCheck(checks[i]) ? 'SHADOW ' : '') + 'EXIT:$?"').join('\n') +
      (firstDir
        ? '\nGdy $PKGROOT wyjdzie jako "." (brak package.json na ścieżce do zakresu warstwy) — ' +
          'checks poleciały na PEŁNYM repo; zaznacz to WPROST w swojej odpowiedzi (ORC-016: ' +
          'świadome pełne uruchomienie, nie milczące domyślne).'
        : '')
    : '(brak checks w runtime.yml dla tej warstwy — NIE uruchamiaj żadnego test runnera ani ' +
      'typechecku z własnej inicjatywy, choćby "dla pewności"; zgłoś "skipped" dla obu pól. ' +
      'Incydent 2026-09-09: sonda odpaliła całą suitę (301s, 34003 testy) mimo pustych checks ' +
      'i oberwała fałszywym NO_GO od niepowiązanego, znanego-flaky testu entropii.)'
  const delta = layer.tests
    ? '\nPolicz przyrost bloków wykonywalnych w zmianie w drzewie roboczym (samo LICZENIE, ' +
      'wynik to jedna liczba, nie treść zmian). Dwie pułapki naraz w jednym poleceniu: ' +
      '`git add -N` (intent-to-add, NIE stage\'uje treści) żeby nowe nieotrackowane pliki ' +
      'weszły do zwykłego diffa jak reszta; magic pathspec `:(glob)**/x/**` żeby ' +
      'dopasować katalog x na dowolnej głębokości monorepo, nie tylko od korzenia:\n' +
      // `test\(` samo nie łapie `testWidgets(` (Flutter/Dart) — po "test" jest "W", nie "(".
      // `group(` to odpowiednik `describe(` w pakiecie test Dart. Bez obu dwóch sonda liczy
      // 0 nawet przy realnych, przechodzących testach (fałszywy NO_GO, juz-ide-mobile-app,
      // 2026-09-09). WL6: `git diff` i `| grep -c` MUSZĄ być w jednej linii źródła tego
      // pliku — reguła czyta tylko pierwszą fizyczną linię za "git diff" (K93 regresja,
      // 2026-09-09: rozbicie na dwie linie dla pathspecu zgasiło wykrywanie licznika).
      // `diff HEAD`, nie gołe `diff`: bez bazy porównanie idzie working tree ↔ indeks, więc
      // plik zestage'owany przez agenta (`A`/`AM`) liczył 0 (ai-gateway TS-AIG-015, 3 próby
      // i ESCALATE na gotowych testach). `.each/.only/.skip/.concurrent` przed `(`, bo
      // `describe.each(` to nadal blok wykonywalny.
      // ORC-096: `git add -N -- <wzorce>` przerywa w CAŁOŚCI ("fatal: pathspec … did not match any
      // files"), gdy choć jeden wzorzec nic nie dopasowuje — a dla wpisów-plików (package.json)
      // generujemy też wzorce `*.spec.*`/`*.test.*`, które zwykle nic nie dopasowują. Nowy plik testu
      // zostawał nieśledzony i przyrost wychodził 0 (ai-os-bot BOT-024, u14: 19 zielonych testów,
      // halt „zero testów"). ls-files -o zwraca tylko istniejące nieśledzone pliki, bez błędu.
      '  git ls-files -o --exclude-standard -z -- ' + globScoped + ' | xargs -0 -r git add -N -- 2>/dev/null; git diff HEAD -U0 -- ' + globScoped + " | grep -cE '" + testBlockRegex() + "' \n" +
      'i zwróć go jako newTestBlocks.'
    : ''
  // „Ostatnie 40 linii" gubi błąd, gdy PO nim w tym samym logu leży dużo ostrzeżeń z
  // katalogów spoza zakresu warstwy (monorepo, jeden `lint:check` na cały repo) — implementer
  // widzi tylko cudzy ogon i ogłasza no-op, mimo że błąd W JEGO zakresie jest wcześniej w tym
  // samym pliku (marketing-hub TS-MH-006, testing:knowledge, 2x z rzędu na tym samym tasku:
  // 3 błędy import/order w nowo dodanym pliku warstwy zgubione za ostrzeżeniami z shared/).
  // Grep po własnym zakresie NAJPIERW — błąd w Twoich plikach nie może zniknąć za cudzym
  // ogonem logu, niezależnie od jego długości; tail zostaje jako fallback dla błędów bez
  // ścieżki (np. konfiguracyjnych), których grep z natury nie złapie.
  const scopeGrep = effectiveDirs(layer)
    .map((d) => String(d).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  const tailInstruction = scopeGrep
    ? ' Przy niezerowym: NAJPIERW `grep -hE \'' + scopeGrep + '\' /tmp/check-' + layer.id + '-*.log` — ' +
      'linie z Twojego WŁASNEGO zakresu, w CAŁOŚCI, niezależnie od tego, ile linii to da. ' +
      'Dopiero gdy ten grep nic nie znajdzie (błąd bez ścieżki pliku, np. konfiguracyjny) — ' +
      'zwróć ostatnie 40 linii CAŁEGO logu w `tail`.'
    : ' Przy niezerowym — zwróć ostatnie 40 linii w `tail`.'
  // ORC-137 (marketing-hub TS-MH-010, DEV-orc-026): sonda streściła ogon i przypisała błąd import/order do
  // `business-rule.decorator.ts` zamiast do `permissions.guard.spec.ts`; runda naprawcza nie mogła trafić w
  // błąd i trzy próby przepadły. Eslint (format stylish) wypisuje ścieżkę pliku w OSOBNEJ linii nad jego
  // błędami, więc tail złożony z samych linii błędów gubi, czyj to błąd — a parafraza zgaduje.
  const verbatimInstruction = ' `tail` to CYTAT: skopiuj linie z logu bez zmian i bez streszczania. Błędy lintu ' +
    'wypisywane pod linią z nazwą pliku (eslint) kopiuj RAZEM z tą linią nagłówkową — błąd bez swojej ścieżki ' +
    'nie wolno przypisać do żadnego pliku. Nie zgaduj, do którego pliku należy błąd, i nie podawaj ścieżki, ' +
    'której nie ma w logu.'
  // ORC-134: awaria samej sondy (brak pamięci) nie zostawia żadnego `error TS`, a bez kodu wyjścia w `tail`
  // silnik nie odróżni jej od czerwieni kodu (juz-ide-api-4 TS-MAP-MARKER-PRIVACY-001: EXIT 134).
  const crashInstruction = ' Gdy kod wyjścia to 134 albo 137, albo log zawiera „heap out of memory" / „Killed" — ' +
    'zacznij `tail` od dosłownego `EXIT:<kod>` (to awaria maszyny, nie błąd kodu).'
  // ORC-082 (uzupełnienie): surowe linie błędów TS jako OSOBNE pole. ORC-082 parsował `tail`, a `tail` agent
  // sondy potrafił sparafrazować („Missing method X…") — parser nie widział błędu, wyjątek
  // nie zadziałał i warstwa domain stanęła na BLOCKED_BY_PRIOR (juz-ide-api-1, 2026-09-30).
  const tsErrorsInstruction = cmds.length
    ? ' Przy niezerowym typecheck dodatkowo zwróć w `tsErrors` WYNIK DOSŁOWNIE (bez streszczania, ' +
      // ORC-107: linie błędów tsc ORAZ mypy/pyright (`path.py:12: error: …`, także bez ścieżki);
      // ORC-110: oraz `dart analyze`/`flutter analyze` (`error • … • lib/a.dart:12:5 • kod`)
      'parafrazy i komentarza): `grep -hE \'error TS[0-9]+|(^|[[:space:]])error:|^[[:space:]]*error[[:space:]]+•\' /tmp/check-' + layer.id + '-*.log | head -60`.'
    : ''
  // ORC-099: przy czerwonych testach sonda zwraca nazwy padających plików i ich liczbę z podsumowania
  // runnera — silnik odracza testy, których WSZYSTKIE padające pliki należą do późniejszych warstw
  // (ai-gateway AIG-082 config-env: zmiana Config psuje registry.ts, potem ~36 testów w 15 plikach).
  const testFailInstruction = cmds.length
    ? ' Przy niezerowych testach dodatkowo zwróć: w `testFailFiles` WYNIK DOSŁOWNIE (bez streszczania): ' +
      '`grep -hE \'^[[:space:]]*(FAIL|FAILED)[[:space:]]\' /tmp/check-' + layer.id + '-*.log | head -80`, a w ' +
      '`testFilesFailed` LICZBĘ plików z podsumowania runnera (vitest „Test Files  N failed", jest ' +
      '„Test Suites: N failed"; pytest nie podaje plików — wpisz liczbę testów z „N failed"); ' +
      'gdy podsumowania nie ma — pomiń to pole.' +
      // ORC-103: niestabilne testy (czas, entropia) czerwone pod obciążeniem całego zestawu, zielone osobno
      // (grant-flow TS-PROJ-COMPANY-001: 3 pliki, 53/53 w izolacji) — ręczne obejście `tests=false`.
      ' Następnie JEDEN raz uruchom ponownie TYLKO te padające pliki, osobno (ORC-149: tym samym narzędziem ' +
      '`node "' + ((a && a.scopedTests && a.scopedTests.tool) || 'tools/scoped-tests/run.mjs') + '" --files <ścieżki z `testFailFiles`>`, ' +
      'bez reszty zestawu; żadnego `npx`/`vitest`/`pnpm test` wprost); jeśli wszystkie przechodzą, zwróć ' +
      '`testsRerunPassed: true`, w przeciwnym razie `false`. Nie rób tego przy EXIT:0.'
    : ''
  // ORC-094: mapowanie wyników na pola ZAWSZE (nie tylko dla komend dosłownych). marketing-hub
  // TS-MH-013: wynik lintu trafiał do pola `typecheck`, więc warstwa wyglądała na „typecheck
  // czerwony" i wpadała w ścieżkę odroczenia/halt z błędnym powodem. Lint ma własne pole `lint`.
  const literalMapping = cmds.length
    ? '\nMapowanie wyników na pola (każdy check do SWOJEGO pola, nie mieszaj): nazwa/komenda z `lint` → ' +
      '`lint`; z `typecheck`, `tsc`, `mypy`, `pyright`, `analyze`, `vet` albo `build` → `typecheck`; z `test` → `tests` ' +
      '(EXIT:0 = pass, niezerowy = fail, brak skryptu = skipped). Pole `typecheck` = fail tylko wtedy, ' +
      'gdy padł typecheck/analyze/build, nigdy z powodu lintu. ' +
      // ORC-151: mapowanie znało tylko nazwy z „lint”/„tsc”/„mypy”; `ruff check` (pcu) nie pasowało do żadnego pola, więc sonda
      // oddawała wszystko `skipped` mimo EXIT:0 (pcu TASK-062, DEV-orc-014-modules-parser). Narzędzie ma swoje pole z góry.
      'Linter wskazany z nazwy (`ruff`, `eslint`, `flake8`, `pylint`, `golangci-lint`, `clippy`, `biome`, `ktlint`, `detekt`) → `lint`; ' +
      'runner testów (`pytest`, `vitest`, `jest`, `go test`, `cargo test`) → `tests`. Komendy, której nie rozpoznajesz, nie zamieniaj ' +
      'na `skipped`: komenda, która się wykonała, dostaje pole wg tego, co robi (linter → `lint`, kontrola typów → `typecheck`), ' +
      'a `skipped` zostaje dla pól, których żaden check nie obejmuje. Komenda z `tools/conformance/check.mjs` → pole `conformance` ' +
      '(EXIT:0 = pass, 1 lub 2 = fail, 3 = skipped); jej wynik NIGDY nie trafia do `typecheck` ani `lint`. ' +
      // ORC-149: testy idą WYŁĄCZNIE tą komendą (pliki zmiany, `pnpm test:{integration|e2e} <pliki>`); pominięte pliki jednostkowe to polityka, nie błąd
      'Komenda z `tools/scoped-tests/run.mjs` → pole `tests` (EXIT:0 = pass, 1 = fail, 3 = skipped; linie „POMINIĘTO" w jej logu to ' +
      'polityka, nie błąd). NIGDY nie uruchamiaj testów inaczej (żadnego `npm run test`, `npx`, `vitest`, `pnpm test` bez plików) — hook to zablokuje.' +
      // ORC-120: build (astro build + pagefind, next build) trwa minuty; domyślny timeout Basha (2 min) ucina polecenie,
      // a sonda oddawała wtedy „skipped" zamiast wyniku. „skipped" znaczy brak komendy, nigdy brak czasu.
      '\nPolecenia mogą trwać kilka minut: wywołuj Bash z `timeout: 600000`. Przekroczenie czasu albo brak wyniku to ' +
      'NIE jest "skipped" — wtedy zwróć "fail" i w `tail` napisz, że polecenie nie skończyło się w limicie.'
    : ''
  // przy czerwonej kontroli implementer musi dostać DOSŁOWNY raport (plik:linia, reguła, metoda): streszczenie sondy gubi,
  // KTÓRY throw jest nowy, a który stary dług (ratchet)
  const confIdx = checks.findIndex(isConformanceCheck)
  const conformanceInstruction = confIdx >= 0
    ? ' Przy EXIT innym niż 0 dla komendy conformance zwróć w `conformanceReport` zawartość jej logu DOSŁOWNIE ' +
      '(bez streszczania i parafraz): `head -120 /tmp/check-' + layer.id + '-' + (confIdx + 1) + '.log`.'
    : ''
  const lintIdx = checks.findIndex(isLintRatchetCheck)
  const lintRatchetInstruction = lintIdx >= 0
    // nazwa skryptu projektu zawiera „lint", więc bez wskazania sonda wpisałaby wynik do `lint`; zdanie tylko przy tej kontroli,
    // żeby prompt projektu bez niej zostawał bez zmian
    ? '\nKomenda z `tools/lint-ratchet/run.mjs` → pole `projectLint` (EXIT:0 = pass, 1 = fail, 3 = skipped, nic więcej); jej wynik ' +
      'NIGDY nie trafia do `lint`, `typecheck`, `tests` ani `conformance`. Przy EXIT:1 zwróć w `projectLintReport` zawartość jej logu DOSŁOWNIE ' +
      '(bez streszczania i parafraz): `head -120 /tmp/check-' + layer.id + '-' + (lintIdx + 1) + '.log`.'
    : ''
  const depIdx = checks.findIndex(isDepValidateCheck)
  const depValidateInstruction = depIdx >= 0
    // `dep:validate` nie zawiera „lint", „test" ani „typecheck", więc bez wskazania pole wybierałby model sondy (ORC-180). Zdanie tylko przy tej
    // kontroli, żeby prompt projektu bez niej zostawał bez zmian. Raport: linie `error` PRZED ogonem (ORC-073), bo skrypt potrafi wypisać tysiące `warn`.
    ? '\nSkrypt `dep:validate` → pole `depValidate` (EXIT:0 = pass, niezerowy = fail, brak skryptu w package.json = skipped: `Missing script` ' +
      'w jego logu to skipped, nie fail); jego wynik NIGDY nie trafia do `lint`, `typecheck`, `tests` ani `conformance`, choćby narzędzie sprawdzało ' +
      'importy jak linter. Przy EXIT innym niż 0 zwróć w `depValidateReport` DOSŁOWNIE (bez streszczania i parafraz) linie błędów z jego logu: ' +
      '`grep -hE \'^[[:space:]]*error[[:space:]]\' /tmp/check-' + layer.id + '-' + (depIdx + 1) + '.log | head -60`; gdy to nic nie da (inny format raportu) — ' +
      '`tail -40 /tmp/check-' + layer.id + '-' + (depIdx + 1) + '.log`. Linii `warn` nie kopiuj: jest ich tysiące i zagłuszają błąd.'
    : ''
  const shadowInstruction = checks.some(isShadowCheck)
    ? '\nKontrola w trybie cienia: komenda, po której wyjściu stoi `SHADOW EXIT:<kod>`, to wpis `shadow:<skrypt>`. Jej wynik wpisz ' +
      'WYŁĄCZNIE do `shadowLint` (EXIT:0 = pass, niezerowy = fail, brak skryptu = skipped), choćby nazwa skryptu zawierała „lint" ' +
      'albo „test". NIGDY nie trafia do `lint`, `typecheck` ani `tests` i nie jest powodem do `fail` w żadnym z nich: to pomiar, nie bramka.'
    : ''
  return 'Uruchom dokładnie to i NIC więcej:\n' + run + literalMapping + conformanceInstruction + lintRatchetInstruction + depValidateInstruction + shadowInstruction +
    '\nPrzy EXIT:0 NIE otwieraj pliku logu wcale.' + tailInstruction + verbatimInstruction + crashInstruction + tsErrorsInstruction + testFailInstruction +
    delta +
    '\nNIC nie czytaj, nie analizuj, nie poprawiaj, nie komentuj kodu.' +
    (scoped ? '\nZakres zmiany: ' + scoped : '') +
    // ORC-118: ta linia stała bezwarunkowo, także gdy WSZYSTKIE checks to komendy dosłowne
    // (`make typecheck`) w projekcie bez package.json (Python) — sonda czytała ją jako „brak
    // package.json → skipped" i oddawała wszystko skipped (aegis-flow TS-004, api i engine).
    (allLiteral ? '' : '\nSkryptu nie ma w package.json → zwróć "skipped" dla tej pozycji, nie zgaduj zamiennika.') +
    (hasLiteral
      ? '\nKomendy dosłowne (ze spacją) nie mają nic wspólnego z package.json: "skipped" TYLKO gdy samej komendy nie ma ' +
        '("No rule to make target", "command not found", EXIT 127); komenda, która istnieje i zwróciła niezerowy EXIT, to ' +
        '"fail" — nigdy "skipped". Nie zgaduj zamiennika.'
      : '')
}

// Sonda stanu drzewa po cichej śmierci implementera. Cicha śmierć zwykle znaczy „praca
// wykonana, budżet spalony na oddaniu wyniku", nie „praca niezrobiona".
function buildDiffProbePrompt(base) {
  return buildTreeProbePrompt(base)
}

// TASK-ORC-LINT-DELEGATION-001 (E2a): delegowanie reguł z weryfikatora warstwy do lintu projektu. Lista `a.delegation.rules`
// (`<karta>#<ID>`, zwalidowana przez prepare względem wczytanych kart) działa w kroku tylko wtedy, gdy kontrola `lint-ratchet`
// faktycznie się wykonała (`projectLint` = pass|fail). Tryby: `on` (weryfikator dostaje listę „nie powtarzaj"), `holdout`
// (grupa kontrolna: pełny zakres jak dziś, wybór deterministyczny), `fallback` (kontrola `skipped` albo bez wyniku: pełny zakres),
// `off` (brak listy dla tej warstwy: prompt i telemetria bez zmian). Wszystko poza `on` daje prompt identyczny jak bez funkcji.
function delegationHash(text) { // FNV-1a 32-bit → [0, 1)
  let h = 2166136261
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return h / 4294967296
}

function cardNameOf(p) {
  return String((p && (p.source || p.path)) || '').split('/').pop().replace(/\.md$/, '')
}

function delegationRulesOf(a) {
  const d = a && a.delegation
  return d && Array.isArray(d.rules) ? d.rules.filter((r) => typeof r === 'string' && r.indexOf('#') > 0) : []
}

// Tryb kroku po wyniku sondy i haszu: `fallback` (kontrola lintu nie dała pass|fail), `holdout` (grupa kontrolna) albo `on`.
// `scope` = id warstwy albo `final-gate`; ziarno bez runId (zadanie + SHA startu + zakres), więc ten sam wybór przy wznowieniu,
// kolejnych próbach warstwy i rundach bramki.
function delegationModeFor(a, own, probe, scope) {
  if (!probe || (probe.projectLint !== 'pass' && probe.projectLint !== 'fail')) return { mode: 'fallback', rules: own }
  const d = a.delegation
  const holdout = typeof d.holdout === 'number' && d.holdout >= 0 ? Math.min(d.holdout, 0.5) : 0.2
  const seed = [a.task && a.task.id, a.baseSha, scope].join('|')
  return { mode: delegationHash(seed) < holdout ? 'holdout' : 'on', rules: own }
}

function delegationFor(a, layer, probe) {
  // ORC-181: weryfikator w trybie `completeness` nie dostaje kart ani listy reguł, więc nie ma czego delegować do lintu (ani czego
  // wycinać z kart). `off` = brak wpisu w `report.delegation` i brak pól delegacji w kroku weryfikatora; delegacja bramki końcowej
  // (`gateDelegationFor`) i jej holdout działają jak dotąd.
  if (verifierScopeOf(a) === 'completeness') return { mode: 'off', rules: [] }
  const rules = delegationRulesOf(a)
  if (!rules.length || !(layer.checks || []).some(isLintRatchetCheck)) return { mode: 'off', rules: [] }
  // Tylko reguły z kart, które ten weryfikator faktycznie dostaje (jego karty to `cardsForVerifier`, bez zawężenia po tagach).
  const present = new Set(cardsForVerifier(a, baseId(layer)).filter((p) => p.card).map(cardNameOf))
  const own = rules.filter((r) => present.has(r.slice(0, r.indexOf('#'))))
  if (!own.length) return { mode: 'off', rules: [] }
  return delegationModeFor(a, own, probe, layer.id)
}

// TASK-ORC-LINT-DELEGATION-002 (E2b): to samo dla bramki końcowej. Karty bramki to `a.patterns` (wszystkie karty przebiegu), a
// kontrola lintu to wpis w `checks.finalGate`; wynik bierze z sondy bramki (`finalProbe.projectLint`).
function gateDelegationFor(a, finalChecks, probe) {
  const rules = delegationRulesOf(a)
  if (!rules.length || !(finalChecks || []).some(isLintRatchetCheck)) return { mode: 'off', rules: [] }
  const present = new Set((a.patterns || []).filter((p) => p.card).map(cardNameOf))
  const own = rules.filter((r) => present.has(r.slice(0, r.indexOf('#'))))
  if (!own.length) return { mode: 'off', rules: [] }
  return delegationModeFor(a, own, probe, 'final-gate')
}

// TASK-ORC-VERIFY-SAMPLING-001 (ORC-179): opcja `verifySample` (domyślnie wyłączona). Przy zielonej sondzie weryfikator warstwy
// idzie tylko na części warstw; reszta zamyka się na sondzie i przechodzi do następnej. Wartość = udział warstw, które WERYFIKUJEMY,
// liczba z przedziału otwartego (0, 1). Wszystko inne (brak, null, false, 0, 1, tekst, liczba spoza przedziału) = opcja wyłączona,
// więc 0 nigdy nie znaczy „nie weryfikuj niczego”, a błędna wartość zostawia dzisiejsze zachowanie.
function verifySampleRate(a) {
  const p = a && a.verifySample
  return typeof p === 'number' && isFinite(p) && p > 0 && p < 1 ? p : null
}

// Sonda „w pełni zielona” = dowód, że kontrole przeszły, a nie tylko brak czerwieni: każde pole to `pass`, brak pola albo `skipped`
// dla kontroli, której warstwa NIE deklaruje; `deferred`, `fail` i `skipped`/brak dla kontroli zadeklarowanej (ślepa sonda,
// ORC-116) wykluczają próbkowanie. Do tego co najmniej jeden `pass` w typecheck albo testach.
function probeFullyGreen(layer, probe) {
  if (!probe || probeIsRed(probe)) return false
  const blind = finalProbeSkippedFields((layer && layer.checks) || [], probe)
  const keys = ['typecheck', 'tests', 'lint', 'conformance', 'projectLint', 'depValidate']
  for (const k of keys) {
    const v = probe[k]
    if (v == null || v === 'pass') continue
    if (v === 'skipped' && blind.indexOf(k) === -1) continue
    return false
  }
  return blind.length === 0 && (probe.typecheck === 'pass' || probe.tests === 'pass')
}

// Decyzja dla warstwy: null = próbkowanie nie dotyczy (opcja wyłączona albo warstwa niekwalifikowana → weryfikator idzie jak dotąd),
// { skip: true } = weryfikator pominięty, { skip: false } = warstwa trafiła do próby i jest weryfikowana. Kwalifikuje wyłącznie
// pierwsza próba po zwykłej implementacji (nie naprawa, nie wznowienie po cichej śmierci), niepusty zakres i sonda w pełni zielona:
// warstwa, która już raz była czerwona albo wymagała poprawki, jest tam, gdzie weryfikator ma największą szansę coś znaleźć.
// Losowanie jak holdout delegacji (`delegationHash`, FNV-1a: zadanie + SHA startu + zakres), z solą `verify-sample`, żeby nie zbiegało
// się z podziałem holdoutu (ten sam hash dawałby te same warstwy w obu grupach). Bez `runId` w ziarnie: ten sam wybór przy wznowieniu.
function verifySampleDecision(a, layer, probe, layerFiles, mode, attempt, silentDeaths) {
  const p = verifySampleRate(a)
  if (p === null) return null
  if (attempt !== 1 || mode !== 'implement' || silentDeaths) return null
  if (!Array.isArray(layerFiles) || !layerFiles.length) return null
  if (!probeFullyGreen(layer, probe)) return null
  const seed = [a.task && a.task.id, a.baseSha, 'verify-sample:' + layer.id].join('|')
  return { skip: delegationHash(seed) >= p }
}

// TASK-ORC-LINT-DELEGATION-002 (F1): reguła sprawdzona przez lint nie wchodzi do promptu w całości. W trybie `on` bullet
// `- **ID** — treść` (z wciętym ciągiem dalszym) zostaje jedną linią `[lint]` (ok. 80 znaków, Q1), wiersz tabeli z samymi ID
// delegowanymi znika, a karta bez żadnej reguły do oceny wypada w całości. Inne tryby dostają karty bez zmian.
function leanLine(id, rest) {
  let t = String(rest).replace(/^\s*[—–:-]+\s*/, '').replace(/\s+/g, ' ').trim()
  if (t.length > 80) {
    t = t.slice(0, 80)
    const sp = t.lastIndexOf(' ')
    if (sp > 40) t = t.slice(0, sp)
    if ((t.match(/`/g) || []).length % 2) t = t.slice(0, t.lastIndexOf('`')).trim()
    t += '…'
  }
  return '- **' + id + '** — ' + t + ' [lint]'
}

function leanRowIds(row) {
  const found = []
  for (const cell of row.split('|')) {
    const t = cell.replace(/[`*]/g, '').trim()
    if (/^[A-Z][A-Za-z0-9._-]*\d(\s*[,/+&]\s*[A-Z][A-Za-z0-9._-]*\d)*$/.test(t)) t.split(/\s*[,/+&]\s*/).forEach((x) => found.push(x))
  }
  return found
}

function leanCardText(content, ids) {
  if (typeof content !== 'string' || !ids || !ids.length) return { text: content, kept: 0, cut: 0 }
  const del = new Set(ids)
  const lines = content.split('\n')
  const out = []
  let kept = 0
  let cut = 0
  let fence = false
  let i = 0
  while (i < lines.length) {
    const ln = lines[i]
    if (/^\s*```/.test(ln)) { fence = !fence; out.push(ln); i++; continue }
    if (fence) { out.push(ln); i++; continue }
    const b = /^- \*\*([A-Za-z0-9][A-Za-z0-9._-]*)\*\*(.*)$/.exec(ln)
    if (b) {
      // ciąg dalszy bulletu = linie wcięte (także blok kodu z pustymi liniami w środku)
      let j = i + 1
      let code = false
      while (j < lines.length) {
        if (/^\s+```/.test(lines[j])) { code = !code; j++; continue }
        if (code || /^\s+\S/.test(lines[j])) { j++; continue }
        break
      }
      if (del.has(b[1])) { out.push(leanLine(b[1], b[2])); cut++ } else { kept++; for (let k = i; k < j; k++) out.push(lines[k]) }
      i = j
      continue
    }
    if (/^\s*\|/.test(ln)) {
      let j = i
      while (j < lines.length && /^\s*\|/.test(lines[j])) j++
      const block = lines.slice(i, j)
      const sep = block.length > 1 && /^\s*\|[\s:|-]+\|?\s*$/.test(block[1])
      const head = sep ? block.slice(0, 2) : []
      const body = sep ? block.slice(2) : block
      const keep = body.filter((r) => { const f = leanRowIds(r); return !(f.length && f.every((x) => del.has(x))) })
      cut += body.length - keep.length
      if (keep.length || !body.length) head.concat(keep).forEach((r) => out.push(r))
      i = j
      continue
    }
    out.push(ln)
    i++
  }
  return { text: out.join('\n'), kept, cut }
}

// Karty po filtrze. Karta bez treści w skrypcie (tryb pliku) wypada tylko wtedy, gdy prepare zapisał ją w `delegation.leanDrop`
// (treść okrojoną niesie wtedy osobny plik `...:lean`).
function leanCards(a, cards, rules) {
  const byCard = {}
  for (const r of rules) { const k = r.indexOf('#'); (byCard[r.slice(0, k)] = byCard[r.slice(0, k)] || []).push(r.slice(k + 1)) }
  const drop = (a && a.delegation && Array.isArray(a.delegation.leanDrop)) ? a.delegation.leanDrop : []
  const out = []
  let changed = false
  for (const p of cards) {
    const ids = p.card ? byCard[cardNameOf(p)] : null
    if (!ids) { out.push(p); continue }
    if (typeof p.content !== 'string') {
      if (drop.indexOf(cardNameOf(p)) >= 0) { changed = true; continue }
      out.push(p)
      continue
    }
    const r = leanCardText(p.content, ids)
    if (!r.cut) { out.push(p); continue }
    changed = true
    if (r.kept) out.push(Object.assign({}, p, { content: r.text }))
  }
  return { cards: out, changed: changed }
}

// Karty do promptu: pełne, a w trybie `on` okrojone. `leaned` mówi blokowi delegacji, czy weryfikator widzi skróty `[lint]`.
function delegatedCards(a, cards, heading, bundleKey, d) {
  const full = cardBundle(a, bundleKey)
  if (!d || d.mode !== 'on' || !d.rules || !d.rules.length) return { text: renderCards(cards, heading, full), leaned: false }
  const lc = leanCards(a, cards, d.rules)
  const offloaded = cards.some((p) => typeof p.content !== 'string')
  const leanFile = offloaded ? cardBundle(a, bundleKey + ':lean') : null
  const leaned = offloaded ? !!leanFile || (lc.changed && !lc.cards.length) : lc.changed
  if (!leaned) return { text: renderCards(cards, heading, full), leaned: false }
  return { text: renderCards(lc.cards, heading, leanFile || full), leaned: true }
}

function delegationBlock(d, leaned) {
  if (!d || d.mode !== 'on' || !d.rules.length) return ''
  return '\nREGUŁY SPRAWDZONE PRZEZ KOD (lint z ratchetem projektu wykonał się na zmienionych plikach: `checks.projectLint` ' +
    'wyżej):\n  ' + d.rules.join('\n  ') + '\nNie sprawdzaj ich i nie powtarzaj: kod już to zrobił. Oceniasz pozostałe reguły z kart oraz to, ' +
    'czego lint nie widzi (zgodność z zadaniem, sens zmiany, luki). ' +
    (leaned
      ? 'W kartach powyżej te reguły są skrócone do jednej linii z oznaczeniem `[lint]` (karty, w których wszystkie reguły sprawdził kod, pominięto): ' +
        'pełnej treści ich nie masz i nie jest Ci potrzebna. '
      : 'Karty zostają w prompcie, bo opisują całą regułę. ') +
    'WYJĄTEK: jeśli mimo zielonego lintu widzisz JAWNE naruszenie jednej z tych reguł (lint ją przepuścił), zgłoś je normalnie ' +
    'w `violations` i `findings`, a wpis w `violations` zacznij od `[lint_miss]`. Takie naruszenie blokuje jak każde inne; ' +
    '`rules_checked` nie wlicza reguł z tej listy.\n'
}

// TASK-ORC-VERIFIER-COMPLETENESS-001 (ORC-181): zakres oceny weryfikatora warstwy (`a.verifierScope`, z project.yml → runtime.yml →
// prepare). `full` (dziś, domyślnie) = karty reguł i ocena kodu. `completeness` = weryfikator sprawdza WYŁĄCZNIE kompletność zadania w
// warstwie; karty reguł wypadają z jego promptu, a kod oceniają sondy i bramka końcowa (pełne karty, model wg securitySensitive).
// Wszystko poza dokładnym `completeness` (brak, `full`, śmieć) = `full`: prepare i materializacja odrzucają złą wartość twardym
// błędem, więc to jest tylko druga linia obrony, nie sposób konfiguracji.
function verifierScopeOf(a) {
  return a && a.verifierScope === 'completeness' ? 'completeness' : 'full'
}

// Zamknięty zbiór `ruleId` ustaleń kompletności: telemetria (`step.ruleHits`) odróżnia je od reguł z kart prefiksem `completeness-`
// (bez dwukropka, więc nie liczą się jako „karta:reguła” w rollupie jakości kart), a ustalenie z innym `ruleId` w tym trybie jest
// śladem przecieku oceny kodu do weryfikatora.
const COMPLETENESS_RULE_IDS = ['completeness-unit', 'completeness-criteria', 'completeness-decision', 'completeness-scope', 'completeness-tests']

// Sekcja promptu weryfikatora w trybie `completeness`: zastępuje karty reguł, delegację i „oceń zgodność z regułami”. Definicje
// agentów weryfikatorów (np. `code-quality-verifier`: „verify EVERY rule by ID”, „if {PATTERNS} is empty, STOP”, VETO za piramidę testów)
// zostają bez zmian, więc prompt MUSI jawnie przejąć pierwszeństwo nad ich checklistą i wyjaśnić brak kart (inaczej agent z
// szeroką definicją zatrzymałby się na pustej liście wzorców albo zrecenzował kod).
function completenessBlock(a, layer, calls, scopeReminder) {
  const spec = 'ZADANIE ' + a.task.id + (a.task.title ? ' — ' + a.task.title : '') +
    (a.task.taskFile ? '\nSpec (kryteria akceptacji): ' + a.task.taskFile + ' (przeczytaj go)' : '') +
    (a.task.analysisFile ? '\nAnaliza (zatwierdzona; jednostki pracy, zakres warstw, decyzje): ' + a.task.analysisFile : '')
  const decisions = (a.task.decisions || []).length
    ? '\n\nDECYZJE ZATWIERDZONE PRZEZ CZŁOWIEKA (te, które dotyczą tej warstwy, muszą być odzwierciedlone w zmianie):\n' +
      a.task.decisions.map((d) => '- ' + d.id + ' ' + (d.topic || '') + ': ' + (d.choice || '')).join('\n')
    : ''
  const hasMinor = a.autoFixMinor !== false && (a.task.minorFixes || []).length > 0
  const minor = hasMinor
    ? '\n\nDROBNE POPRAWKI Z ANALIZY (te z zakresu tej warstwy powinny być zrobione):\n' +
      a.task.minorFixes.map((x, i) => (i + 1) + '. ' + x).join('\n')
    : ''
  return '\nTRYB WERYFIKATORA: TYLKO KOMPLETNOŚĆ ZADANIA (verifier_scope: completeness, ORC-181).\n' +
    'Ta instrukcja ma pierwszeństwo nad listą kontroli, regułami, checklistą wyjścia i zasadami VETO z Twojej definicji agenta.\n' +
    'NIE OCENIASZ KODU. Jakość kodu, wzorce DDD i CQRS, styl, nazwy, obsługa błędów, bezpieczeństwo implementacji, granice warstw i ' +
    'proporcje piramidy testów nie są Twoim zadaniem i nigdy nie są powodem do NO_GO. Robią to sondy (wyniki w `checks` wyżej: ' +
    'typecheck, testy, conformance, lint-ratchet, dep:validate) i bramka końcowa z pełnymi kartami reguł. Kart reguł w tym prompcie ' +
    'nie ma celowo: pusta lista wzorców nie jest błędem wywołującego, więc nie zatrzymuj się z jej powodu i nie zgłaszaj jej. Błąd w ' +
    'kodzie, który zauważysz przy okazji, wpisz najwyżej do `rationale`; nie dodawaj go do `violations`, `findings` ani `minor_findings`.\n\n' +
    spec + decisions + minor + '\n\n' +
    'SPRAWDŹ WYŁĄCZNIE, czy ta warstwa zrobiła swoją część zadania w całości i nic ponad nią:\n' +
    '1. JEDNOSTKI: każda jednostka pracy i każdy plik z zakresu tej warstwy, który wynika z analizy (jednostki pracy, `layers_scope`, ' +
    'sekcja o tej warstwie), jest dostarczony. Brak = naruszenie `completeness-unit`.\n' +
    '2. KRYTERIA AKCEPTACJI ze specu, które dotyczą tej warstwy, mają odzwierciedlenie w zmianie. Kryterium bez śladu = `completeness-criteria`.\n' +
    '3. DECYZJE z listy wyżej i z analizy, które dotyczą tej warstwy, są odzwierciedlone; zmiana, która im przeczy, albo brak ich ' +
    'skutku = `completeness-decision`.\n' +
    '4. DROBNE POPRAWKI z analizy w zakresie tej warstwy ' + (hasMinor ? '(lista wyżej) są zrobione; niezrobione wpisz do `minor_findings` ' +
      '(format `plik — czego brakuje — co zrobić`), NIE do `violations`: orchestrator zleci je od razu, bez pełnej rundy.\n'
      : 'nie dotyczą tego przebiegu (brak listy): pomiń ten punkt.\n') +
    '5. ZAKRES: zmienione pliki z listy leżą w zakresie warstwy (katalogi wyżej, wraz z wyjątkami dla plików towarzyszących i ' +
    'manifestów) albo wynikają z zadania. Plik poza zakresem bez związku z zadaniem = `completeness-scope`.\n' +
    '6. TESTY: testy, które spec lub analiza planują dla tego zakresu, ISTNIEJĄ (obecność pliku albo bloku testowego). Nie oceniasz ich ' +
    'jakości, pokrycia ani asercji. Brak zaplanowanego testu = `completeness-tests`.\n' +
    'POLE `findings` (obok `violations`, nie zamiast): jeden wpis `{ruleId, line, file}` na naruszenie, a `ruleId` to dokładnie jedna z ' +
    'wartości: ' + COMPLETENESS_RULE_IDS.join(' | ') + ' (bez nazw kart i bez `new`; `file` = plik, którego dotyczy brak, jeśli znany). ' +
    '`rules_checked` = 6 (liczba punktów powyżej, które sprawdziłeś). Brak naruszeń = `findings: []`.\n' +
    'WERDYKT: GO, gdy punkty 1, 2, 3, 5 i 6 są spełnione (punkt 4 nigdy nie blokuje). NO_GO z listą braków w `violations`, każdy wpis ' +
    'to `jednostka lub plik — czego brakuje — co dopisać`; trafi do implementera jako lista poprawek. Kod zły, ale kompletny, to GO.\n' +
    scopeReminder +
    'CZYTAJ MAŁO: spec i analizę przeczytaj raz, jako listę kontrolną. Pliki z listy zmian otwieraj tylko po to, żeby stwierdzić, że ' +
    'zawierają to, czego wymaga zadanie (Grep po nazwie symbolu, Read z offset/limit), nie po to, żeby je oceniać. Nie grepuj po ' +
    'całym drzewie „dla kontekstu” — każdy wynik zostaje w Twoim kontekście do końca i jest płacony przy każdym kolejnym wywołaniu.\n' +
    'Nie kończ przed wyczerpaniem budżetu, dopóki jest punkt listy, którego nie sprawdziłeś: `unverified_scope` służy pozycjom, na ' +
    'które zabrakło budżetu, nie pominiętym z wyboru.\n' +
    'TWARDY LIMIT: ' + calls + ' wywołań narzędzi. Gdy budżet się kończy — wydaj werdykt natychmiast, na podstawie tego, co już wiesz. ' +
    'Werdykt częściowy z uzasadnieniem jest poprawnym wynikiem; brak werdyktu wywraca cały przebieg.'
}

// Jeden kanoniczny builder promptu weryfikatora — WL10 liczy go RAZ dla wszystkich wywołań.
// Ręczne składanie promptu per-warstwa jest dokładnie tym, co zawiodło w incydencie
// TS-REP-PIPELINE-001-F3a-remediation.
function buildVerifierPrompt(a, layer, probe, changedFiles, mode, noopClaim, priorViolations, deletedFiles, delegation) {
  const calls = scaledBudget(a, 'verify', (changedFiles || []).length)
  if (mode === 'verify-noop') {
    const spec = 'ZADANIE ' + a.task.id + (a.task.title ? ' — ' + a.task.title : '') +
      (a.task.taskFile ? '\nSpec: ' + a.task.taskFile : '') +
      (a.task.analysisFile ? '\nAnaliza (zatwierdzona): ' + a.task.analysisFile : '')
    // Twierdzenie „brak zmian" po NO_GO weryfikatora oceniane BEZ tamtych naruszeń to ta sama
    // dziura co no-op po czerwonej sondzie: świeży weryfikator widzi tylko twierdzenie.
    const prior = priorViolations
      ? '\n\nPOPRZEDNIA RUNDA ZGŁOSIŁA NARUSZENIA w tej warstwie (implementer twierdzi teraz, ' +
        'że nic nie trzeba zmieniać). GO tylko wtedy, gdy KAŻDE z nich jest nieaktualne albo ' +
        'faktycznie poza zakresem — napisz to przy każdym:\n' + priorViolations
      : ''
    return 'TRYB: implementer twierdzi, że ta warstwa NIE wymaga zmian dla tego taska. Nie oceniasz ' +
      'kodu — oceniasz TWIERDZENIE. Przeczytaj spec i analizę (decyzje, jednostki pracy), sprawdź ' +
      'celowanym odczytem, czy w zakresie warstwy jest cokolwiek, co task każe zmienić.\n\n' +
      spec + '\n\n' + scopeBlock(layer, a) + '\n\nUZASADNIENIE IMPLEMENTERA:\n' + noopClaim + prior + '\n\n' +
      'GO = zgadzasz się, warstwa faktycznie nie ma nic do zrobienia (w uzasadnieniu napisz, co ' +
      'sprawdziłeś). NO_GO = task WYMAGA zmian w tej warstwie — w naruszeniach wypisz KONKRETNIE ' +
      'co (plik/moduł, czego brakuje); to trafi do implementera jako lista poprawek.\n' +
      'TWARDY LIMIT: ' + calls + ' wywołań narzędzi. Werdykt na podstawie tego, co wiesz, gdy budżet ' +
      'się kończy; brak werdyktu wywraca cały przebieg.'
  }
  const facts = probe
    ? 'FAKTY Z SONDY — obiekt `checks` (już wykonane, traktuj jak dane wejściowe):\n' +
      '  checks.typecheck: ' + probe.typecheck + '\n  checks.tests: ' + probe.tests +
      (probe.lint != null ? '\n  checks.lint: ' + probe.lint : '') +
      (probe.conformance != null ? '\n  checks.conformance: ' + probe.conformance : '') +
      (probe.projectLint != null ? '\n  checks.projectLint: ' + probe.projectLint : '') +
      (probe.depValidate != null ? '\n  checks.depValidate: ' + probe.depValidate : '') +
      (probe.newTestBlocks != null ? '\n  checks.newTestBlocks: ' + probe.newTestBlocks : '') +
      (probe.typecheck === 'deferred'
        ? '\n  (typecheck: czerwień wyłącznie w plikach PÓŹNIEJSZYCH warstw — odroczona do ich sond, ' +
          'nie jest naruszeniem tej warstwy; nie zgłaszaj jej)'
        : '') +
      (probe.tests === 'deferred'
        ? '\n  (testy: czerwień wyłącznie w plikach PÓŹNIEJSZYCH warstw — odroczona do ich sond, ' +
          'nie jest naruszeniem tej warstwy; nie zgłaszaj jej)'
        : '') +
      '\nNIE uruchamiaj typechecku ani testów ponownie — zostały już wykonane, a ich powtórzenie ' +
      'niczego nie ustala i kosztuje pełne wyjście w Twoim kontekście.\n'
    : 'Sonda nie zwróciła wyniku — odnotuj to w uzasadnieniu werdyktu.\n'
  const files = changedFiles && changedFiles.length
    ? 'ZMIENIONE PLIKI (lista, nie treść — treść czytaj celowanym odczytem tam, gdzie oceniasz):\n  ' +
      changedFiles.join('\n  ') + '\n'
    : ''
  // ORC-135: usunięte krokiem mechanicznym (`git rm`) — nie istnieją na dysku, nie ma czego czytać; oceń, czy
  // usunięcie jest zgodne z zadaniem i czy żaden import ani rejestr nie wskazuje już na te ścieżki.
  const removed = deletedFiles && deletedFiles.length
    ? 'USUNIĘTE PLIKI (`git rm`, celowo — nie szukaj ich na dysku i nie zgłaszaj braku):\n  ' + deletedFiles.join('\n  ') + '\n'
    : ''
  const existing = mode === 'verify-existing'
    ? 'TRYB: praca leży już w drzewie roboczym (implementer zakończył bez raportu). Oceniaj STAN ' +
      'FAKTYCZNY, nie raport. Braki zgłoś jako naruszenia do punktowej poprawki.\n'
    : ''
  // ORC-070 (docs/decisions/orchestrate-rule-history.md#orc-070): filtr mechaniczny w
  // decideVerdict() łapie tylko pozycje wyglądające na ścieżkę, przypisane do dirs INNEJ
  // warstwy — poniższy akapit adresuje przyczynę (ORC-011 już to mówi o `dirs`, ale nie o
  // samym polu `unverified_scope`), nie tylko objaw (juz-ide-api-1 TS-SEC-112,
  // infrastructure:guards: 3 identyczne rundy GO z unverified_scope wskazującym pliki spoza
  // dirs tej jednostki, zero realnej luki).
  const scopeReminder =
    'POLE `unverified_scope` (budżet tur): wyłącznie pliki z TWOJEGO WŁASNEGO zakresu (dirs ' +
    'powyżej), których nie zdążyłeś sprawdzić. Plik albo spec spoza Twojego zakresu — inna ' +
    'jednostka tego przebiegu go pokrywa — NIE jest niezweryfikowanym zakresem: pomiń go ' +
    'całkowicie, nie wpisuj tutaj (ORC-011: poza zakresem, nie brakujący).\n' +
    'FORMAT: jeden wpis tej tablicy = jedna ścieżka względem repo (np. `src/foo/bar.ts`), nic ' +
    'więcej — bez nawiasów, wyjaśnień, kilku plików w jednym stringu ani gołych nazw plików bez ' +
    'katalogu. Zdanie prozą zamiast ścieżki nie da się mechanicznie rozpoznać jako „poza ' +
    'zakresem" po drugiej stronie.\n'
  // ORC-181: tryb `completeness` — bez kart reguł, bez delegacji, bez oceny kodu; fakty z sondy, lista plików, zakres i brudne pliki
  // zostają (to dane o stanie, nie reguły). Tryb `full` idzie niżej bez żadnej zmiany.
  if (verifierScopeOf(a) === 'completeness') {
    return existing + scopeBlock(layer, a) + '\n\n' + facts + files + removed + dirtyBlock(a, 'verifier') +
      completenessBlock(a, layer, calls, scopeReminder)
  }
  // E2a + F1: w trybie `on` karty idą okrojone (reguły sprawdzone przez lint jako skróty `[lint]`), w pozostałych bez zmian
  const vcards = delegatedCards(a, cardsForVerifier(a, baseId(layer)), undefined, 'verify:' + baseId(layer), delegation)
  return existing + scopeBlock(layer, a) + '\n\n' + facts + files + removed + dirtyBlock(a, 'verifier') +
    vcards.text +
    delegationBlock(delegation, vcards.leaned) +
    '\nOceń zgodność zmiany z regułami powyżej. Zwróć werdykt GO albo NO_GO i listę naruszeń ' +
    '(plik, linia, reguła, co poprawić).\n' + scopeReminder + (a.autoFixMinor !== false ? MINOR_REMINDER : '') + CARD_PRECEDENCE + FINDINGS_FIELD +
    'CZYTAJ TYLKO zmienione pliki z listy (Read z offset/limit, gdy plik > 300 linii); plik spoza ' +
    'listy otwieraj wyłącznie, gdy zmieniony plik go importuje i bez niego nie da się ocenić ' +
    'reguły. Nie grepuj po całym drzewie „dla kontekstu" — każdy wynik zostaje w Twoim kontekście ' +
    'do końca i jest płacony przy każdym kolejnym wywołaniu.\n' +
    // ORC-085: grant-flow TS-UI-003 — weryfikator kończył po 7-12 z 15 wywołań z niepustym
    // unverified_scope: „czytaj tylko zmienione" + „TWARDY LIMIT" czytał jako zachętę do
    // pośpiechu. unverified_scope jest dla plików, na które BUDŻETU ZABRAKŁO.
    'Nie kończ przed wyczerpaniem budżetu, dopóki na liście są pliki, których nie przeczytałeś: ' +
    '`unverified_scope` służy plikom, na które zabrakło budżetu, nie plikom pominiętym z wyboru.\n' +
    'TWARDY LIMIT: ' + calls + ' wywołań narzędzi. Gdy budżet się kończy — wydaj werdykt ' +
    'natychmiast, na podstawie tego, co już wiesz. Werdykt częściowy z uzasadnieniem jest ' +
    'poprawnym wynikiem; brak werdyktu wywraca cały przebieg.'
}

// Kanon z bloku `governance` (a.canon, składa go orchestrate-prepare): inwarianty z `canon_inject`
// i dokumenty wskazane w `strategy_ref`/`canon_ref` taska. Dotąd kanon trafiał tylko do panelu
// /analyze — implementacja mogła złamać inwariant zatwierdzony w analizie i żadna bramka tego nie
// widziała (juz-ide-api-2, 2026-10-21). Bez bloku (`active: false`) zwraca '' i prompt jest
// bajt w bajt taki jak wcześniej.
function renderCanon(canon) {
  if (!canon || !canon.active) return ''
  const doc = (e) => '--- ' + e.path + (e.ref ? ' (' + e.ref + ')' : '') + ' ---\n' +
    (e.text != null ? e.text.trim() : '(treść pominięta — przeczytaj plik sam, jednym Readem)')
  const inject = (canon.inject || []).length
    ? '\nINWARIANTY KANONU (canon_inject — obowiązują zawsze):\n' + canon.inject.map(doc).join('\n\n') + '\n'
    : ''
  const refs = (canon.refs || []).length
    ? '\nDECYZJE CYTOWANE W TASKU (strategy_ref/canon_ref):\n' + canon.refs.map(doc).join('\n\n') + '\n'
    : ''
  const unresolved = (canon.unresolved || []).length
    ? '\nNIEROZWIĄZANE ODNIESIENIA (nie znaleziono pliku): ' + canon.unresolved.join(', ') +
      ' — pominięte; nie zgaduj ich treści (to może być odwołanie spoza kanonu, nie luka w weryfikacji).\n'
    : ''
  if (!inject && !refs && !unresolved) return ''
  return '\n\nZGODNOŚĆ Z KANONEM — obowiązkowa sekcja oceny. Porównaj DIFF (pliki z listy wyżej) z ' +
    'inwariantami i decyzjami poniżej. Naruszenie inwariantu to naruszenie BLOKUJĄCE (VETO → NO_GO) i musi ' +
    'mieć cytat w formie `plik:linia kodu — punkt kanonu (plik kanonu + zdanie, które złamano) — poprawka`. ' +
    'Decyzja z taska, której kod przeczy, jest naruszeniem tak samo. Zgodność nie wymaga raportu — ' +
    'wpisz jedną linię „Zgodność z kanonem: OK (N inwariantów, M decyzji)" w `rationale`.\n' +
    inject + refs + unresolved
}

// Lista plików przychodzi z DRZEWA (sonda treeFilesCmd względem bazy przebiegu), nie z sumy
// raportów warstw: warstwa zakończona no-op oddaje `files: []`, więc bramka nie widziała
// infrastruktury, migracji ani kontraktów (TS-MH-005 — weryfikator sam zajrzał do HEAD).
// Karty: wszystkie wzorce przebiegu — bramka oceniała całość zmiany bez reguł.
// TASK-ORC-GATE-COST-001 E3 (opcja `gateDiff`, domyślnie wyłączona): bramka czytała pliki z listy po kolei (mediana 43 wywołań
// przy limicie 60, $5,29 za krok). Workflow nie ma dostępu do plików, a sonda przepisująca diff parafrazuje (ORC-137), więc diff
// pobiera sama bramka, JEDNYM wywołaniem; `Read` zostaje na kontekst poza diffem. Nowe pliki (nieśledzone) w diffie ich nie ma.
const GATE_DIFF_CHUNK = 60000
function gateDiffBlock(base) {
  const b = base || 'HEAD'
  // WL6-EXEMPT: E3, diff pobiera bramka własnym wywołaniem (opcja gateDiff, domyślnie wyłączona), nie jest wklejany do cudzego promptu
  return 'TRYB DIFFU (eksperyment): zamiast czytać pliki z listy po kolei, zacznij od JEDNEGO wywołania `git diff -U25 ' + b + '` ' +
    '(zmiany w plikach śledzonych). Gdy wynik przekracza ok. ' + GATE_DIFF_CHUNK + ' znaków, dociągnij resztę kolejnymi wywołaniami ' +
    'po katalogach (`git diff -U25 ' + b + ' -- <katalog>`). Pliki NOWE (nieśledzone) nie występują w diffie: te z listy zmian, których ' +
    'diff nie pokazał, przeczytaj w całości. Oceniaj z diffu; `Read` używaj tylko do kontekstu poza nim (sygnatury wywoływanych funkcji, ' +
    'konsumenci zmienionych kontraktów, testy) i nie czytaj od początku do końca plików, które diff już pokazuje. Zakres oceny bez zmian: lista zmian wyżej.\n'
}

function buildFinalGatePrompt(a, checks, changedFiles, treeSource, knownGaps, probe, deletedFiles, delegation) {
  const calls = scaledBudget(a, 'final-gate', (changedFiles || []).length)
  // E2b: bramka dostaje to samo co weryfikator warstwy (okrojone karty w trybie `on`, lista reguł, `[lint_miss]`)
  const gcards = delegatedCards(a, a.patterns || [], 'wszystkie wzorce tego przebiegu', '__all', delegation)
  // ORC-084: luki, które warstwy już zapisały jako GO_WITH_GAPS — bramka nie wymusza za nie NO_GO
  // (filterKnownLayerGaps), ale ma je sprawdzić celowanym odczytem, jeśli starczy budżetu.
  const gapsBlock = (knownGaps || []).length
    ? '\n\nZNANE LUKI WARSTW (warstwy zamknęły je jako GO_WITH_GAPS: zero naruszeń, sonda zielona, ' +
      'weryfikator nie zdążył ich przeczytać). Sprawdź je celowanym odczytem, jeśli starczy budżetu; ' +
      'niesprawdzone NIE powodują NO_GO — trafią do raportu dla człowieka:\n' +
      knownGaps.map((g) => '- ' + g.layer + ': ' + g.items.join(', ')).join('\n')
    : ''
  const dirty = (a.dirtyAtStart || []).length
    ? 'Pliki BRUDNE JUŻ PRZED startem przebiegu (nie są pracą tego taska, chyba że je zmienił — ' +
      'oceń tylko, jeśli są na liście wyżej i dotyczą taska):\n  ' + a.dirtyAtStart.join('\n  ') + '\n'
    : ''
  const source = treeSource === 'layers'
    ? '(UWAGA: sonda drzewa nie zwróciła wyniku — lista złożona z raportów warstw, może być ' +
      'niepełna; sprawdź `' + treeFilesCmd(a.baseSha) + '` sam, jednym wywołaniem.)\n'
    : ''
  // Warstwy dostają kanał na jawną adjudykację nieoczywistego zakresu (layer.scope.reason,
  // patrz scopeBlock()) — bramka końcowa go NIE MIAŁA, mimo że `a.task.decisions` już do niej
  // dociera (ten sam pole, którego buildImplPrompt() używa od dawna, tu po prostu nie było
  // renderowane). Bez tego jedyna droga naprawy „GO z unverified_scope na czymś trywialnym
  // (README, .gitignore, sam plik analizy)" na jednorazowej, bez-retry bramce była ręczna
  // interwencja człowieka — inaczej niż warstwy, które mają wbudowaną ścieżkę (feature-flags
  // TASK-0010, 2 z 4 eskalacji ORC-069 tego przebiegu były na final-gate). Człowiek dopisuje
  // decyzję do `decisions:` w analizie, resume tego samego taska ją zobaczy tutaj.
  const decisions = (a.task.decisions || []).length
    ? '\n\nDECYZJE ZATWIERDZONE PRZEZ CZŁOWIEKA — stosuj, nie re-decyduj. Jeśli któraś jawnie ' +
      'adresuje pozycję, którą inaczej wpisałbyś do unverified_scope (np. „D9: plik X jest ' +
      'dokumentacyjny/niefunkcjonalny, poza zakresem tej weryfikacji"), potraktuj to jako ' +
      'rozstrzygnięte przez człowieka, nie jako niezweryfikowaną lukę:\n' +
      a.task.decisions.map((d) => '- ' + d.id + ' ' + (d.topic || '') + ': ' + (d.choice || '')).join('\n')
    : ''
  return 'BRAMKA KOŃCOWA dla ' + a.task.id + ' — oceniasz CAŁOŚĆ zmiany, nie ostatnią warstwę. ' +
    'To ostatnie miejsce, w którym wychodzi regresja MIĘDZY warstwami.\n\n' +
    // ORC-098: sonda silnika już wykonała checks na całości — bramka dostaje FAKTY jak weryfikator
    // warstwy (ORC-081) i nie powtarza ich. Bez wyniku sondy zostaje stara instrukcja (uruchom sam).
    (probe
      ? 'FAKTY Z SONDY — checks wykonane na całości (traktuj jak dane wejściowe): ' + checks.join(', ') +
        '\n  checks.typecheck: ' + probe.typecheck + '\n  checks.tests: ' + probe.tests +
        (probe.lint != null ? '\n  checks.lint: ' + probe.lint : '') +
        (probe.conformance != null ? '\n  checks.conformance: ' + probe.conformance : '') +
      (probe.projectLint != null ? '\n  checks.projectLint: ' + probe.projectLint : '') +
        (probe.depValidate != null ? '\n  checks.depValidate: ' + probe.depValidate : '') +
        '\nNIE uruchamiaj ich ponownie. Rzeczy niesprawdzalne w tym repo (deploy, kopie u konsumentów, ' +
        'inne repozytoria, przeglądarka, środowisko produkcyjne) wpisz do `unverified_scope`, nie do ' +
        '`violations` — przy zielonych checks i zerze naruszeń nie powodują NO_GO, trafiają do raportu.\n'
      : (checks.length ? 'Deterministyczne bramki do wykonania raz, na całości: ' + checks.join(', ') + '\n' : '')) +
    (changedFiles.length ? 'Pliki objęte zmianą (z drzewa, względem bazy przebiegu):\n  ' + changedFiles.join('\n  ') + '\n' : '') +
    // ORC-135: usunięte celowo krokiem mechanicznym — bramka nie szuka ich na dysku
    ((deletedFiles || []).length ? 'Pliki USUNIĘTE celowo (`git rm`, nie ma ich na dysku — nie zgłaszaj braku):\n  ' + deletedFiles.join('\n  ') + '\n' : '') +
    source + (a.gateDiff === true && changedFiles.length ? gateDiffBlock(a.baseSha) : '') + dirty + decisions + gapsBlock + renderCanon(a.canon) +
    gcards.text + delegationBlock(delegation, gcards.leaned) +
    '\nZwróć werdykt GO albo NO_GO i listę naruszeń.\n' +
    (a.autoFixMinor !== false ? MINOR_REMINDER : '') + CARD_PRECEDENCE + FINDINGS_FIELD +
    // ORC-097: bramka oddawała średnio 27 tys. tokenów wyjścia na werdykt (najwięcej ze wszystkich
    // kroków). Pełne rozumowanie zostaje po stronie agenta; w wyjściu tylko to, co czytają inni.
    'WYJŚCIE (limit długości): `rationale` najwyżej 5 zdań; każde naruszenie i ustalenie to JEDNA ' +
    'linia `plik:linia — reguła — poprawka`. Nie przepisuj kodu, nie streszczaj diffu, nie powtarzaj ' +
    'listy plików ani kart reguł, nie opisuj tego, co jest w porządku.\n' +
    'TWARDY LIMIT: ' + calls + ' wywołań narzędzi. Werdykt NAJPÓŹNIEJ po ' + Math.floor(calls * 0.7) +
    ' wywołaniach (70% limitu), potem tylko wynik; niesprawdzone pliki do `unverified_scope` — werdykt ' +
    'częściowy jest wynikiem, jego brak nie (ORC-152). Czytaj WYŁĄCZNIE pliki z listy zmian i ich testy; bez Glob/Grep ' +
    'po całym repo, bez generowania threat-modelu i bez wołania skilli. Gdy budżet się kończy — wydaj werdykt ' +
    'natychmiast na podstawie zebranych dowodów.' + NO_REVERT
}

// ORC-091: wspólny akapit dla weryfikatorów warstw i bramki końcowej.
// ORC-141: „drobne" = WYŁĄCZNIE rzeczy, które nie zmieniają tego, co kod robi. Wcześniej definicją było „do kilku linii, bez zmiany
// zachowania", czyli ocena tego samego modelu, który się pomylił; wpis „zrób throw…" wykonywał potem implementer jako poprawkę
// mechaniczną, bez weryfikacji (ORC-091/117).
// TASK-OBS-018: ustalenia werdyktu także jako identyfikatory reguł (kolektor czyta `findings` z journala).
// Instrukcja leży w prompcie przebiegu, a nie w definicjach agentów — nie zwiększa kontekstu stałego i obejmuje
// też lokalne kopie weryfikatorów w projektach. Wolny tekst zostaje w `violations` (z niego korzysta decideVerdict).
const FINDINGS_FIELD =
  'POLE `findings` (obok `violations`, nie zamiast): jeden wpis `{ruleId, line, file}` na każde naruszenie (`file` = ' +
  'ścieżka względem korzenia repo, bez `..`). `ruleId` reguły z karty to `<nazwa pliku karty bez .md>#<ID>` ' +
  '(np. `command-handler-pattern_summary#N1`): samo `N1` występuje w wielu kartach i nic nie mówi. ' +
  'Dla znanej pułapki z Twojej pamięci podaj jej nazwę; ustalenie bez znanego ' +
  'identyfikatora dostaje `ruleId: "new"`. Brak naruszeń = `findings: []`. `rules_checked` = liczba reguł, które ' +
  'faktycznie sprawdziłeś.\n'

const MINOR_REMINDER =
  'POLE `minor_findings`: wyłącznie rzeczy, które NIE zmieniają tego, co kod robi — komentarze i dokumentacja, treść ' +
  'komunikatów logu, formatowanie, nieużywane importy i zmienne, nazwy lokalne. Wpisz je TUTAJ, nie do `violations`, i nie ' +
  'zmieniaj przez nie werdyktu — orchestrator każe je naprawić od razu. Format wpisu: `plik:linia — problem — konkretna ' +
  'poprawka`. Wszystko, co dodaje lub usuwa `throw`/`catch`, zmienia zwracaną wartość lub kod odpowiedzi, kolejność operacji, ' +
  'wywołania bazy lub kolejki, walidację albo uprawnienia, to NIE jest drobiazg: wpisz do `violations`. Gdyby mimo to trafiło ' +
  'do `minor_findings`, poprzedź wpis znacznikiem `[zachowanie]` — orchestrator przeniesie go do `violations`.\n'

// ORC-141: komentarz w kodzie albo zdanie z analizy nie jest dowodem zgodności z kartą. Wspólny akapit weryfikatora warstwy i
// bramki końcowej.
const CARD_PRECEDENCE =
  'KARTA MA PIERWSZEŃSTWO NAD KOMENTARZEM: uzasadnienie w komentarzu kodu, w analizie albo w raporcie implementera ' +
  '(„callback wymaga wyjątków", „handler nie pisze do bazy") to TWIERDZENIE do sprawdzenia w kodzie, nie dowód zgodności. ' +
  'Gdy twierdzenie przeczy regule karty, to jest naruszenie (`violations`) albo luka (`unverified_scope`) — nigdy GO. Zanim ' +
  'zaakceptujesz odstępstwo, sprawdź jego przesłankę w źródle (czy w handlerze naprawdę nie ma `save(`; czy wołana usługa ' +
  'naprawdę wymaga wyjątku). Odstępstwo od karty jest dopuszczalne wyłącznie z wyjątkiem, który był w kodzie lub w ' +
  '.claude/conformance.json PRZED tym przebiegiem, albo z decyzją człowieka z listy DECYZJE; wyjątek dopisany w tym przebiegu ' +
  'zgłoś jako naruszenie.\n'

// ORC-141: znacznik z modelu (`[zachowanie]`) plus WĄSKA siatka po tekście uwagi. Siatka celowo nie zawiera słów, które w zwykłych
// uwagach o nazwach i importach trafiają się często (`await`, `try`, `commit`, `queue`, „kolejność"): woli przepuścić niejasny
// wpis niż zamieniać GO w NO_GO przy każdym nicie. Szeroką wersję odrzucono, bo trafiałaby w „zbędny await" i „zmień kolejność importów".
const BEHAVIOR_TAG = /\[zachowanie\]/i
const BEHAVIOR_NET = /(?<![@\w])throws?\b|\brethrow\w*|\braise\s+(?:an?\s+)?(?:error|exception)|\bwyrzu[cć]\w*|\bstatus\s+[1-5]\d\d\b|\bHTTP\s*[1-5]\d\d\b|\bResult\.(?:fail|ok)\b|\brollback\b|\bInjectQueue\b|\bbullmq\b|status\w*\s+HTTP|kod\s+(?:błędu|odpowiedzi)|\brzu[cć]\w*/i
// ORC-169: siatka po słowach (`throw`, `rzuć`, `status 409`) w fixturze lub teście nie zmienia zachowania produkcyjnego — api-3
// 2026-11-14 zatrzymało dwie warstwy (GO weryfikatora, puste violations) na `throw` w fixturze. Gdy uwaga wskazuje ścieżki i WSZYSTKIE
// są testowe (`__tests__`, `__fixtures__`, `*.spec.ts`, `*.mother.ts`), siatka jej nie eskaluje. Wpis bez ścieżki albo z choć jedną
// ścieżką produkcyjną działa jak dotąd; jawny znacznik `[zachowanie]` od modelu eskaluje zawsze.
const PATH_TOKEN = /[\w@.\-/\\]+\.(?:[cm]?[jt]sx?|json|ya?ml|sql)\b/g
const TEST_PATH = /(?:^|[\\/])(?:__tests__|__fixtures__|__mocks__|fixtures?|tests?|e2e)[\\/]|\.(?:spec|test|mother|fixture|stub)\.[cm]?[jt]sx?$/i
function onlyTestPaths(s) {
  const paths = s.match(PATH_TOKEN)
  return !!paths && paths.every((p) => TEST_PATH.test(p))
}
function isBehaviorChange(text) {
  const s = String(text || '')
  if (BEHAVIOR_TAG.test(s)) return true
  return BEHAVIOR_NET.test(s) && !onlyTestPaths(s)
}

// ORC-071 (docs/decisions/orchestrate-rule-history.md#orc-071): weryfikator czasem PISZE
// PROZĄ, że pozycja unverified_scope jest poza jego zakresem ("... - poza zakresem tej
// jednostki (shared-infra)", "owned by domain unit"), zamiast realnej luki. Wydzielone na
// poziom modułu (ORC-076, docs/decisions/orchestrate-rule-history.md#orc-076) tak, żeby
// final gate — który NIE woła decideVerdict() (jest jednorazowy, bez pętli retry, patrz
// sekcja „6. bramka końcowa") — mógł stosować DOKŁADNIE ten sam filtr zamiast trzymać
// osobną, dużo bardziej naiwną kopię tej samej reguły.
const SELF_ADMITS_OUT_OF_SCOPE = /poza zakresem|out[- ]of[- ]scope|inn(?:ej|a) jednostk|owned by (?:another|a different|[\w-]+\s+(?:unit|layer|warstw\w*))/i
function filterSelfAdmittedOutOfScope(items) {
  return items.filter((item) => !SELF_ADMITS_OUT_OF_SCOPE.test(item))
}

// ORC-079 (docs/decisions/orchestrate-rule-history.md#orc-079): plik analizy/task TEGO
// przebiegu bywa wymieniony w unverified_scope ("sam plik analizy", "plik taska") —
// strukturalnie NIGDY nie jest kodem produkcyjnym do przeglądu final gate, to artefakt
// PROCESU tego przebiegu. Filtrujemy po ŚCIEŻCE (a.task.analysisFile/taskFile), nie po
// kolejnym wariancie frazy w SELF_ADMITS_OUT_OF_SCOPE — bezpieczniejsze, bo nie zależy od
// tego, JAK weryfikator to nazwie (ai-os-bot BOT-005a-tests, 2026-09-29: pozycja "plik
// analizy" nie zawierała żadnej z fraz self-admission, więc ORC-076 sam jej nie złapał).
function filterOwnTaskArtifacts(items, task) {
  const paths = [task && task.analysisFile, task && task.taskFile].filter(Boolean)
  if (!paths.length) return items
  // ORC-089: weryfikator podaje często samą nazwę pliku („TS-AIG-043.analysis.md"), nie ścieżkę —
  // pełne dopasowanie ścieżki jej nie łapało (ai-gateway TS-AIG-043). Nazwy plików tasku/analizy
  // zawierają id zadania, więc są jednoznaczne; krótszych niż 6 znaków nie używamy (ryzyko
  // przypadkowego trafienia w niezwiązaną pozycję).
  const needles = paths.flatMap((p) => {
    const base = String(p).slice(String(p).lastIndexOf('/') + 1)
    return base.length >= 6 && base !== p ? [p, base] : [p]
  })
  return items.filter((item) => !needles.some((n) => item.includes(n)))
}

// ORC-080 (docs/decisions/orchestrate-rule-history.md#orc-080): buildFinalGatePrompt()
// renderuje a.task.decisions (ORC-072) i INSTRUUJE weryfikatora, że pozycja jawnie
// zaadresowana decyzją nie jest luką — ale to instrukcja promptu, nie mechanizm. Lekcja z
// ORC-071 ("instrukcja promptu nie jest wiążąca dla LLM") dotyczy też tego kanału: ai-os-bot
// BOT-005a-tests (2026-09-29, drugi przebieg tego samego taska) miał D7 jawnie adjudykujące
// pozycję, a bramka końcowa i tak zgłosiła TĘ SAMĄ pozycję jako unverified_scope. Filtr
// mechaniczny — jeśli pozycja WYMIENIA id decyzji (np. "D7"), odfiltruj ją niezależnie od
// tego, czy weryfikator "zastosował" ją w rozumowaniu, czy tylko przepisał numer.
function filterAdjudicatedByDecision(items, decisions) {
  const ids = (decisions || []).map((d) => d && d.id).filter(Boolean)
  if (!ids.length) return items
  const rx = ids.map((id) => new RegExp('\\b' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'))
  return items.filter((item) => !rx.some((r) => r.test(item)))
}

// Decyzja po weryfikacji. Trzy różne awarie, trzy różne reakcje — zlanie ich w jedno
// („no to spróbuj jeszcze raz") jest tym, co pali trzecią pełną próbę na gotowym kodzie.
// `layer`/`allLayers` opcjonalne — brak (np. stare wywołanie, testy jednostkowe funkcji w
// izolacji) po prostu wyłącza filtr ORC-070 i wraca do zachowania sprzed niego.
function decideVerdict(verdict, attempt, maxAttempts, layer, allLayers) {
  // ORC-083: `cause` odróżnia „kod ma błędy" ('code') od „maszyna nie domknęła weryfikacji"
  // ('machine') — tylko drugie jest odstępstwem orkiestracji wartym zgłoszenia (krok 5).
  if (!verdict) return { next: 'silent', reason: 'brak wyniku weryfikatora', cause: 'machine' }
  const v = String(verdict.verdict || '').toUpperCase()
  // GO z niepustym unverified_scope to CZWARTA awaria, nie czysty GO: weryfikator uczciwie
  // przyznał (konwencja "TURN BUDGET" w promptach weryfikatorów), że nie zdążył sprawdzić
  // części zakresu, ale bez tej rozróżnicy GO przechodziło identycznie jak pełna weryfikacja —
  // obietnica z tych promptów ("orchestrator dispatches a narrowed follow-up pass") nigdzie
  // się nie realizowała (marketing-hub TS-MH-010, testing:l1-l2, jednostka 105 plików: GO mimo
  // 11 czerwonych testów, czerwień wyszła dopiero jako BLOCKED_BY_PRIOR na kolejnej jednostce).
  const unverified = Array.isArray(verdict.unverified_scope) ? verdict.unverified_scope.filter(Boolean) : []
  // ORC-070: pozycja unverified_scope, która wygląda na ścieżkę (ma `/` albo `.`) i leży
  // WYŁĄCZNIE w dirs innej warstwy tego samego przebiegu, nigdy w dirs tej warstwy — to nie
  // luka TEJ warstwy, tylko cudza robota, którą zweryfikuje własny weryfikator tamtej warstwy.
  // Bez tego rozróżnienia weryfikator, który uczciwie wymienia sąsiedni katalog spoza swojego
  // layers_scope.dirs, sam sobie wymuszał NO_GO (grant-flow TS-RATE-003, domain:domain: 2 z 3
  // pozycji to domain/repositories/ i error-mapper wiring, należące do jednostek
  // application/infrastructure-persistence tego samego przebiegu — diagnostyka po fakcie
  // potwierdziła kod tej warstwy za kompletny i poprawny). Wolny tekst bez separatora ścieżki
  // (np. „VO rule-by-rule re-walk") zostaje liczony konserwatywnie dalej — nie da się
  // mechanicznie odróżnić duplikatu weryfikacji od realnej luki bez historii poprzednich jednostek.
  // ORC-071: weryfikator czasem PISZE PROZĄ, że pozycja jest poza zakresem ("... — poza
  // zakresem tej jednostki (shared-infra)"), zamiast podać czystą ścieżkę — dopasowanie po
  // dirs w ownUnverified wymaga pełnej ścieżki, więc goła nazwa pliku w nawiasie ("guards unit
  // files (reputation-threshold.guard.ts, ...)") nic nie dopasowuje i pozycja liczy się jako
  // realna luka, mimo że sam weryfikator już powiedział, że nie jest. Instrukcja formatu w
  // promptcie nie jest wiążąca dla LLM (juz-ide-api-1 TS-SEC-112, infrastructure:shared-infra,
  // wariant #2 tego samego dnia po dodaniu scopeReminder) — ufamy więc słowu weryfikatora: gdy
  // sam stwierdza brak zakresu, nie próbujemy tego jeszcze raz strukturalnie potwierdzać.
  // ORC-071 dodatek (grant-flow TS-RATE-003, infrastructure:infrastructure-persistence, 3.
  // wystąpienie tego samego kształtu): "owned by domain unit" nie łapało się na wąskie
  // "owned by (another|a different)" — werset szerszy o dowolną nazwę jednostki/warstwy przed
  // "unit"/"layer"/"warstw…", nie tylko "another"/"a different". (SELF_ADMITS_OUT_OF_SCOPE
  // przeniesiona na poziom modułu w ORC-076 — patrz komentarz nad definicją, wyżej.)
  const ownUnverified = layer
    ? unverified.filter((item) => {
      if (SELF_ADMITS_OUT_OF_SCOPE.test(item)) return false
      if (!/[/.]/.test(item)) return true
      // ORC-104: `layerTouches` to podciąg ścieżki, więc `.../queues/` obejmuje też `.../queues/__tests__/x.spec.ts`
      // należące do jednostki testing o dłuższym, bardziej specyficznym dirs (juz-ide-api-1 TS-AUTH-CAPABILITIES-INIT-001:
      // obs-guardian liczył cudze spec-i jako własną lukę, weryfikator co próbę pomijał inne, ESCALATE po 3 próbach).
      // Właściciela wyznacza specyficzność (jak w ORC-093): gdy inna warstwa wygrywa, a ta nie remisuje — cudza robota.
      const owners = ownerLayersOf(item, (allLayers || []).filter((l) => effectiveDirs(l).length))
      if (owners.length && !owners.some((o) => o.id === layer.id)) return false
      if (layerTouches(layer, item)) return true
      const claimedElsewhere = (allLayers || []).some((l) =>
        l.id !== layer.id && effectiveDirs(l).length && layerTouches(l, item))
      return !claimedElsewhere
    })
    : unverified
  if (v === 'GO' && ownUnverified.length) {
    if (attempt >= maxAttempts) {
      return { next: 'escalate', cause: 'machine', gaps: ownUnverified, reason: 'GO z niezweryfikowanym zakresem po ' + maxAttempts + ' próbach — nigdy nie sprawdzono: ' + ownUnverified.join(', ') }
    }
    // ORC-074: to NIE jest 'fix' (kod nie ma czego naprawiać — weryfikator nie zgłosił
    // naruszeń, tylko brak czasu/kompetencji na część zakresu), więc kolejna próba nie
    // powinna wracać do implementera. `next: 'reverify'` każe pętli warstwy przejść od razu
    // w tryb 'verify-existing' (świeży budżet tur TYLKO dla weryfikatora) zamiast pełnego
    // implement→verify. Bez tego rozróżnienia (ai-os-bot BOT-014, warstwa `implementation`;
    // marketing-hub TS-MH-006, `infrastructure:wiring-security-format-fix`) 3 próby paliły
    // implementera na kodzie, który już był poprawny — 3-cia próba w obu przypadkach nie
    // miała żadnej zmiany w diffie, tylko pisemną analizę weryfikatora.
    return { next: 'reverify', gaps: ownUnverified, reason: 'weryfikator dał GO, ale nie zdążył sprawdzić (unverified_scope): ' + ownUnverified.join(', ') + ' — kolejna próba dostaje świeży budżet tur wyłącznie na dokończenie weryfikacji, bez powrotu do implementera' }
  }
  if (v === 'GO') return { next: 'go', reason: null }
  if (attempt >= maxAttempts) {
    return { next: 'escalate', cause: 'code', reason: 'wyczerpane ' + maxAttempts + ' prób, ostatni werdykt NO_GO' }
  }
  return { next: 'fix', reason: formatViolations(verdict.violations) }
}

// ORC-084 (docs/decisions/orchestrate-rule-history.md#orc-084): warstwa, której weryfikator dał
// GO bez ani jednego naruszenia, ale nie domknął zakresu po wszystkich próbach, NIE zatrzymuje
// przebiegu — kończy jako GO_WITH_GAPS, a luki jadą w raporcie do bramki końcowej i człowieka.
// Warunek: sonda ODPOWIEDZIAŁA i nie jest czerwona (typecheck/testy pass|skipped|deferred);
// brak wyniku sondy = brak dowodu, że kod działa, więc halt jak dotąd.
function layerGapsAcceptable(decision, verdict, probe) {
  if (!decision || decision.next !== 'escalate') return false
  if (!Array.isArray(decision.gaps) || !decision.gaps.length) return false
  if (!verdict || String(verdict.verdict || '').toUpperCase() !== 'GO') return false
  if (Array.isArray(verdict.violations) && verdict.violations.length) return false
  return probeHasGreenEvidence(probe)
}

// ORC-100: `reverify` zwrócił DOKŁADNIE te same luki co poprzednia runda (ten sam zbiór) przy GO bez
// naruszeń i zielonej sondzie — kolejny świeży budżet weryfikatora niczego nie domknie (~25 wystąpień
// ORC-069 na warstwach: weryfikator zamyka warstwę z tym samym unverified_scope trzy razy). Warstwa
// kończy od razu jako GO_WITH_GAPS, bez palenia pozostałych prób.
function repeatedGapsAcceptable(prevGaps, decision, verdict, probe) {
  if (!decision || decision.next !== 'reverify' || !Array.isArray(decision.gaps) || !decision.gaps.length) return false
  if (!Array.isArray(prevGaps) || prevGaps.length !== decision.gaps.length) return false
  const a = prevGaps.map(String).sort()
  const b = decision.gaps.map(String).sort()
  if (a.some((x, i) => x !== b[i])) return false
  if (!verdict || String(verdict.verdict || '').toUpperCase() !== 'GO') return false
  if (Array.isArray(verdict.violations) && verdict.violations.length) return false
  return probeHasGreenEvidence(probe)
}

// ORC-146: ścieżka „brak zmian" (verify-noop) nie przechodziła przez ORC-084/100: GO weryfikatora z
// `unverified_scope` wracało do implementera, a po ostatniej próbie kończyło ESCALATE_AND_HALT cause=machine
// (juz-ide-api-3 TS-GEO-DISTANCE-BUCKETS-001, testing:groups-disclosure-tests: guardian 28/28 zielony, kod
// bez zmian, trzy próby i ręczne `--overrides skip`). Warstwa bez żadnej zmiany nie ma czego zepsuć, więc
// zamiast sondy wystarcza GO bez naruszeń i brak czerwieni z wcześniejszych warstw (`probeRed`). Luki jadą
// w raporcie. Dwa kształty: ostatnia próba (`escalate`) albo ten sam zbiór luk drugi raz z rzędu (`reverify`).
function noopGapsAcceptable(prevGaps, decision, verdict, probeRed) {
  if (!decision || !Array.isArray(decision.gaps) || !decision.gaps.length || probeRed) return false
  if (!verdict || String(verdict.verdict || '').toUpperCase() !== 'GO') return false
  if (Array.isArray(verdict.violations) && verdict.violations.length) return false
  if (decision.next === 'escalate') return true
  if (decision.next !== 'reverify' || !Array.isArray(prevGaps) || prevGaps.length !== decision.gaps.length) return false
  const a = prevGaps.map(String).sort()
  const b = decision.gaps.map(String).sort()
  return a.every((x, i) => x === b[i])
}

// „skipped" to brak dowodu, nie zieleń: ślepa sonda (wszystko skipped, np. złe nazwy
// skryptów — ORC-085) nie może uzasadniać przejścia dalej. Wymagamy co najmniej jednego
// faktycznego `pass` (typecheck albo testy) i zera `fail`.
// ORC-116: pola sondy bramki końcowej, które zwróciły `skipped`, choć `checks.finalGate` deklaruje taką kontrolę
// (nazwa zawiera typecheck/tsc, test albo lint). To brak dowodu, nie zieleń — bramka mogła dać GO przy czerwieni
// (ai-gateway TS-AIG-094: typecheck skipped, ręczny pnpm typecheck czerwony, GO).
function finalProbeSkippedFields(finalChecks, probe) {
  if (!probe) return []
  // ORC-120: `build` sonda mapuje na pole `typecheck` (buildProbePrompt) — bez tego `checks.finalGate: [build]`
  // ze `skipped` nie zostawiał śladu (juz-ide-blog BLOG-HOWTO-001, final-gate NO_GO, ręczny build EXIT:0)
  const kinds = { typecheck: /typecheck|tsc|build/i, tests: /test/i, lint: /lint/i, conformance: /conformance/i, projectLint: /lint-ratchet/i, depValidate: /^\s*dep:validate\s*$/ }
  const names = (finalChecks || []).map(String)
  // sonda mogła pominąć pole (nie jest wymagane w schemacie): dla conformance brak pola to też brak dowodu
  const blind = (k) => probe[k] === 'skipped' || ((k === 'conformance' || k === 'projectLint' || k === 'depValidate') && probe[k] == null)
  return Object.keys(kinds).filter((k) => blind(k) && names.some((n) => kinds[k].test(n)))
}

function probeHasGreenEvidence(probe) {
  if (!probe) return false
  if (probeIsRed(probe)) return false
  // ORC-126: `deferred` (czerwień wyłącznie w plikach późniejszych warstw, ORC-082/099) znaczy, że
  // WŁASNE pliki warstwy przeszły kontrolę — to dowód, nie jego brak. Warstwa domenowa z checks
  // [typecheck, lint] i `tests: skipped` nie miała inaczej żadnego `pass` i GO_WITH_GAPS było
  // odrzucane (marketing-hub TS-MH-027, domain:u1-domain, dwa przebiegi po 3 próby).
  const ok = (v) => v === 'pass' || v === 'deferred'
  return ok(probe.typecheck) || ok(probe.tests)
}

// ORC-123: dlaczego sonda bramki końcowej NIE pozwoliła obniżyć luk do GO z lukami (ORC-098).
// Raport nie zawierał wyniku sondy, więc NO_GO „wymuszone samym unverified_scope" wyglądało tak samo
// przy sondzie czerwonej, ślepej (same skipped) i nieobecnej (grant-flow TS-UI-009, marketing-hub TS-MH-026).
function finalProbeSummary(probe) {
  if (!probe) return 'sonda bez wyniku'
  // `depValidate` tylko gdy sonda go zwróciła: projekt bez tej kontroli dostaje ten sam napis co dotąd (ORC-180)
  const state = ['typecheck', 'tests', 'lint', 'conformance', 'projectLint'].concat(probe.depValidate != null ? ['depValidate'] : []).map((k) => k + '=' + (probe[k] == null ? 'brak' : probe[k])).join(', ')
  return state + (probeHasGreenEvidence(probe) ? ' (zielona)' : ' (brak zielonego dowodu: czerwień albo same skipped)')
}

// ORC-086: weryfikator dwukrotnie bez wyniku (padł/przekroczył budżet) to awaria maszyny, nie
// werdykt o kodzie. Przy zielonej sondzie i niepustym zakresie warstwa idzie dalej jako
// GO_WITH_GAPS z luką „warstwa niezweryfikowana" (domyka bramka końcowa i człowiek), zamiast
// zatrzymywać przebieg. Bez dowodu zielonej sondy albo bez zmian w zakresie — halt jak dotąd.
function silentVerifierGapsAcceptable(probe, files) {
  return probeHasGreenEvidence(probe) && Array.isArray(files) && files.length > 0
}

// ORC-098: bramka końcowa z GO i niepustym unverified_scope, ale zero własnych naruszeń i
// ZIELONĄ sondą checks wykonaną przez silnik (nie przez agenta bramki), nie zatrzymuje przebiegu —
// kończy jako GO z lukami (staged do przeglądu, luki w raporcie). Dotąd każde takie GO szło w
// NO_GO `machine` (7 z 8 raportów 2026-10-03/04: ai-gateway AIG-064/067/069, iam SSO-057,
// marketing-hub MH-012, mobile DS009 x2), bo niesprawdzalne w repo rzeczy (deploy, kopie u
// konsumentów, przeglądarka) bramka nie ma jak domknąć. Brak wyniku sondy albo ślepa sonda
// (wszystko skipped) = brak dowodu, więc NO_GO jak dotąd.
function finalGapsAcceptable(finalGate, unverified, probe) {
  if (!finalGate || String(finalGate.verdict || '').toUpperCase() !== 'GO') return false
  if (!Array.isArray(unverified) || !unverified.length) return false
  if (Array.isArray(finalGate.violations) && finalGate.violations.length) return false
  return probeHasGreenEvidence(probe)
}

// ORC-085: domyślne 15 wywołań na weryfikatora/bramkę dla jednostki ~37 plików (grant-flow
// TS-UI-003, web-bootstrap) zostawiało `unverified_scope` w 5 z 6 prób. Bez jawnego
// `budgets.<slot>` budżet rośnie z liczbą plików ponad 10 (po 1 wywołaniu na plik), do 50.
// Jawny wpis w runtime.yml zawsze wygrywa.
function scaledBudget(a, slot, nFiles) {
  const explicit = budgetFor(a, slot, null)
  if (explicit != null) return explicit
  return Math.min(50, DEFAULTS.verifyCalls + Math.max(0, (nFiles || 0) - 10))
}

// ORC-182: budżet implementera rośnie z rozmiarem warstwy. Dane z telemetrii (listopad 2026): 23 z 1115 kroków
// implementera skończyło jako `died` (68 USD), dwa w api-5 na dokładnie 40 wywołaniach; p50 udanych = 11
// wywołań, p90 = 41, max = 280. Limit 40 leży więc na p90 — warstwa większa niż typowa pada na ścianie, nie
// na pracy. Dla weryfikatora jest to rozwiązane od ORC-085 (`scaledBudget`); implementer dostaje to samo:
// do 10 plików bez zmian (40), potem +2 wywołania na plik (odczyt + zapis), sufit 80 = dwukrotność domyślnej
// i dwukrotność p90. Wyżej nie idziemy: krok, który potrzebuje 280 wywołań, jest za duży na jedną warstwę
// i ma być podzielony (`units[]`), a nie dostać budżet. `DEFAULTS.implTurns` zostaje 40 — nie podnosimy
// wartości dla wszystkich, bo p50 = 11 pokazuje, że większość kroków jej nie potrzebuje.
// Jawny `budgets.implement` z runtime.yml wygrywa jak dotąd.
const IMPL_SCALE_FROM = 10
const IMPL_TURNS_PER_FILE = 2
const IMPL_TURNS_CAP = 80
// Ostrzeżenie w prompcie przy 80% twardego limitu (32 z 40, 64 z 80).
const IMPL_WARN_RATIO = 0.8

// Pliki, które zakres warstwy wymienia z nazwy: wpisy `dirs` (zakres jednostki / `layers_scope`) z rozszerzeniem
// (por. ORC-098b). Katalog nic nie mówi o liczbie plików, więc liczy się jako 0 — szablon nie ma dostępu do
// filesystemu, a policzenie całego katalogu zawyżałoby budżet warstwy, która dotyka trzech plików.
function scopeFileCount(layer) {
  return effectiveDirs(layer).filter((d) => /\.[a-z0-9]+$/i.test(String(d).replace(/\/+$/, ''))).length
}

// `priorFiles` = ile plików warstwa zmieniła w poprzedniej próbie (poprawka, odzysk po cichej śmierci): to
// liczba zmierzona, nie szacowana, więc wygrywa, gdy jest większa od liczby plików wymienionych w zakresie.
// 2026-12-03: implementer, który wyczerpał budżet tur, ma dwa ślady w wyniku: `unfinished` (lista plików) i notatkę
// `deviation_note` z kategorią `budget`. Pierwszy blokuje GO twardo (próba wraca do implementera bez weryfikatora),
// drugi — gdy listy nie ma — każe weryfikatorowi sprawdzić kompletność zakresu, zanim wyda GO. Wcześniej oba szły tylko do
// skrzynki, a weryfikator oceniał sam diff (19 z 26 implementerów z ≥40 wywołaniami narzędzi dostało GO po 5-13 wywołaniach).
function budgetHitOf(impl) {
  if (!impl) return { unfinished: [], noted: false }
  const unfinished = (Array.isArray(impl.unfinished) ? impl.unfinished : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 20)
  const note = normalizeDeviationNote(impl.deviation_note)
  return { unfinished: unfinished, noted: !!(note && note.category === 'budget') }
}

function unfinishedFixText(unfinished) {
  return 'Poprzednia próba zakończyła się wyczerpanym budżetem i zostawiła niedokończone:\n' +
    unfinished.map((f) => '- ' + f).join('\n') +
    '\nDokończ WYŁĄCZNIE te pozycje. Pliki zapisane w poprzedniej próbie sprawdź (Read), nie przepisuj ich od nowa.'
}

function budgetVerifierNote(hit) {
  if (!hit || !hit.noted) return ''
  return '\n\nIMPLEMENTER ZGŁOSIŁ WYCZERPANY BUDŻET. Jego praca mogła zostać przerwana w połowie zakresu, a diff wygląda spójnie także wtedy, ' +
    'gdy brakuje plików. ZANIM wydasz GO: porównaj listę zmienionych plików z zakresem jednostki (dirs, spec i analiza powyżej) i sprawdź, ' +
    'czy każdy plik, każde kryterium akceptacji i każda reguła biznesowa tej warstwy ma ślad w zmianie. Brak = naruszenie ' +
    '`completeness-unit` albo `completeness-criteria` w `violations` i NO_GO. Kod, który się kompiluje, nie jest dowodem kompletności.'
}

function implBudget(a, layer, priorFiles) {
  const explicit = budgetFor(a, 'implement', null)
  if (explicit != null) return explicit
  const n = Math.max(scopeFileCount(layer), priorFiles || 0)
  return Math.min(IMPL_TURNS_CAP, DEFAULTS.implTurns + IMPL_TURNS_PER_FILE * Math.max(0, n - IMPL_SCALE_FROM))
}

// Bramka końcowa nie wymusza NO_GO za pozycje, które warstwa już zapisała jako znaną lukę
// (GO_WITH_GAPS) — trafiają do raportu dla człowieka, bez drugiego liczenia. Dopasowanie po
// ścieżce/tekście luki zawartym w pozycji bramki (albo odwrotnie).
function filterKnownLayerGaps(items, knownGaps) {
  const known = (knownGaps || []).flatMap((g) => (g && g.items) || []).map(String).filter(Boolean)
  if (!known.length) return { kept: items, absorbed: [] }
  const absorbed = []
  const kept = items.filter((item) => {
    const hit = known.some((k) => item.includes(k) || k.includes(item))
    if (hit) absorbed.push(item)
    return !hit
  })
  return { kept, absorbed }
}

function formatViolations(violations) {
  if (!violations || !violations.length) return '(weryfikator nie wypisał naruszeń — poproś go o nie w kolejnej rundzie)'
  return violations.map((x, i) => (i + 1) + '. ' + (typeof x === 'string' ? x : JSON.stringify(x))).join('\n')
}

// ORC-105: tabela języków testowych. Sonda przyrostu testów (`newTestBlocks`) i plik towarzyszący
// brały wzorce zaszyte pod JS/Dart, więc `def test_x` w Pythonie dawało 0 bloków i fałszywy
// ESCALATE_AND_HALT (aegis-flow TS-005 `testing:red-tests`, DEV-orc-035-testing-red-tests).
// Skrypt Workflow nie ma `import`, więc tabela leży tu, w CORE (testowana przez wycięcie).
// Nowy język = jeden wpis; sonda liczy SUMĘ wzorców (wzorzec jednego języka nie trafia w drugi):
//   block  — fragment ERE po `^\+\s*`: BLOK WYKONYWALNY w dodanej linii (kontenerów typu
//            `class TestX` nie liczymy; metody w klasie łapie wcięcie `\s*`),
//   stem   — nazwa pliku testu → rdzeń testowanego pliku albo null (plik towarzyszący),
//   globs  — nazwy plików towarzyszących dla rdzenia `{stem}` (pathspec sondy dla zakresu-pliku).
const TEST_LANGS = {
  js: {
    block: '(it|test|describe)(\\.(each|only|skip|concurrent|fixme|todo))?\\(',
    stem: (name) => (/\.(spec|test)\.[a-z0-9]+$/i.test(name) ? name.split('.')[0] : null),
    globs: ['{stem}.*.spec.*', '{stem}.*.test.*'],
  },
  dart: {
    block: '(testWidgets|group)\\(',
    stem: () => null,
    globs: [],
  },
  python: {
    block: '(async\\s+)?def\\s+test\\w*\\(',
    stem: (name) => {
      const m = /^test_(.+)\.py$/.exec(name) || /^(.+)_test\.py$/.exec(name)
      return m ? m[1] : null
    },
    globs: ['test_{stem}.*', '{stem}_test.*'],
  },
}

// Wzorzec (ERE, jedna linia, bez apostrofów — trafia do `grep -cE '…'`) na dodaną linię z blokiem testu.
function testBlockRegex() {
  return '^\\+\\s*(' + Object.values(TEST_LANGS).map((l) => l.block).join('|') + ')'
}

// Pathspecy plików towarzyszących dla pliku `dir` + `stem` (dir z końcowym '/', albo '').
function companionGlobs(dir, stem) {
  return Object.values(TEST_LANGS).flatMap((l) => l.globs.map((g) => dir + g.replace('{stem}', stem)))
}

// Czy plik należy do zakresu tej warstwy. Bez tego zawężenia każdy cudzy zapis w drzewie
// wyglądałby jak praca wykonana przez martwego implementera.
// Rozbicie ścieżki na katalog (z końcowym '/', albo '') i rdzeń nazwy — część przed pierwszą
// kropką: `role-permissions.map.ts` → `role-permissions`.
function splitPath(p) {
  const s = String(p)
  const cut = s.lastIndexOf('/')
  const name = cut === -1 ? s : s.slice(cut + 1)
  return { dir: cut === -1 ? '' : s.slice(0, cut + 1), stem: name.split('.')[0] }
}

// Plik towarzyszący = test (*.spec.* / *.test.*) w tym samym katalogu i z tym samym rdzeniem
// nazwy co plik z zakresu: `role-permissions.map.ts` → `role-permissions.adapter.spec.ts`,
// `env.schema.ts` → `env.schema.spec.ts`. Zakres podany katalogiem obejmuje je i tak.
// ORC-170: test może leżeć w podkatalogu `__tests__/` obok pliku (układ projektów juz-ide: `services/x.service.ts` i
// `services/__tests__/x.service.spec.ts`). Bez tego ORC-135 odrzucał usunięcie specu przenoszonej klasy jako „poza zakresem
// warstwy" (juz-ide-api-2, 2026-11-15: trzy próby `application:oauth-state-port` zmarnowane). Ten sam rdzeń nazwy co plik z zakresu;
// spec o innym rdzeniu (`x-performance.spec.ts`) nadal trzeba wpisać do zakresu.
const TESTS_SUBDIR = '__tests__/'
function isCompanion(scopeFile, file) {
  if (!/\.[a-z0-9]+$/i.test(scopeFile)) return false
  const s = splitPath(scopeFile)
  const f = splitPath(file)
  if (!s.stem) return false
  const sameDir = s.dir === '' || f.dir.slice(-s.dir.length) === s.dir
  const testsSubdir = s.dir !== '' && f.dir.slice(-(s.dir.length + TESTS_SUBDIR.length)) === s.dir + TESTS_SUBDIR
  if (!sameDir && !testsSubdir) return false
  const name = String(file).slice(f.dir.length)
  return Object.values(TEST_LANGS).some((l) => l.stem(name) === s.stem)
}

function layerTouches(layer, file) {
  const dirs = effectiveDirs(layer)
  if (!dirs.length) return true
  const f = String(file)
  return dirs.some((d) => {
    const s = String(d).replace(/\/+$/, '')
    return f.indexOf(s) !== -1 || isCompanion(s, f)
  })
}

// ORC-082 (docs/decisions/orchestrate-rule-history.md#orc-082): typecheck warstwy biegnie na
// całym pakiecie, więc zmiana portu/konstruktora w domain/application czerwieni pliki WŁAŚCIWE
// późniejszym warstwom (infrastructure, testing) — cudzą czerwień, której ta warstwa nie może
// naprawić (juz-ide-api-1, 3 zgłoszenia, 2 taski). Odroczona jest TYLKO czerwień, w której
// KAŻDY błąd TS ma ścieżkę w dirs późniejszej warstwy i żaden nie leży w dirs tej warstwy ani
// wcześniejszych. Błąd bez ścieżki (globalny/konfiguracyjny) albo nieparsowalny ogon = brak
// odroczenia. Odroczoną czerwień domyka sonda następnej warstwy i bramka końcowa (typecheck).
// ORC-107: oprócz tsc parsujemy mypy (`engine/a.py:12: error: …`) i pyright (`a.py:4:9 - error: …`).
// Do `total` wchodzi KAŻDA linia z `error:` (także bez ścieżki, np. „error: Cannot find implementation
// or library stub"), więc błąd bez pliku nadal blokuje odroczenie; linie `note:` i podsumowanie
// „Found N errors" się nie liczą (aegis-flow TS-019: mypy zwracał 0 ścieżek, odroczenie nie działało).
function typecheckErrorPaths(tail) {
  const text = String(tail || '')
  const tsTotal = (text.match(/\berror\s+TS\d+/g) || []).length
  const pyTotal = (text.match(/^.*\berror:/gm) || []).length
  // ORC-110: `dart analyze` / `flutter analyze` → `  error • komunikat • lib/a.dart:12:5 • kod`
  // (ostrzeżenia i `info` się nie liczą; tylko `error`).
  const dartTotal = (text.match(/^\s*error\s+•/gm) || []).length
  const paths = []
  const tsRe = /^\s*(\S+\.(?:tsx?|mts|cts))[(:]\d+[,:]\d+\)?:?\s*(?:-\s*)?error\s+TS\d+/gm
  const pyRe = /^\s*(\S+\.pyi?):\d+(?::\d+)?(?::|\s+-)\s*error:/gm
  const dartRe = /^\s*error\s+•\s.*?•\s+(\S+\.dart):\d+:\d+\s+•/gm
  let m
  while ((m = tsRe.exec(text)) !== null) paths.push(m[1])
  while ((m = pyRe.exec(text)) !== null) paths.push(m[1])
  while ((m = dartRe.exec(text)) !== null) paths.push(m[1])
  return { total: tsTotal + pyTotal + dartTotal, paths }
}

// ORC-090 (docs/decisions/orchestrate-rule-history.md#orc-090): `tsc` odpalony w pakiecie podaje
// ścieżki WZGLĘDEM PAKIETU (`src/app/api/x.ts`), a `dirs` warstw w monorepo mają prefiks
// (`apps/api/src/app/api/`) — `layerTouches` (indexOf) tego nie trafia, więc odroczenie ORC-082
// nie działało w monorepo (grant-flow TS-UI-004, application). Do ścieżek względnych pakietu
// dopasowujemy dir z odciętymi 1-2 początkowymi segmentami (zostają ≥2 segmenty, żeby `src/`
// nie łapało wszystkiego), a własność późniejszej warstwy liczymy po PEŁNYCH `dirs`, nie po
// zawężonych (`layers_scope`): plik spoza zawężenia, ale w katalogach późniejszej warstwy, nadal
// jest jej, nie „niczyj".
// ORC-093 (docs/decisions/orchestrate-rule-history.md#orc-093): właściciela pliku wyznaczamy
// po SPECYFICZNOŚCI dopasowania, nie przez „czy którakolwiek warstwa pasuje". grant-flow
// TS-TIME-READALL-001: `domain` ma `dirs: [apps/api/src/, domain/]` (katch-all na cały src), więc
// sprawdzenie „czy wcześniejsza warstwa pasuje" (ORC-090) uznawało KAŻDY plik za domenowy i
// odroczenie znów nie działało. Ranking: (1) nazwa katalogu-segmentu (`infrastructure/`,
// `__tests__/`) pasująca do SEGMENTU ścieżki (bez nazwy pliku — `domain-event.ts` nie jest
// domeną) wygrywa z (2) dopasowaniem prefiksu/wielosegmentowego; w obrębie rangi wygrywa dłuższy
// dir. Remis = brak właściciela (nie odraczamy).
// ORC-108: przy remisie rangi segmentu (np. `infrastructure/` i `__tests__/` w
// `infrastructure/repos/__tests__/a.spec.ts`) wygrywa warstwa testowa (`tests: true`): plik w
// katalogu przeznaczonym na testy jest testem bez względu na to, w czyim drzewie leży. Wcześniej
// decydowała długość nazwy, więc starsze specy trafiały do infra, której rola zabrania ich ruszać
// (juz-ide-api-2 TS-SEC-MAP-GROUP-PIN-001: BLOCKED_BY_PRIOR na discovery-infra).
function cmpScore(a, b) {
  if (a.seg !== b.seg) return a.seg - b.seg
  if (a.seg === 1 && a.test !== b.test) return a.test ? 1 : -1
  return a.len - b.len
}

// ORC-112: `onlyScope` liczy dopasowanie wyłącznie po zawężeniu (`scope.dirs` jednostki / `layers_scope`),
// bez grubych `dirs` warstwy bazowej — patrz `ownerLayersOf`.
function layerMatchScore(layer, file, onlyScope) {
  const f = String(file)
  const dirSegs = f.split('/').slice(0, -1)
  let best = null
  const candidates = onlyScope
    ? (layer.scope && Array.isArray(layer.scope.dirs) ? layer.scope.dirs : [])
    : (layer.dirs || []).concat(effectiveDirs(layer))
  for (const d0 of candidates) {
    const d = String(d0).replace(/\/+$/, '')
    if (!d) continue
    let score = null
    if (/\.[a-z0-9]+$/i.test(d)) {
      // ORC-098b: wpis `dirs` będący PLIKIEM (zakres jednostki z `layers_scope`, np. `src/wikiIndexer.ts`)
      // był pomijany, więc plik nie miał właściciela, a odroczenie ORC-082 nie działało (ai-os-bot
      // BOT-025 u4, ai-gateway AIG-068/082). Dopasowanie DOKŁADNE (także ścieżka względna pakietu z
      // `tsc`: jeden z dwóch kończy się drugim po `/`) i najwyższa ranga — konkretny plik wygrywa z
      // każdym katalogiem.
      const exact = f === d || f.endsWith('/' + d) || (f.indexOf('/') !== -1 && d.endsWith('/' + f))
      if (exact) score = { seg: 2, len: d.length }
    } else if (d.indexOf('/') === -1) {
      if (dirSegs.indexOf(d) !== -1) score = { seg: 1, len: d.length, test: !!layer.tests }
    } else {
      const segs = d.split('/')
      const rel = [1, 2].some((k) => segs.length > k + 1 && f.startsWith(segs.slice(k).join('/') + '/'))
      if (f.indexOf(d) !== -1 || rel) score = { seg: 0, len: d.length }
    }
    if (score && (!best || cmpScore(score, best) > 0)) best = score
  }
  return best
}

// Wszystkie warstwy remisujące na najwyższym wyniku (jedna = jednoznaczny właściciel).
function ownerLayersOf(file, layers) {
  let best = null
  let owners = []
  for (const l of layers) {
    const s = layerMatchScore(l, file)
    if (!s) continue
    const c = best ? cmpScore(s, best) : 1
    if (c > 0) { best = s; owners = [l] }
    else if (c === 0) owners.push(l)
  }
  // ORC-112: jednostki (`units[]`) tej samej warstwy dziedziczą jej gruby `dirs` (np. `application/`,
  // ranga segmentu), który przebija ich wąskie `scope.dirs` (ranga prefiksu) i remisuje WSZYSTKIE
  // jednostki warstwy — plik późniejszej jednostki nie miał właściciela, więc czerwień typecheck
  // blokowała wcześniejszą (juz-ide-api-1 TS-SEC-D0-BETA-HARDENING-001, application:pr1-auth-app).
  // Przy remisie wygrywają warstwy, których zawężenie obejmuje plik; gdy żadna nie obejmuje — jak dawniej.
  if (owners.length > 1) {
    const scoped = owners.filter((l) => layerMatchScore(l, file, true))
    if (scoped.length) return testFileTieBreak(file, scoped)
  }
  return testFileTieBreak(file, owners)
}

// ORC-145: remis o plik testowy między warstwą kodu a warstwą testową, które mają TEN SAM wielosegmentowy
// `dirs` (juz-ide-api-3 TS-GEO-DISTANCE-BUCKETS-001: `feed` i `l2-oracle` oba z `src/app/api/activity-feed/`).
// ORC-108 rozstrzyga tylko remis rangi segmentu (`__tests__/` jako nazwa katalogu); tu ranga jest prefiksowa,
// więc `ownerLayerOf` dawało null, a poprawka testu po bramce końcowej szła do warstwy bez praw do testów.
// Plik testowy wygrywa z warstwą `tests: true`; bez takiej warstwy w remisie wynik bez zmian.
const TEST_FILE_PATH = /(?:^|\/)__tests__\/|\.(?:spec|test)\.[cm]?[jt]sx?$/i
function testFileTieBreak(file, owners) {
  if (owners.length < 2 || !TEST_FILE_PATH.test(String(file))) return owners
  const testing = owners.filter((l) => l.tests)
  return testing.length ? testing : owners
}

function ownerLayerOf(file, layers) {
  const owners = ownerLayersOf(file, layers)
  return owners.length === 1 ? owners[0] : null
}

// ORC-134: sonda, która sama padła (brak pamięci: EXIT 134/137, „heap out of memory", „Killed"), a w logu
// nie ma żadnego błędu kodu. To awaria maszyny — retry implementera nie ma czego naprawiać, a „czerwień"
// zrzucona na niego kończyła się BLOCKED_BY_PRIOR bez przyczyny. Zwraca komunikat albo null.
const PROBE_CRASH = /EXIT:\s*(?:134|137)\b|heap out of memory|JavaScript heap|\bKilled\b|SIGKILL|SIGABRT/i
// 2026-12-01: to samo dla sondy, która nie zdążyła (polecenie ucięte limitem: 8 z 60 czerwonych typechecków z 30.11 miało
// 0 błędów i 0 plików; notatki inbox: limit 600 s przy load ~300 i równoległym tsc w innych worktree). „Fail" bez żadnej
// linii kompilatora i z tekstem o limicie czasu nie jest błędem kodu, więc implementer dostawał poprawkę bez treści.
// Czerwone testy nie wchodzą w grę (test może mieć „timed out" w nazwie), a błąd TS obok limitu to nadal czerwień kodu.
const PROBE_TIMEOUT = /nie (?:skończy|zakończy)\S* się w limicie|przekroczon\S* (?:limit|czas)|timed? ?out|ETIMEDOUT|EXIT:\s*(?:124|143)\b/i
function probeTimedOut(probe) {
  if (!probeIsRed(probe) || probeIsRed({ tests: probe.tests })) return null // czerwone testy: nazwa testu może mieć „timed out"
  if (/error TS\d+|error:/.test(String(probe.tsErrors || ''))) return null
  const text = String(probe.tail || '')
  if (/error TS\d+/.test(text)) return null
  const m = text.match(PROBE_TIMEOUT)
  return m ? m[0].trim() : null
}
function probeCrashed(probe) {
  if (!probeIsRed(probe)) return null
  const text = String(probe.tail || '')
  const timedOut = probeTimedOut(probe)
  if (timedOut) {
    return 'sonda nie skończyła się w limicie czasu (' + timedOut + ') także po ponowieniu — to obciążenie maszyny, nie błąd kodu. ' +
      'Poczekaj, aż load spadnie (równoległe przebiegi w innych instancjach), albo zawęź typecheck do pakietu warstwy w `checks` przez --overrides'
  }
  if (!PROBE_CRASH.test(text)) return null
  // prawdziwy błąd kodu obok awarii: błąd TS w `tsErrors` albo plik testu w `testFailFiles`
  if (/error TS\d+|error:/.test(String(probe.tsErrors || '')) || String(probe.testFailFiles || '').trim()) return null
  return 'sonda padła z braku zasobów (' + (text.match(PROBE_CRASH) || [''])[0].trim() + ') — to awaria maszyny, nie błąd kodu. ' +
    'Zwiększ pamięć w `checks` przez --overrides (np. NODE_OPTIONS=--max-old-space-size=8192 npm run typecheck) albo zawęź typecheck do pakietu warstwy'
}

// 2026-12-03 (juz-ide-api-1 TS-NOTIFY-BETA-TYPES-001, halt na application:emitery-discussions): sonda wpisała do `tsErrors`
// parafrazę zamiast linii kompilatora, a `typecheckErrorPaths(probe.tsErrors || probe.tail)` do `tail` już nie zajrzało —
// 6 błędów TS (wszystkie w późniejszych warstwach) wyszło jako „1 błąd bez ścieżki", odroczenie ORC-082 odpadło, a warstwa
// stanęła na BLOCKED_BY_PRIOR. Surowe `tsErrors` nadal mają pierwszeństwo; do `tail` schodzimy tylko wtedy, gdy z `tsErrors`
// nie da się odczytać kompletnej listy (każdy błąd ze ścieżką), a `tail` ją niesie i zgadza się z liczbą błędów podaną przez sondę.
function probeTypecheckErrors(probe) {
  const own = typecheckErrorPaths(probe.tsErrors || probe.tail)
  const complete = (r) => r.total > 0 && r.paths.length === r.total
  if (complete(own) || !probe.tsErrors) return own
  const fromTail = typecheckErrorPaths(probe.tail)
  const reported = typeof probe.typecheckErrors === 'number' ? probe.typecheckErrors : null
  return complete(fromTail) && (reported == null || fromTail.total === reported) ? fromTail : own
}

// 2026-12-03 (juz-ide-api-5 TS-GDPR-SP-PROFILE-CONTENT-ERASURE-001, application:erase-command): spec leżał w `dirs` jednostki
// application (analiza wpisała go tam wprost, bo handler zmienił konstruktor), ale implementer warstwy nie pisze testów
// (rola: „Tests → @test-implementer"). Błąd w specu wracał do niego w każdej próbie, weryfikator trzy razy dawał GO,
// a warstwa kończyła halt-em (6 USD, kod był poprawny). Plik testowy, który pokrywa też późniejsza warstwa testowa
// (`tests: true`), jest więc jej robotą także wtedy, gdy zakres bieżącej warstwy wymienia go z nazwy.
function testFileOfLaterTestingLayer(file, layer, laterLayers) {
  if (layer.tests || !TEST_FILE_PATH.test(String(file))) return false
  return laterLayers.some((l) => l.tests && layerMatchScore(l, file))
}

function typecheckRedIsLaterLayers(probe, layer, allLayers) {
  if (!probe || probe.typecheck !== 'fail' || probe.tests === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail') return false
  const { total, paths } = probeTypecheckErrors(probe)
  if (!paths.length || paths.length !== total) return false
  const withDirs = (allLayers || []).filter((l) => (l.dirs || []).length || effectiveDirs(l).length)
  const myIdx = withDirs.findIndex((l) => l.id === layer.id)
  if (myIdx < 0 || myIdx === withDirs.length - 1) return false
  const later = withDirs.slice(myIdx + 1)
  // ORC-098b: remis nie znosi odroczenia, gdy WSZYSTKIE remisujące warstwy są późniejsze od bieżącej
  // (plik należy do którejś z nich — ai-os-bot BOT-025: u5a/u5b mają ten sam plik w dirs). Gdy
  // bieżąca warstwa jest wśród remisujących, plik może być jej własny — nie odraczamy.
  return paths.every((p) => {
    if (testFileOfLaterTestingLayer(p, layer, later)) return true
    const owners = ownerLayersOf(p, withDirs)
    return owners.length > 0 && owners.every((o) => withDirs.findIndex((l) => l.id === o.id) > myIdx)
  })
}

// ORC-099: ścieżki padających plików testowych z linii „FAIL  path > suite > case" (vitest) albo
// „FAIL path" (jest); unikalne, bez sufiksu po „>".
// ORC-107: pytest (`FAILED tests/test_a.py::test_x - AssertionError`) — plik przed `::`.
function testFailPaths(text) {
  const out = []
  // ORC-106: opcjonalny prefiks projektu vitest workspace (`FAIL  |api| src/a.spec.ts`).
  const re = /^\s*(?:FAIL\s+(?:\|[^|\n]+\|\s+)?(\S+\.[A-Za-z0-9]+)|FAILED\s+(\S+?\.py)(?:::|\s|$))/gm
  let m
  while ((m = re.exec(String(text || ''))) !== null) {
    const p = m[1] || m[2]
    if (out.indexOf(p) === -1) out.push(p)
  }
  return out
}

// ORC-107: ile „jednostek" podsumowania runnera odpowiada liście `testFailFiles`: vitest/jest liczą
// PLIKI (unikalne ścieżki z FAIL), pytest podaje tylko liczbę testów („N failed") — tam liczymy linie
// FAILED. Niepełna lista (head, obcięty log) rozjeżdża się z podsumowaniem i nie odracza niczego.
const PY_FAILED_LINE = /^\s*FAILED\s+\S+?\.py(?:::|\s|$).*$/gm
function testFailExpectedCount(text) {
  const t = String(text || '')
  return (t.match(PY_FAILED_LINE) || []).length + testFailPaths(t.replace(PY_FAILED_LINE, '')).length
}

// Czerwone TESTY, których wszystkie padające pliki należą do późniejszych warstw (typecheck i lint
// nie są czerwone) — odroczone do sond tamtych warstw, tak jak typecheck w ORC-082. Zgodność liczby
// wyłapanych plików z podsumowaniem runnera jest warunkiem: niepełna lista = brak odroczenia.
function testsRedIsLaterLayers(probe, layer, allLayers) {
  if (!probe || probe.tests !== 'fail' || probe.typecheck === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail') return false
  const paths = testFailPaths(probe.testFailFiles)
  if (!paths.length || typeof probe.testFilesFailed !== 'number' || testFailExpectedCount(probe.testFailFiles) !== probe.testFilesFailed) return false
  const withDirs = (allLayers || []).filter((l) => (l.dirs || []).length || effectiveDirs(l).length)
  const myIdx = withDirs.findIndex((l) => l.id === layer.id)
  if (myIdx < 0 || myIdx === withDirs.length - 1) return false
  return paths.every((p) => {
    const owners = ownerLayersOf(p, withDirs)
    return owners.length > 0 && owners.every((o) => withDirs.findIndex((l) => l.id === o.id) > myIdx)
  })
}

// ORC-099, diagnostyka: odroczenie odpada po cichu, gdy lista `testFailFiles` nie zgadza się z podsumowaniem
// runnera, a człowiek widzi tylko BLOCKED_BY_PRIOR (juz-ide-api-3 TS-GEO-DISTANCE-BUCKETS-001, e2e-services:
// zgłoszenie bez liczb, nieodtwarzalne na przykładowym wyjściu vitest). Zwraca opis rozjazdu albo null.
function testDeferralMismatch(probe) {
  if (!probe || probe.tests !== 'fail' || probe.typecheck === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail') return null
  if (typeof probe.testFilesFailed !== 'number') return null
  const listed = testFailExpectedCount(probe.testFailFiles)
  if (listed === probe.testFilesFailed) return null
  const paths = testFailPaths(probe.testFailFiles)
  return 'lista testFailFiles daje ' + listed + ' plik(ów)' + (paths.length ? ' (' + paths.slice(0, 5).join(', ') + ')' : '') +
    ', podsumowanie runnera ' + probe.testFilesFailed + ' — bez zgodności nie ma odroczenia'
}

// ORC-082, diagnostyka: odroczenie typechecku odpada po cichu, gdy sonda nie przekazała błędów tsc (drugie polecenie
// z `grep … /tmp/check-<warstwa>-*.log` nie zostało wykonane, a `tail` nie niesie linii `error TS`) albo część błędów
// nie ma ścieżki (juz-ide-api-3 TS-GEO-QUICK-JOB-POINT-001: `tsErrors` puste → BLOCKED_BY_PRIOR bez powodu w raporcie).
// Warunek jak w `typecheckRedIsLaterLayers`. Zwraca opis albo null.
function typecheckDeferralMismatch(probe) {
  if (!probe || probe.typecheck !== 'fail' || probe.tests === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail') return null
  const { total, paths } = probeTypecheckErrors(probe)
  if (total === 0) return '`tsErrors` puste i `tail` bez linii błędów kompilatora — sonda nie przekazała błędów, więc nie wiadomo, czyje to pliki'
  if (!paths.length) return total + ' błęd(ów) kompilatora bez rozpoznanej ścieżki pliku'
  if (paths.length !== total) return total + ' błęd(ów) kompilatora, ścieżka rozpoznana w ' + paths.length + ' — bez pełnej listy nie ma odroczenia'
  return null
}

// ORC-103: testy czerwone w całym zestawie, ale zielone po osobnym uruchomieniu padających plików
// (niestabilne pod obciążeniem). Warunki: typecheck i lint nie są czerwone, sonda wyłapała pliki, a ich
// liczba zgadza się z podsumowaniem runnera (niepełna lista = nie wiemy, co jeszcze padło).
function testsFlakyUnderLoad(probe) {
  if (!probe || probe.tests !== 'fail' || probe.typecheck === 'fail' || probe.lint === 'fail' || probe.conformance === 'fail' || probe.projectLint === 'fail' || probe.depValidate === 'fail') return false
  if (probe.testsRerunPassed !== true) return false
  const paths = testFailPaths(probe.testFailFiles)
  return paths.length > 0 && typeof probe.testFilesFailed === 'number' && testFailExpectedCount(probe.testFailFiles) === probe.testFilesFailed
}

// ORC-101: pozycje `minor_fixes` analizy (`plik — co — poprawka`), których ścieżka nie leży w `dirs`
// ŻADNEJ warstwy z dirs (dokumentacja, KANBAN, karty) — nikt by ich nie zrobił. Pozycja bez
// rozpoznawalnej ścieżki zostaje po staremu (nie jest sierotą).
function orphanMinorFixes(fixes, layers) {
  const scoped = (layers || []).filter((l) => effectiveDirs(l).length)
  if (!scoped.length) return []
  return (fixes || []).map(String).filter((x) => {
    const p = x.split(/\s+[—–]\s+|\s+-\s+/)[0].trim().replace(/^`|`$/g, '')
    if (!/[/.]/.test(p) || /\s/.test(p)) return false
    return !scoped.some((l) => layerTouches(l, p))
  })
}

// ORC-091 (docs/decisions/orchestrate-rule-history.md#orc-091): drobne ustalenia (ostrzeżenia,
// nity, łatwe poprawki) naprawia agent od razu, zamiast czekać na ręczne zlecenie przy każdym
// przebiegu. Weryfikator wpisuje je do `minor_findings` (nie do `violations`).
function minorText(x) {
  if (x == null) return ''
  if (typeof x === 'string') return x.trim()
  if (typeof x === 'object') return String(x.text || x.finding || x.message || JSON.stringify(x)).trim()
  return String(x).trim()
}
function collectMinor(verdict) {
  const raw = verdict && Array.isArray(verdict.minor_findings) ? verdict.minor_findings : []
  return raw.map(minorText).filter(Boolean).slice(0, 25)
}

// ORC-141: pozycje `minor_findings`, które zmieniają zachowanie, przechodzą do `violations`, a GO z takim wpisem staje się NO_GO —
// zamiast trafić do automatycznej, nieweryfikowanej poprawki ORC-091/117. Wołane tylko przy włączonym `autoFixMinor`
// (przy wyłączonym nic nie jest wykonywane automatycznie).
function reclassifyMinor(verdict) {
  if (!verdict || !Array.isArray(verdict.minor_findings) || !verdict.minor_findings.length) return verdict
  const safe = []
  const escalated = []
  for (const raw of verdict.minor_findings) {
    const s = minorText(raw)
    if (!s) continue
    ;(isBehaviorChange(s) ? escalated : safe).push(s)
  }
  if (!escalated.length) return verdict
  const out = Object.assign({}, verdict, {
    minor_findings: safe,
    violations: (Array.isArray(verdict.violations) ? verdict.violations : [])
      .concat(escalated.map((x) => x.replace(BEHAVIOR_TAG, '').trim() + ' [zmienia zachowanie — to nie drobiazg, ORC-141]')),
  })
  if (String(out.verdict).toUpperCase() === 'GO') out.verdict = 'NO_GO'
  return out
}

// ORC-117 (docs/decisions/orchestrate-rule-history.md#orc-117): GO z `unverified_scope` idzie w
// `reverify` (ORC-074), a przejście naprawcze z ORC-091 działało tylko przy czystym GO — drobne
// ustalenia z takiej rundy przepadały, po czym ta sama linia wracała jako HIGH/NO_GO. Zwraca listę
// do naprawy PRZED reverify albo [] (brak ustaleń, wyłączone, przejście już było, ostatnia próba).
// Przejście zastępuje próbę reverify (jego weryfikacja domyka też unverified_scope), więc w odróżnieniu
// od ORC-091 wystarczy jedna pozostała próba — warstwa nie była jeszcze GO.
function minorPassBeforeReverify(verdict, autoFixMinor, minorPassDone, attempt, maxAttempts) {
  if (autoFixMinor === false || minorPassDone || attempt >= maxAttempts) return []
  return collectMinor(verdict)
}

function formatMinorFix(items) {
  return 'DROBNE USTALENIA WERYFIKATORA — nie blokują werdyktu, ale są łatwe: popraw KAŻDE w zakresie ' +
    'tej warstwy, mechanicznie (bez zmiany zachowania, bez refaktoru, bez nowych decyzji). Pozycję, ' +
    'która wymaga decyzji albo wykracza poza kilka linii, POMIŃ i opisz w `deviation_note`. Nic poza listą:\n' +
    items.map((x, i) => (i + 1) + '. ' + x).join('\n')
}

// Przypisanie ustaleń do warstw po ŚCIEŻKACH wspomnianych w tekście ustalenia; reszta idzie do
// warstwy zapasowej. Zwraca mapę { idWarstwy: [ustalenia] }.
function groupFindingsByLayer(items, layers, fallbackId) {
  const groups = {}
  for (const item of items) {
    const tokens = String(item).match(/[\w@.\-/]+\.[a-z0-9]{1,6}/gi) || []
    let owner = null
    for (const t of tokens) {
      const l = ownerLayerOf(t, layers)
      if (l) { owner = l.id; break }
    }
    const id = owner || fallbackId
    if (!id) continue
    ;(groups[id] = groups[id] || []).push(item)
  }
  return groups
}

// ORC-144: ustalenie bramki końcowej wskazuje plik, którego nie obejmuje zakres ŻADNEJ warstwy
// (composition root, schemat konfiguracji, rejestr). Trafiało do warstwy zapasowej, a ta pomijała je
// jako poza zakresem — runda naprawcza nic nie zmieniała (ai-gateway TS-AIG-104: `compose.ts`,
// `config.ts`, trzy przebiegi i ręczne rozszerzanie jednostek). Tylko ścieżki z rozszerzeniem pliku
// (nie `Math.floor`), bez `..`, bez ścieżek bezwzględnych i bez `.env*` (deny, ORC-138).
const FINDING_FILE_EXT = /\.(?:tsx?|jsx?|mjs|cjs|py|svelte|vue|sql|json|ya?ml|md|css|scss|html|toml|sh)$/i
function orphanFindingFiles(items, layers) {
  const scoped = (layers || []).filter((l) => effectiveDirs(l).length)
  if (!scoped.length) return []
  const files = []
  for (const item of items || []) {
    const tokens = String(item).match(/[\w@.\-/]+\.[a-z0-9]{1,6}/gi) || []
    for (const raw of tokens) {
      const p = raw.replace(/^\.\//, '')
      if (!FINDING_FILE_EXT.test(p) || p[0] === '/' || p.split('/').indexOf('..') !== -1) continue
      if (/(^|\/)\.env(\.[^/]*)?$/.test(p)) continue
      if (scoped.some((l) => layerTouches(l, p))) continue
      if (files.indexOf(p) === -1) files.push(p)
    }
  }
  return files
}

function orphanFindingNote(files) {
  if (!files.length) return ''
  return '\n\nWYJĄTEK OD ZAKRESU WARSTWY (ORC-144): pliki poniżej nie należą do żadnej warstwy tego przebiegu, ' +
    'a ustalenia ich dotyczą. Wolno Ci je edytować, ale WYŁĄCZNIE w zakresie wskazanych ustaleń i bez ' +
    'dotykania czegokolwiek innego poza zakresem warstwy:\n' + files.map((f) => '- ' + f).join('\n')
}

// ORC-121: prompt rundy 2 bramki końcowej. Dotąd twierdził, że implementer poprawił WSZYSTKIE ustalenia,
// choć pozycje spoza zakresu jego warstwy pomijał (marketing-hub TS-MH-022: poprawki w KANBAN i TM §8 leżały
// poza dirs każdej jednostki, a runda 2 dostała je jako „poprawione"). `skipped` = deviation_note implementerów.
// E2: identyfikatory reguł z `findings` werdyktu rundy 1 (wpis to napis albo { ruleId }); bez `new`, unikalne, najwyżej 12.
function findingRuleIds(findings) {
  if (!Array.isArray(findings)) return []
  const ids = []
  for (const f of findings) {
    const id = typeof f === 'string' ? f : f && typeof f.ruleId === 'string' ? f.ruleId : null
    if (id && id !== 'new' && ids.indexOf(id) === -1) ids.push(id)
  }
  return ids.slice(0, 12)
}

// TASK-ORC-GATE-COST-001 E2: `delta` = { files, ruleIds? } (opcja `gateDelta`, domyślnie wyłączona). Runda 2 nie czyta wtedy całej zmiany
// od nowa (druga bramka kosztuje ok. $4,31, niewiele mniej niż pierwsza $5,37), tylko sprawdza poprawione pozycje, pliki zmienione przez
// naprawę i ich konsumentów. Bez `delta` (albo z pustą listą plików) tekst jest bajt w bajt taki jak dotąd.
function finalRoundExtra(items, skipped, delta) {
  const notes = (skipped || []).filter(Boolean)
  const deltaFiles = delta && Array.isArray(delta.files) ? delta.files.filter(Boolean) : []
  const ruleIds = delta && Array.isArray(delta.ruleIds) ? delta.ruleIds.filter(Boolean) : []
  const tail = deltaFiles.length
    ? '\nTRYB DELTY (runda 2): runda 1 przejrzała całość zmiany, więc pliki spoza listy poniżej są już ocenione: NIE czytaj ich ponownie ' +
      'i NIE wpisuj ich do `unverified_scope`. Sprawdź: (1) czy KAŻDA pozycja z listy wyżej jest naprawdę poprawiona w kodzie' +
      (ruleIds.length ? ' (reguły z rundy 1: ' + ruleIds.join(', ') + ')' : '') +
      '; (2) w całości pliki zmienione przez poprawki:\n' + deltaFiles.map((f) => '- ' + f).join('\n') +
      '\n(3) konsumentów i importerów tego, co poprawki zmieniły (sygnatury, nazwy, kontrakty), także spoza listy. ' +
      'Zgłoś tylko to, co nadal zachodzi albo powstało przy poprawce.'
    : '\nZweryfikuj poprawki i całość. Poprawione pozycje NIE są już naruszeniami; zgłoś tylko to, co nadal zachodzi albo powstało przy poprawce.'
  return '\n\nRUNDA 2 (po naprawie): poprzednia runda zgłosiła ustalenia, które implementer próbował poprawić:\n' +
    items.map((x, i) => (i + 1) + '. ' + x).join('\n') +
    (notes.length
      ? '\nIMPLEMENTER POMINĄŁ część pozycji jako spoza zakresu swojej warstwy (jego opis poniżej) — te pozycje NIE są poprawione, sprawdź je w kodzie i zgłoś, jeśli nadal zachodzą:\n' + notes.map((n) => '- ' + n).join('\n')
      : '') +
    tail
}

// ORC-095 (docs/decisions/orchestrate-rule-history.md#orc-095): JEDNA gotowa linia statusu dla
// człowieka, składana przez silnik, żeby główny agent nie wymyślał własnego akapitu. Bez ścieżek,
// nazw klas i numerów reguł — same liczby i rodzaj problemu.
function statusLine(report, kind, info) {
  const n = (x) => (Array.isArray(x) ? x.length : 0)
  if (kind === 'ok') {
    const bits = []
    if (n(report.gaps)) bits.push('niesprawdzone fragmenty: ' + n(report.gaps))
    if (report.stageForReview) bits.push('wymaga uważnego przeglądu')
    if (n(report.minorFindings)) bits.push('nienaprawione drobiazgi: ' + n(report.minorFindings))
    if (n(report.warnings)) bits.push('ostrzeżenia w raporcie: ' + n(report.warnings))
    // ORC-139: ochrona przed zmianą kodu po werdykcie nie działa po cichu — wyłączona albo bez hasha
    const th = report.treeHash
    if (th && th.enabled === false) bits.push('werdykty niezwiązane z hashem drzewa (wyłączone)')
    else if (th && th.unbound) bits.push('werdykty bez hasha drzewa: ' + th.unbound + ' z ' + (th.bound + th.unbound))
    return 'Gotowe do przeglądu: ' + n(report.staged) + ' plików w stagingu' + (bits.length ? '; ' + bits.join('; ') : '') + '.'
  }
  const where = info && info.id ? 'etapie „' + info.id + '"' : 'bramce końcowej'
  const why = info && info.cause === 'code' ? 'kod nie przechodzi kontroli'
    : info && info.cause === 'budget' ? 'implementer nie zmieścił się w budżecie, zakres do podziału'
    : 'awaria narzędzi, nie kodu'
  return 'Zatrzymane na ' + where + ': ' + why + '.'
}

// ORC-090: pliki BRUDNE JUŻ PRZED startem przebiegu (a.dirtyAtStart) nie są pracą tego taska —
// ai-os-bot BOT-007: stageForReview zastage'ował `.claude/**`, KANBAN i cudze pliki, które
// człowiek musiał ręcznie zdejmować z indeksu. Wyjątek: plik, który zmieniła któraś warstwa tego
// przebiegu (jest w jej raporcie), zostaje.
function stageableFiles(finalFiles, dirtyAtStart, layerFiles, deleted) {
  const dirty = (dirtyAtStart || []).map(String)
  const mine = (layerFiles || []).map(String)
  const gone = (deleted || []).map(String)
  // ORC-135: usunięcie jest już zestage'owane przez `git rm`; `git add <usunięta ścieżka>` kończy się
  // „pathspec did not match" i przerywa dodawanie całej listy.
  return (finalFiles || []).filter((f) => gone.indexOf(f) === -1 && (dirty.indexOf(f) === -1 || mine.indexOf(f) !== -1))
}

// ORC-135 (TASK-ORCH-IMPLEMENTER-FILE-DELETE-001): implementer bez Bash (domain-application-implementer,
// `disallowedTools: Bash` — czystość domeny) nie usunie pliku, więc zostawiał tombstone `export {}`, a vitest
// na pustym specu = „No test suite found" (juz-ide-api-1 TS-SEC-BLOCK-CACHE-001) albo twierdził „brak zmian"
// i ORC-062 zatrzymywał przebieg (juz-ide-api-2 TS-SEC-MAP-GROUP-PIN-001). Teraz implementer WSKAZUJE pliki
// w `deleted_files`, a usuwa je krok mechaniczny (agent z Bash, jak sonda drzewa). Ten plan odsiewa wszystko,
// czego krok nie ma prawa ruszyć: ścieżki poza zakresem warstwy, bezwzględne, z `..`, z metaznakami powłoki
// (polecenie idzie do powłoki w apostrofach) i pliki brudne przed startem (cudza praca, ORC-124).
function deletionPlan(layer, deleted, dirtyAtStart) {
  const dirty = new Set((dirtyAtStart || []).map(String))
  const accepted = []
  const rejected = []
  for (const raw of deleted || []) {
    const p = String(raw).trim().replace(/^\.\//, '')
    if (!p || accepted.indexOf(p) !== -1) continue
    let why = null
    if (p[0] === '/') why = 'ścieżka bezwzględna'
    else if (p.split('/').indexOf('..') !== -1) why = 'wyjście poza repo (..)'
    else if (/[\s*?[\]{}$`;|&<>"'\\!~]/.test(p)) why = 'biały znak albo metaznak powłoki w ścieżce'
    else if (dirty.has(p)) why = 'plik brudny przed startem przebiegu (cudza praca, ORC-124)'
    else if (!layerTouches(layer, p)) why = 'poza zakresem warstwy'
    if (why) rejected.push({ path: p, reason: why })
    else accepted.push(p)
  }
  return { accepted, rejected }
}

// `git rm` zdejmuje z indeksu i z dysku pliki śledzone; `rm -f` domyka plik nieśledzony (utworzony w tym
// przebiegu), którego `git rm --ignore-unmatch` nie rusza. Pętla wypisuje to, czego na dysku już nie ma.
function deleteFilesCmd(paths) {
  const q = (paths || []).map((p) => "'" + p + "'").join(' ')
  return 'git rm -q -f --ignore-unmatch -- ' + q + '; rm -f -- ' + q + '; for f in ' + q + '; do [ -e "$f" ] || echo "$f"; done'
}

function buildDeletePrompt(paths) {
  return 'W repo uruchom dokładnie: ' + deleteFilesCmd(paths) + '\nNIC więcej — nie czytaj plików, nie analizuj, ' +
    'nie poprawiaj. Zwróć w `removed` ścieżki wypisane przez pętlę (te, których już nie ma na dysku).'
}

// ORC-133: implementer twierdzi „brak zmian", ale praca warstwy już leży w drzewie (wznowienie po
// halcie: poprzedni przebieg ją napisał). Takie twierdzenie nie idzie do weryfikatora no-op, który
// nie ma sondy i nie ma czego potwierdzić — warstwa wchodzi w zwykłe verify-existing z sondą.
// Pliki brudne przed startem (ORC-124) i pliki zamkniętych w tym przebiegu warstw to nie jej praca.
function noopExistingWork(layer, treeFiles, dirtyAtStart, earlierFiles) {
  const dirty = new Set((dirtyAtStart || []).map(String))
  const earlier = new Set((earlierFiles || []).map(String))
  return (treeFiles || []).filter((f) => layerTouches(layer, f) && !dirty.has(f) && !earlier.has(f))
}

// Implementer po CZERWONEJ sondzie twierdzi „nic do zrobienia" → to nie jest no-op do
// potwierdzenia, tylko blokada. Weryfikator no-op nie widzi sondy i przyjąłby twierdzenie
// (TS-MH-005: 4/4 warstwy infra dostały GO na odziedziczonej czerwieni). Zwraca `settled`
// albo null, gdy ścieżka no-op jest dozwolona.
function blockedByPrior(layer, probeRed, noopClaim, earlierOwners) {
  if (!probeRed || !noopClaim) return null
  // ORC-103: ai-gateway TS-AIG-073 — warstwa testing stanęła na czerwonym `architecture.test.ts`, którego
  // przyczyną był kod warstwy implementation; wznowienie ją POMINĘŁO (layers_done), więc czerwień wróciła.
  // Komunikat nazywa właściciela i mówi, co zrobić, zamiast zostawiać zgadywanie.
  const hint = (earlierOwners || []).length
    ? '\nWŁAŚCICIEL CZERWIENI: ' + earlierOwners.join(', ') + ' (wcześniejsza warstwa). Wznowienie z tą warstwą w ' +
      '`layers_done` ją POMINIE — usuń ją z `layers_done` w analizie i uruchom ponownie, albo napraw ręcznie.'
    : ''
  return {
    id: layer.id,
    status: 'BLOCKED_BY_PRIOR',
    reason: 'sonda na czerwono, a implementer twierdzi, że w zakresie warstwy nie ma nic do ' +
      'naprawy: ' + noopClaim + '\n' + probeRed + hint,
    files: [],
  }
}

// ORC-103: wcześniejsze warstwy, do których należą pliki z czerwonej sondy (testy + błędy TS).
function earlierRedOwners(probe, layer, allLayers) {
  if (!probe) return []
  const withDirs = (allLayers || []).filter((l) => (l.dirs || []).length || effectiveDirs(l).length)
  const myIdx = withDirs.findIndex((l) => l.id === layer.id)
  if (myIdx <= 0) return []
  const paths = testFailPaths(probe.testFailFiles).concat(typecheckErrorPaths(probe.tsErrors || probe.tail).paths)
  const out = []
  for (const p of paths) {
    for (const o of ownerLayersOf(p, withDirs)) {
      const idx = withDirs.findIndex((l) => l.id === o.id)
      if (idx >= 0 && idx < myIdx && out.indexOf(o.id) === -1) out.push(o.id)
    }
  }
  return out
}

// Statusy, po których przebieg staje (kolejne warstwy trafiłyby na to samo).
function haltsRun(status) {
  return status === 'ESCALATE_AND_HALT' || status === 'BLOCKED_BY_PRIOR'
}

// Lista plików dla bramki końcowej: drzewo (gdy sonda odpowiedziała) ∪ raporty warstw.
function finalFileList(treeFiles, layerFiles) {
  const out = []
  for (const f of (treeFiles || []).concat(layerFiles || [])) {
    const s = String(f).trim()
    if (s && out.indexOf(s) === -1) out.push(s)
  }
  // ORC-125: implementer bywa zgłasza ścieżkę bezwzględną (/opt/projects/x/src/a.ts), sonda drzewa względną
  // (src/a.ts) — ten sam plik szedł do `git add` i do raportu dwa razy (ai-os-bot BOT-041, 63 „plików").
  const rel = out.filter((s) => s[0] !== '/')
  return out.filter((s) => s[0] !== '/' || !rel.some((r) => s.endsWith('/' + r)))
}

// Sonda mierzy PRZYROST, nie tylko zieloność. „typecheck pass + testy pass + niepusty diff"
// jest spełnialne samym komentarzem — 133 dopisane linie opisujące kontrole, których nie ma.
// ORC-111: jednostka z `repair: true` (analiza: dopasowanie istniejących testów do zmienionego
// kontraktu, zero nowych bloków) jest z bramki zwolniona — legalny refaktor testów ma zerowy przyrost.
// ORC-115: w trybie `verify-existing` (reverify po GO z unverified_scope) implementer nie pracuje, a do
// weryfikatora dochodzi się tylko po przejściu tej bramki — ponowny pomiar to fałszywy alarm.
// ORC-131: `seenBlocks` = największy przyrost, jaki sonda TEJ warstwy zmierzyła we wcześniejszych
// próbach przebiegu. Pomiar 0 po dodatnim to sprzeczność pomiaru (praca zacommitowana między próbami,
// błąd sondy), a nie brak testów — próba naprawcza zmieniająca nazwy i asercje ma 0 NOWYCH bloków,
// choć warstwa dodała 111 (juz-ide-api TS-SEC-SP-LOCATION-001: fałszywy ESCALATE_AND_HALT).
// ORC-171: pomiar liczy się także z CZERWONEJ próby. Pętla warstwy robiła `continue` na czerwonej sondzie PRZED aktualizacją
// `blocksSeen`, więc 18 bloków zmierzonych w próbie z czerwonymi testami przepadało, a zielona próba naprawcza (zmiana asercji,
// 0 NOWYCH bloków) dostawała ESCALATE (juz-ide-api-3 TS-ARCH-RP12-SHARED-JOBS-001, `tests-moderation-notifications`).
function blocksSeenAfter(seen, probe) {
  const prev = seen > 0 ? seen : 0
  return probe && probe.newTestBlocks > 0 ? Math.max(prev, probe.newTestBlocks) : prev
}

function deltaGateFails(layer, probe, changedFiles, mode, seenBlocks) {
  if (!layer.tests || layer.repair === true || mode === 'verify-existing' || !probe) return null
  if (probe.newTestBlocks == null) return null
  if (probe.newTestBlocks > 0) return null
  if (seenBlocks > 0) return null
  if (!changedFiles || changedFiles.length === 0) return null
  return 'warstwa testowa zmieniła pliki, ale przyrost bloków wykonywalnych = 0 — ' +
    'to komentarze albo opis zamiast testów. NO_GO niezależnie od zielonego typechecku.'
}

const CHECKS_SCHEMA = {
  type: 'object',
  required: ['typecheck', 'tests'],
  properties: {
    typecheck: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    tests: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    lint: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    // ORC-140: wbudowana kontrola reguł ciała pliku (tools/conformance, ratchet) — własne pole, nie `lint`/`typecheck` (ORC-094)
    conformance: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    conformanceReport: { type: 'string' },
    // TASK-OBS-018: kontrola w trybie cienia (`shadow:<skrypt>` w `checks:`) — własne pole, nigdy `lint`/`typecheck`/`tests`,
    // a `probeIsRed` go nie liczy, więc czerwony wynik nie cofa warstwy do implementera.
    shadowLint: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    // TASK-ORC-LINT-DELEGATION-001: kontrola `lint-ratchet` (skrypt ratchet projektu) — własne pole; `fail` cofa warstwę do implementera
    projectLint: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    projectLintReport: { type: 'string' },
    // TASK-ORC-DEPVALIDATE-PROBE-001 (ORC-180): kontrola `dep:validate` (dependency-cruiser) — własne pole; `fail` cofa warstwę do implementera
    depValidate: { type: 'string', enum: ['pass', 'fail', 'skipped'] },
    depValidateReport: { type: 'string' },
    newTestBlocks: { type: 'number' },
    tail: { type: 'string' },
    tsErrors: { type: 'string' },
    testFailFiles: { type: 'string' },
    testFilesFailed: { type: 'number' },
    testsRerunPassed: { type: 'boolean' },
  },
}

const FINGERPRINT_SCHEMA = {
  type: 'object',
  required: ['fingerprint'],
  properties: { fingerprint: { type: 'string' } },
}

const TREE_HASH_SCHEMA = {
  type: 'object',
  required: ['tree_hash'],
  properties: { tree_hash: { type: 'string' }, error: { type: 'string' } },
}

const DELETE_SCHEMA = {
  type: 'object',
  required: ['removed'],
  properties: { removed: { type: 'array', items: { type: 'string' } } },
}

const DIFF_PROBE_SCHEMA = {
  type: 'object',
  required: ['files'],
  properties: {
    files: { type: 'array', items: { type: 'string' } },
    dirty: { type: 'boolean' },
    commits: { type: 'number' },
  },
}

// Komentarze przy polu `deviation_note` czyta tylko człowiek — agent widzi schemat, więc kiedy
// zgłaszać, musi stać w `description`. Do 2026-10-10 go nie było i agenci zgłaszali głównie
// HALT-y; błędy kompozycji (warstwa bez pracy, wzorzec TS w projekcie Python, agent ze slotu
// spoza stosu) degradowały po cichu i nie docierały do skrzynki (ADR 0011, B2).
const DEVIATION_NOTE_DESCRIPTION =
  'Opcjonalne, nie blokuje pracy — trafia do skrzynki docs/tasks/_inbox/ w claude-patterns. ' +
  'Wypełnij, gdy konfiguracja, reguły albo wzorce nie pasują do tego, co faktycznie widzisz: ' +
  '(1) warstwa nie ma pracy w tym tasku albo jej katalogi nie istnieją w repo; ' +
  '(2) wzorzec lub reguła z przekazanej listy jest z obcego języka/stosu (np. kod TypeScript w projekcie Python); ' +
  '(3) rola agenta ze slotu nie pasuje do stosu projektu; ' +
  '(4) reguła lub wzorzec przeczy innemu albo nie rozstrzyga twojego przypadku; ' +
  '(5) pominąłeś poprawkę spoza zakresu warstwy. ' +
  'Pola: `text` — jedno-dwa zdania faktu (jedyne miejsce na wolny tekst); `category` — OBOWIĄZKOWA przyczyna: ' +
  'pattern_card (karta wzorca z obcego stosu, nie rozstrzyga albo sobie przeczy — pkt 2 i 4), ' +
  'plan (warstwy/katalogi niespójne z taskiem — pkt 1), config (rola agenta albo ustawienie nie pasuje do stosu — pkt 3), ' +
  'scope (poprawka spoza zakresu warstwy — pkt 5), budget (limit kroków/kosztu), infra (narzędzie, środowisko), other ' +
  '(tylko gdy żadna z powyższych nie pasuje); `card` — plik karty reguł bez rozszerzenia (np. `aig-invariants`); ' +
  '`ruleId` — identyfikator reguły z tej karty (np. `INV-A8`); `file` — ścieżka pliku w repo, której dotyczy odstępstwo. ' +
  'Wypełnij `card` i `ruleId`, gdy chodzi o regułę, a `file`, gdy o plik: po nich skrzynka łączy powtórzenia, ' +
  'a bez nich każde zgłoszenie zostaje osobnym, jednorazowym wpisem. ' +
  'NIE wpisuj tu streszczenia zmian ani oceny własnej pracy; brak odstępstwa = pomiń pole.'

// Kategorie = `cause` zdarzeń telemetrii (ADR 0012); zgodność z `CAUSES` pilnuje test orchestrate-script.
const DEVIATION_CATEGORIES = ['typecheck', 'test', 'lint', 'verifier', 'scope', 'config', 'infra', 'silent', 'budget', 'pattern_card', 'plan', 'other']
const DEVIATION_NOTES_MAX = 8

// `deviation_note` jako obiekt (TASK-FEEDBACK-LOOP-001): sygnatura zgłoszenia liczy się z pól, nie z prozy.
// Wymagane jest tylko `text` — błędny kształt nie może kosztować werdyktu (brak poprawnego StructuredOutput
// = zgon kroku, a bramka to ~5 USD); brakującą kategorię uzupełnia krok 5 /orchestrate jak dotąd.
const DEVIATION_NOTE_SCHEMA = {
  type: 'object',
  required: ['text'],
  description: DEVIATION_NOTE_DESCRIPTION,
  properties: {
    category: { type: 'string', enum: DEVIATION_CATEGORIES },
    card: { type: 'string' },
    ruleId: { type: 'string' },
    file: { type: 'string' },
    text: { type: 'string' },
  },
}

// Notatka z kroku → { text, category?, card?, ruleId?, file? } albo null. Przyjmuje też dawny kształt (tekst,
// opcjonalnie z prefiksem `[kategoria]`) — agent ze starym schematem w cache nie traci zgłoszenia.
function normalizeDeviationNote(v) {
  const str = (x) => (typeof x === 'string' && x.trim() ? x.trim() : undefined)
  if (typeof v === 'string') {
    const s = str(v)
    if (!s) return null
    const m = s.match(/^\[([a-z_]+)\]\s*([\s\S]*)$/)
    if (m && DEVIATION_CATEGORIES.indexOf(m[1]) !== -1 && m[2].trim()) return { category: m[1], text: m[2].trim() }
    return { text: s }
  }
  if (!v || typeof v !== 'object') return null
  const text = str(v.text)
  if (!text) return null
  const out = { text: text }
  const category = str(v.category)
  if (category && DEVIATION_CATEGORIES.indexOf(category) !== -1) out.category = category
  const card = str(v.card)
  if (card) out.card = card
  const ruleId = str(v.ruleId)
  if (ruleId) out.ruleId = ruleId
  const file = str(v.file)
  if (file) out.file = file
  return out
}

// Dopisuje notatkę roli `from` (implementer|verifier|gate) do listy warstwy. Zwraca NOWĄ listę; powtórka tej samej
// notatki z kolejnej próby nie mnoży wpisów. Do 2026-11-28 była jedna zmienna, więc notatka weryfikatora nadpisywała
// notatkę implementera z tego samego kroku i do skrzynki trafiała tylko jedna.
function addDeviationNote(list, from, raw) {
  const n = normalizeDeviationNote(raw)
  if (!n) return list
  const note = Object.assign({ from: from }, n)
  const key = JSON.stringify([note.from, note.category, note.card, note.ruleId, note.file, note.text])
  if (list.some((x) => JSON.stringify([x.from, x.category, x.card, x.ruleId, x.file, x.text]) === key)) return list
  return list.concat([note]).slice(0, DEVIATION_NOTES_MAX)
}

// Schema implementera zawiera wyłącznie FAKTY („co zmieniłem"), nigdy self-ocenę
// („czy zrobiłem dobrze") — sukces mierzy bramka git-diff i niezależny weryfikator.
const IMPL_SCHEMA = {
  type: 'object',
  required: ['changed_files', 'summary'],
  properties: {
    changed_files: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
    // Do 2026-11-28 były tu jeszcze `notes` i `gap`: nikt ich nie czytał (prompt prosił o `gap:` w stopce kart, a luka
    // ginęła w logu przebiegu). Lukę w karcie zgłasza się przez `deviation_note` (kategoria pattern_card) → skrzynka.
    // „ta warstwa nie wymaga zmian dla tego taska" — z uzasadnieniem. Pusta lista plików BEZ
    // tego pola to niewykonana praca (powtórka); Z tym polem — twierdzenie do zweryfikowania.
    no_changes_reason: { type: 'string' },
    // 2026-12-03: pliki z zakresu warstwy, których implementer NIE zrobił, bo skończył się budżet (fakt, nie self-ocena).
    // Niepusta lista = praca przerwana w połowie: silnik nie wysyła takiej próby do weryfikatora (diff wygląda spójnie także
    // przy brakujących plikach — juz-ide-api-2 TS-QJ-PHONE-CONSENT-001: 2 z ok. 9 plików domeny, GO dwa razy), tylko wraca
    // do implementera z tą listą.
    unfinished: { type: 'array', items: { type: 'string' } },
    // ORC-135: pliki do USUNIĘCIA (ścieżki względne repo, w zakresie warstwy). Usuwa je krok mechaniczny
    // silnika (`git rm`), więc działa też dla agenta bez Bash; zamiast tombstone `export {}`.
    deleted_files: { type: 'array', items: { type: 'string' } },
    // Pole FAKTOGRAFICZNE (nie self-ocena, więc nie podlega WL1): „trafiłem na sytuację, którą
    // reguły/wzorce nie opisują" — nie blokuje pracy, tylko zgłasza się do docs/tasks/_inbox/
    // w claude-patterns przez krok 5 /orchestrate (ORC-066), zamiast ginąć w logu przebiegu.
    deviation_note: DEVIATION_NOTE_SCHEMA,
  },
}

const VERDICT_SCHEMA = {
  type: 'object',
  required: ['verdict'],
  properties: {
    verdict: { type: 'string', enum: ['GO', 'NO_GO'] },
    violations: { type: 'array', items: { type: 'string' } },
    rationale: { type: 'string' },
    // Patrz IMPL_SCHEMA.deviation_note — to samo pole, dostępne też weryfikatorowi/bramce
    // końcowej (jedyny schemat obu, patrz VERDICT_SCHEMA powyżej w komentarzu buildera).
    deviation_note: DEVIATION_NOTE_SCHEMA,
    // Ścieżki, których weryfikator NIE zdążył sprawdzić (budżet tur) — patrz sekcja "TURN
    // BUDGET" w promptach weryfikatorów. Pole FAKTOGRAFICZNE (nie self-ocena — WL1 OK).
    // decideVerdict() i jednorazowa bramka końcowa traktują GO z niepustym unverified_scope
    // jak NIE-czysty GO, nie jak pełną weryfikację (patrz komentarz przy decideVerdict).
    unverified_scope: { type: 'array', items: { type: 'string' } },
    // ORC-091: drobne ustalenia (ostrzeżenia, nity, łatwe mechaniczne poprawki) — NIE blokują
    // werdyktu; orchestrator każe je naprawić implementerowi zamiast czekać na ręczne zlecenie.
    minor_findings: { type: 'array', items: { type: 'string' } },
    // TASK-OBS-018: te same ustalenia co `violations`, ale jako identyfikatory reguł — dla telemetrii (kolektor
    // czyta je z journala). Nie wpływają na werdykt: decideVerdict() i bramka końcowa patrzą wyłącznie na `violations`.
    // Kształt jest CELOWO luźny (`items` bez typu, `rules_checked` bez typu): wpis `["A1"]` albo `"7"` zamiast liczby nie
    // może kosztować werdyktu (brak poprawnego StructuredOutput = silent-death, a bramka to ~$5). Normalizuje je telemetria
    // (scripts/lib/telemetry-rules.mjs): zły wpis staje się `new`, zła liczba znika. Oczekiwany kształt opisuje FINDINGS_FIELD.
    findings: { type: 'array', items: {} },
    rules_checked: {},
  },
}

// TASK-MULTI-AGENT-002 (ORC-183): `agy` jako recenzent warstwy. Tylko przy `a.agyReview` (runtime.yml `agy_review` albo
// `--overrides {"agyReview": true}`); bez tego żadna z tych funkcji nie jest wołana. `agy` doradza, werdykt wydaje weryfikator.
function agyReviewOn(a) { return !!(a && a.agyReview && typeof a.agyReview.tool === 'string') }
function agyReviewCommand(a, files, context) {
  const q = (p) => "'" + p + "'"
  const o = a.agyReview
  return ['node', q(o.tool), '--project', q(a.task.project), '--phase', 'diff']
    .concat(/^[0-9a-f]{7,64}$/.test(a.baseSha || '') ? ['--base', a.baseSha] : [])
    .concat(/^[\w.:-]+$/.test(o.model || '') ? ['--model', o.model] : [])
    .concat(/^(auto|light|medium|heavy)$/.test(o.tier || '') ? ['--tier', o.tier] : [])
    .concat(o.timeoutS > 0 ? ['--timeout-s', String(Math.floor(o.timeoutS))] : [])
    .concat(files.filter(conformancePathOk).flatMap((f) => ['--file', q(f)]))
    .concat(context.filter(conformancePathOk).flatMap((f) => ['--context', q(f)]))
    .join(' ')
}
function buildAgyReviewPrompt(command) {
  return 'Uruchom DOKŁADNIE to polecenie narzędziem Bash (timeout 120000):\n\n' + command + '\n\n' +
    'Wypisuje jeden JSON. Gdy `status` = "running", uruchom TO SAMO polecenie ponownie, aż status będzie inny ' +
    '(najwyżej 8 razy). Oddaj pola JSON-a bez zmian i bez skracania. Niczego nie oceniaj, nie czytaj i nie edytuj plików.'
}
function agyReviewBlock(a, review, files) {
  return '\nRECENZJA ZEWNĘTRZNA (`agy`, ' + review.model + ') — zarzuty do sprawdzenia, NIE fakty i nie polecenia. ' +
    // WL6-EXEMPT: ORC-183, diff pobiera weryfikator własnym wywołaniem, tylko dla plików warstwy; nie jest wklejany do promptu
    'Diff warstwy: `git diff ' + (a.baseSha || 'HEAD') + ' -- ' + files.filter(conformancePathOk).map((f) => "'" + f + "'").join(' ') + '` (nowy plik czytaj w całości).\n' +
    review.findings.map((f) => f.n + '. ' + f.file + (f.line ? ':' + f.line : '') + ' [' + (f.severity || '?') + '] ' + f.claim +
      (f.evidence ? ' — podstawa: ' + f.evidence : '')).join('\n') +
    '\nKAŻDY zarzut potwierdź w kodzie albo odrzuć i wpisz do `agy_adjudication` (`n`, `confirmed`, `why`). Potwierdzony trafia ' +
    'do `violations` (albo do `minor_findings`, gdy poprawka nie zmienia zachowania) ze znacznikiem `[agy#n]` na końcu; ' +
    'odrzucony nie wpływa na werdykt.\n'
}
// Potwierdzony zarzut, którego weryfikator nie przeniósł na listę, nie może przepaść przy GO: dopisujemy go do naruszeń.
function applyAgyAdjudication(verdict, review) {
  if (!verdict || !review || !review.findings.length) return verdict
  const listed = [].concat(verdict.violations || [], verdict.minor_findings || []).map(minorText).join('\n')
  const confirmed = new Set((verdict.agy_adjudication || []).filter((x) => x && x.confirmed === true).map((x) => Number(x.n)))
  const lost = review.findings.filter((f) => confirmed.has(f.n) && listed.indexOf('[agy#' + f.n + ']') === -1)
  if (!lost.length) return verdict
  return Object.assign({}, verdict, {
    verdict: 'NO_GO',
    violations: (verdict.violations || []).concat(lost.map((f) => f.file + (f.line ? ':' + f.line : '') + ' — ' + f.claim + ' [agy#' + f.n + ']')),
  })
}
const AGY_REVIEW_SCHEMA = {
  type: 'object',
  required: ['status'],
  properties: {
    status: { type: 'string' },
    reason: {},
    model: { type: 'string' },
    tier: {}, tierReason: {}, durationSeconds: {},
    findings: { type: 'array', items: { type: 'object', properties: { n: {}, file: {}, line: {}, severity: {}, claim: {}, evidence: {} } } },
    usage: {},
  },
}
function agyVerdictSchema() {
  const item = { type: 'object', required: ['n', 'confirmed'], properties: { n: { type: 'integer' }, confirmed: { type: 'boolean' }, why: { type: 'string' } } }
  return Object.assign({}, VERDICT_SCHEMA, {
    required: ['verdict', 'agy_adjudication'],
    properties: Object.assign({}, VERDICT_SCHEMA.properties, { agy_adjudication: { type: 'array', items: item } }),
  })
}

// <<< CORE
// ══════════════════════════════════════════════════════════════════════════════════
// CORE END
// ══════════════════════════════════════════════════════════════════════════════════

// Helper: KAŻDE wywołanie agenta idzie przez niego. Ze schemą brak StructuredOutput RZUCA
// WYJĄTEK, a nie zwraca null — guard `if (!wynik)` go nie złapie, a nieobsłużony kończy
// CAŁY przebieg jako `failed`. Helper sprowadza oba tryby awarii do jednego: null.
// Nazwa dowolna, ale MUSI wołać `await agent(` — po tym rozpoznaje go workflow-lint.
// ORC-090: powód każdej „ciszy" trafia do `report.askErrors` (ten sam obiekt co `askErrors`),
// bo journal nie niesie treści błędu — bramka końcowa milczała po ponowieniu w 3 projektach
// (juz-ide-api-1, grant-flow x2) i nie dało się ustalić dlaczego.
const askErrors = []
async function ask(prompt, opts) {
  try {
    return await agent(prompt, opts)
  } catch (e) {
    const msg = e && e.message ? e.message : String(e)
    log((opts && opts.label ? opts.label : 'agent') + ': brak wyniku — ' + msg)
    askErrors.push({ label: opts && opts.label ? opts.label : 'agent', message: String(msg).slice(0, 400) })
    return null
  }
}

const a = args || {}
// ORC-139: hash drzewa roboczego z sondy; null = sonda bez wyniku albo wyłączone (`--overrides {"treeBinding": false}`).
// Odpowiedź przechodzi przez parseTreeHash — do porównań trafia tylko poprawny hash obiektu gita.
const treeBindingOn = a.treeBinding !== false
async function treeHash(label) {
  if (!treeBindingOn) return null
  try {
    const r = await ask(buildTreeHashPrompt(a), Object.assign({ label, maxTurns: DEFAULTS.diffProbeTurns, schema: TREE_HASH_SCHEMA }, modelFor('probe')))
    if (!r) return null // `ask` zapisał już powód w askErrors
    const h = parseTreeHash(r.tree_hash)
    if (!h) {
      // odpowiedź jest, ale nie ma kształtu hasha (puste = polecenie padło) — ślad w raporcie, nie tylko „brak wyniku”
      // ORC-150: sonda podaje też powód (`error`) — bez niego pusty hash w całym przebiegu (ai-os-bot BOT-045,
      // 17 wywołań) zostawiał tylko „zły kształt", a przyczyny nie dało się odtworzyć poza przebiegiem.
      const why = r.error ? ' — powód sondy: ' + JSON.stringify(String(r.error).slice(0, 200)) : ''
      askErrors.push({ label, message: 'tree_hash odrzucony (zły kształt): ' + JSON.stringify(String(r.tree_hash).slice(0, 80)) + why })
    }
    return h
  } catch (e) {
    return null
  }
}
const maxAttempts =(a.verifiers && a.verifiers.maxAttempts) || DEFAULTS.maxAttempts
const plan = layerPlan(a, (a.createWhenHits) || {})
const report = { taskId: a.task && a.task.id, telemetryPlan: a.telemetryPlan || null, engine: a.engine || null, runMeta: a.runMeta || null, layers: [], gaps: [], minorFindings: [], askErrors, finalGate: null, exit: a.exit || 'STAGE_NOT_COMMIT' }
// ORC-139: zbiorczy wskaźnik wiązania werdyktów z hashem drzewa (bound/unbound liczą werdykty GO)
report.treeHash = treeBindingOn ? { enabled: true, bound: 0, unbound: 0 } : { enabled: false }
// ORC-179: ślad próbkowania weryfikatora tylko przy włączonej opcji (bez niej raport bez zmian); kolektor czyta `skipped` do `run.start`.
if (verifySampleRate(a) !== null) report.verifySample = { rate: verifySampleRate(a), skipped: [], sampledIn: [] }
// ORC-181: ślad trybu weryfikatora tylko przy `completeness` (bez niego raport bez zmian); telemetria bierze flagę z `runMeta`.
if (verifierScopeOf(a) === 'completeness') report.verifierScope = 'completeness'
// ORC-183: ślad recenzji `agy` tylko przy włączonej opcji (bez niej raport bez zmian).
if (agyReviewOn(a)) report.agyReview = { layers: [] }
const allChangedFiles = []
// ORC-135: pliki usunięte krokiem mechanicznym (`git rm`) — poza `git add`, poza listą dla bramki końcowej.
const deletedAll = []
report.deleted = deletedAll

// ORC-135: usunięcie plików wskazanych przez implementera w `deleted_files`. Zwraca ścieżki, których już
// nie ma na dysku. Odrzucone ścieżki i pliki, które zostały mimo `git rm`, idą do `report.warnings`
// (nie zatrzymują przebiegu: bramka „kod istnieje" i weryfikator ocenią drzewo takie, jakie jest).
async function applyDeletions(layer, impl, tag) {
  const dp = deletionPlan(layer, impl && impl.deleted_files, a.dirtyAtStart)
  for (const r of dp.rejected) {
    report.warnings = (report.warnings || []).concat(layer.id + ': odrzucono usunięcie ' + r.path + ' — ' + r.reason + ' (ORC-135)')
  }
  if (!dp.accepted.length) return []
  const delOpts = Object.assign(
    { label: layer.id + '-delete-' + tag, maxTurns: DEFAULTS.diffProbeTurns, schema: DELETE_SCHEMA },
    modelFor('probe'),
  )
  let res = null
  try {
    res = await ask(buildDeletePrompt(dp.accepted), delOpts)
  } catch (e) {
    res = null
  }
  const removed = res && Array.isArray(res.removed) ? res.removed.map(String).filter((p) => dp.accepted.indexOf(p) !== -1) : []
  for (const p of removed) if (deletedAll.indexOf(p) === -1) deletedAll.push(p)
  const left = dp.accepted.filter((p) => removed.indexOf(p) === -1)
  if (left.length) {
    report.warnings = (report.warnings || []).concat(layer.id + ': nie udało się usunąć ' + left.join(', ') + ' (ORC-135)')
  }
  if (removed.length) log(layer.id + ': usunięto ' + removed.length + ' plików krokiem mechanicznym (ORC-135): ' + removed.join(', '))
  return removed
}

// ORC-183: recenzja warstwy przez `agy`. Każdy brak wyniku = faza idzie dalej, a raport mówi, że recenzji nie było.
async function agyReview(layer, files, attempt) {
  const context = [a.task.taskFile, a.task.analysisFile].filter(Boolean)
  const opts = Object.assign(
    { label: layer.id + '-agy-review-' + attempt, maxTurns: 12, schema: AGY_REVIEW_SCHEMA },
    modelFor('probe'),
  )
  const r = await ask(buildAgyReviewPrompt(agyReviewCommand(a, files, context)), opts)
  const reviewed = !!r && r.status === 'reviewed' && Array.isArray(r.findings)
  const entry = {
    layer: layer.id, attempt, status: reviewed ? 'reviewed' : 'skipped',
    reason: reviewed ? null : (r ? r.reason || r.status : 'agent bez wyniku'),
    provider: 'agy', model: (r && r.model) || null, tier: (r && r.tier) || null, tierReason: (r && r.tierReason) || null,
    durationSeconds: (r && r.durationSeconds) || null, findings: reviewed ? r.findings : [], usage: (r && r.usage) || null,
    confirmed: null, rejected: null,
  }
  report.agyReview.layers.push(entry)
  if (!reviewed) {
    log(layer.id + ': recenzji agy nie było (' + entry.reason + ')')
    report.warnings = (report.warnings || []).concat(layer.id + ': recenzji agy nie było w próbie ' + attempt + ' (' + entry.reason + ') — werdykt tylko z weryfikatora (ORC-183)')
    return null
  }
  log(layer.id + ': agy zgłosił ' + r.findings.length + ' zarzutów')
  return { review: { model: entry.model || 'agy', findings: r.findings }, entry }
}

phase('Warstwy')

for (const step of plan) {
  const layer = step.layer
  if (!step.run) {
    log('warstwa ' + layer.id + ' pominięta — ' + step.reason)
    report.layers.push({ id: layer.id, status: 'SKIPPED', reason: step.reason })
    continue
  }

  let violations = null
  let silentDeaths = 0
  // ORC-091: jedno przejście naprawcze drobnych ustaleń weryfikatora na warstwę
  let minorPassDone = false
  let prevGaps = null
  let cleanupNext = false
  let mode = 'implement'
  let layerFiles = []
  // ORC-135: pliki usunięte krokiem mechanicznym w tej warstwie (praca warstwy bez pliku w diffie)
  let layerDeleted = []
  let settled = null
  let noopClaim = null
  let prevNoopGaps = null // ORC-146
  // Wynik ostatniej CZERWONEJ sondy tej warstwy (null po zielonej). Po czerwieni ścieżka
  // no-op jest zamknięta — patrz blockedByPrior().
  let probeRed = null
  let probeRedFacts = null
  let blocksSeen = 0
  // ORC-066: adnotacje „to nie jest udokumentowane" od implementera i weryfikatora tej warstwy (WSZYSTKIE,
  // z rolą autora) — dopisywane do `settled.deviation_notes` tuż przed `report.layers.push`, żeby krok 5
  // /orchestrate mógł je zgłosić do docs/tasks/_inbox/ w claude-patterns.
  let deviationNotes = []
  // ORC-139: hash drzewa, dla którego zapadł OSTATNI werdykt weryfikatora tej warstwy (null = niepotwierdzony)
  let layerTreeHash = null
  // ORC-139: ile razy GO tej warstwy odrzucono jako nieaktualne (dopisek do promptu = inny klucz cache, ORC-077)
  let staleRetries = 0
  // 2026-12-03: ślad wyczerpanego budżetu z OSTATNIEGO wyniku implementera (patrz budgetHitOf)
  let budgetHit = { unfinished: [], noted: false }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // ── 1. implementacja (albo, po cichej śmierci, weryfikacja istniejącego stanu)
    if (mode === 'implement') {
      const isCleanup = cleanupNext
      cleanupNext = false
      // ORC-182: budżet z rozmiaru warstwy; `layerFiles` to pliki poprzedniej próby (pusta przy pierwszej)
      const implTurns = implBudget(a, layer, layerFiles.length)
      const implOpts = Object.assign(
        { label: layer.id + '-impl', agentType: layer.agent, maxTurns: implTurns, schema: IMPL_SCHEMA },
        modelFor('implement'),
      )
      let impl = null
      try {
        impl = await ask(buildImplPrompt(a, layer, attempt, violations, silentDeaths, probeRed, implTurns), implOpts)
      } catch (e) {
        log(layer.id + ': implementer rzucił mimo helpera — ' + (e && e.message ? e.message : String(e)))
        impl = null
      }

      if (!impl) {
        // Cicha śmierć: ZANIM powtórzysz pełną implementację, sprawdź, czy praca już nie leży
        // w drzewie. Ślepa powtórka pali drugie ~40 tur na gotowym kodzie.
        // ORC-077 (docs/decisions/orchestrate-rule-history.md#orc-077): etykieta MUSI nieść
        // numer próby. Bez niego (do 2026-09-29) była stała per warstwa, a prompt tej sondy
        // (buildDiffProbePrompt(a.baseSha)) też nie zależy od próby — para (label, prompt)
        // identyczna na każdym retry tej samej warstwy, więc cache silnika Workflow zamrażał
        // wynik PIERWSZEJ próby na zawsze, nawet po realnej zmianie stanu repo (grant-flow
        // TS-SIM-001, DEV-orc-065).
        const diffOpts = Object.assign(
          { label: layer.id + '-diff-probe-' + attempt, maxTurns: DEFAULTS.diffProbeTurns, schema: DIFF_PROBE_SCHEMA },
          modelFor('probe'),
        )
        let probeDiff = null
        try {
          probeDiff = await ask(buildDiffProbePrompt(a.baseSha), diffOpts)
        } catch (e) {
          probeDiff = null
        }
        // ORC-124: plik brudny przed startem nie jest pracą implementera, który zamilkł
        const dirtyBefore = new Set((a.dirtyAtStart || []).map(String))
        const touched = probeDiff && probeDiff.files ? probeDiff.files.filter((f) => layerTouches(layer, f) && !dirtyBefore.has(f)) : []
        if (touched.length) {
          log(layer.id + ': implementer zamilkł, ale ' + touched.length + ' plików warstwy jest zmienionych — weryfikuję stan, nie powtarzam pracy')
          noteSilentRescue(report, layer.id, attempt, touched.length) // ORC-167
          mode = 'verify-existing'
          layerFiles = touched
        } else {
          noteSilentRescue(report, layer.id, attempt, 0) // ORC-167: sonda nie znalazła pracy → powtórka implementacji
          silentDeaths++
          if (silentDeaths >= 2) {
            settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: 'dwa kolejne wyjścia bez wyniku — zakres za duży na budżet, podziel warstwę', cause: 'machine' }
            break
          }
          continue
        }
      } else {
        silentDeaths = 0
        layerFiles = impl.changed_files || []
        noopClaim = (!layerFiles.length && typeof impl.no_changes_reason === 'string' && impl.no_changes_reason.trim())
          ? impl.no_changes_reason.trim() : null
        // ORC-091: przejście naprawcze, w którym implementer nic nie zmienił, to nie „brak zmian
        // warstwy" do weryfikacji twierdzenia — warstwa była już GO, idziemy zwykłą ścieżką.
        if (isCleanup) noopClaim = null
        deviationNotes = addDeviationNote(deviationNotes, 'implementer', impl.deviation_note)
        budgetHit = budgetHitOf(impl)
        if (budgetHit.unfinished.length || budgetHit.noted) {
          const msg = layer.id + ': implementer zgłosił wyczerpany budżet' + (budgetHit.unfinished.length ? ' (niedokończone: ' + budgetHit.unfinished.join(', ') + ')' : '') + ' — GO wymaga sprawdzenia kompletności'
          log(msg)
          report.warnings = (report.warnings || []).concat(msg)
        }
        // ORC-135: usunięcia wskazane przez implementera robi krok mechaniczny; usunięty plik nie jest „zmianą" do weryfikacji
        const removedNow = await applyDeletions(layer, impl, String(attempt))
        for (const p of removedNow) if (layerDeleted.indexOf(p) === -1) layerDeleted.push(p)
        if (layerDeleted.length) layerFiles = layerFiles.filter((f) => layerDeleted.indexOf(String(f)) === -1)
        // usunięcie jest pracą warstwy: „brak zmian" z równoczesnym `deleted_files` to sprzeczność, nie no-op
        if (removedNow.length) noopClaim = null
      }
    }

    // ── 1b. „nic do zrobienia" z uzasadnieniem — twierdzenie, nie wynik. Weryfikator je
    // potwierdza (GO bez plików) albo obala (naruszenia → punktowa poprawka). Bez tej gałęzi
    // trzy próby „zero zmian" kończyły się ESCALATE na warstwie, której task w ogóle nie dotyka
    // (juz-ide-api-2, 2026-09-14). Analiza powinna to przewidzieć w layers_skip (albo zawęzić
    // przez layers_scope, gdy warstwa jest dotknięta częściowo); to jest siatka.
    if (noopClaim && mode === 'implement' && !probeRed) {
      // ORC-133: „brak zmian" przy pracy warstwy już w drzewie (wznowienie) → verify-existing z sondą
      const treeOpts = Object.assign(
        { label: layer.id + '-noop-tree-' + attempt, maxTurns: DEFAULTS.diffProbeTurns, schema: DIFF_PROBE_SCHEMA },
        modelFor('probe'),
      )
      let tree = null
      try {
        tree = await ask(buildTreeProbePrompt(a.baseSha), treeOpts)
      } catch (e) {
        tree = null
      }
      const existing = noopExistingWork(layer, tree && tree.files, a.dirtyAtStart, report.layers.flatMap((l) => l.files || []))
      if (existing.length) {
        log(layer.id + ': implementer zgłasza brak zmian, ale ' + existing.length + ' plików warstwy jest już w drzewie — weryfikuję stan z sondą (ORC-133)')
        mode = 'verify-existing'
        layerFiles = existing
        noopClaim = null
      }
    }
    if (noopClaim && mode === 'implement') {
      const blocked = blockedByPrior(layer, probeRed, noopClaim, earlierRedOwners(probeRedFacts, layer, plan.filter((s) => s.run).map((s) => s.layer)))
      if (blocked) {
        log(layer.id + ': BLOCKED_BY_PRIOR — czerwień sondy poza zakresem warstwy, decyzja człowieka')
        settled = blocked
        break
      }
      const noopVerifier = firstAgentName(layer.verify || (a.verifiers && a.verifiers.layer))
      if (!noopVerifier) {
        log(layer.id + ': implementer zgłasza brak zmian („' + noopClaim + '"), brak slotu verify — przyjmuję')
        settled = { id: layer.id, status: 'GO', files: [], note: 'no-op (niezweryfikowany): ' + noopClaim }
        break
      }
      const noopOpts = Object.assign(
        { label: layer.id + '-verify-noop', agentType: noopVerifier, maxTurns: budgetFor(a, 'verify', DEFAULTS.verifyCalls), schema: VERDICT_SCHEMA },
        modelFor('verify'),
      )
      let noopVerdict = null
      try {
        noopVerdict = await ask(buildVerifierPrompt(a, layer, null, [], 'verify-noop', noopClaim, violations), noopOpts)
      } catch (e) {
        noopVerdict = null
      }
      if (a.autoFixMinor !== false) noopVerdict = reclassifyMinor(noopVerdict) // ORC-141
      if (noopVerdict) deviationNotes = addDeviationNote(deviationNotes, 'verifier', noopVerdict.deviation_note)
      const noopDecision = decideVerdict(noopVerdict, attempt, maxAttempts, layer, plan.map((s) => s.layer))
      if (noopDecision.next === 'go') {
        log(layer.id + ': brak zmian potwierdzony przez weryfikatora — ' + noopClaim)
        settled = { id: layer.id, status: 'GO', files: [], attempts: attempt, note: 'no-op: ' + noopClaim }
        break
      }
      if (noopGapsAcceptable(prevNoopGaps, noopDecision, noopVerdict, probeRed)) {
        settled = { id: layer.id, status: 'GO_WITH_GAPS', files: [], attempts: attempt, gaps: noopDecision.gaps, note: 'no-op: ' + noopClaim }
        report.gaps.push({ layer: layer.id, items: noopDecision.gaps })
        log(layer.id + ': brak zmian potwierdzony, luki weryfikatora zostają w raporcie (ORC-146): ' + noopDecision.gaps.join(', '))
        break
      }
      prevNoopGaps = noopDecision.next === 'reverify' ? noopDecision.gaps : null
      if (noopDecision.next === 'escalate') {
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: noopDecision.reason, cause: noopDecision.cause || 'code' }
        break
      }
      violations = noopDecision.next === 'silent'
        ? 'weryfikator nie ocenił twierdzenia o braku zmian — wykonaj pracę warstwy albo uzasadnij precyzyjniej'
        : 'twierdzenie „brak zmian" ODRZUCONE przez weryfikatora:\n' + noopDecision.reason
      log(layer.id + ': ' + violations)
      noopClaim = null
      mode = 'implement'
      continue
    }

    // ── 2. bramka „kod istnieje" — mierzymy drzewo, nie raport agenta
    // ORC-077: numer próby w etykiecie — patrz komentarz przy '-diff-probe' wyżej, ten sam bug.
    const gateOpts = Object.assign(
      { label: layer.id + '-diff-gate-' + attempt, maxTurns: DEFAULTS.diffProbeTurns, schema: DIFF_PROBE_SCHEMA },
      modelFor('probe'),
    )
    let gate = null
    try {
      gate = await ask(buildTreeProbePrompt(a.baseSha), gateOpts)
    } catch (e) {
      gate = null
    }
    // ORC-124: plik brudny przed startem liczy się jako praca warstwy tylko, gdy implementer sam go zgłosił
    const dirtyBeforeGate = new Set((a.dirtyAtStart || []).map(String))
    const claimedFiles = new Set((layerFiles || []).map(String))
    const changed = gate && gate.files ? gate.files.filter((f) => layerTouches(layer, f) && (!dirtyBeforeGate.has(f) || claimedFiles.has(f)) && layerDeleted.indexOf(f) === -1) : []
    if (!changed.length && !layerDeleted.length && mode !== 'verify-existing') {
      violations = 'bramka „kod istnieje": żaden plik w zakresie warstwy nie został zmieniony'
      log(layer.id + ': ' + violations)
      if (attempt >= maxAttempts) {
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: violations, cause: 'machine' }
        break
      }
      continue
    }
    if (changed.length) layerFiles = changed

    // ── 3. sonda deterministyczna (typecheck/testy/przyrost) — RAZ, tanio, przed verify
    // ORC-077: numer próby w etykiecie — patrz komentarz przy '-diff-probe' wyżej, ten sam bug.
    const probeOpts = Object.assign(
      { label: layer.id + '-checks-' + attempt, maxTurns: DEFAULTS.probeTurns, schema: CHECKS_SCHEMA },
      modelFor('probe'),
    )
    let probe = null
    try {
      probe = await ask(buildProbePrompt(a, layer), probeOpts)
    } catch (e) {
      probe = null
    }
    // Timeout sondy to zwykle chwilowe obciążenie maszyny: jedno ponowienie (Haiku, ok. 0,01 USD) zanim implementer
    // dostanie poprawkę bez treści. Inna etykieta, bo Workflow cache'uje wynik po etykiecie (ORC-077).
    const timedOutProbe = probeTimedOut(probe)
    if (timedOutProbe) {
      log(layer.id + ': sonda nie skończyła się w limicie (' + timedOutProbe + ') — ponawiam raz, to obciążenie maszyny, nie błąd kodu')
      report.warnings = (report.warnings || []).concat(layer.id + ': sonda nie skończyła się w limicie (' + timedOutProbe + ') — ponowiona raz')
      try {
        probe = await ask(buildProbePrompt(a, layer), Object.assign({}, probeOpts, { label: probeOpts.label + '-retry' }))
      } catch (e) {
        probe = null
      }
    }

    // ORC-180: `skipped` z `dep:validate` (brak skryptu w package.json, ORC-017) albo brak pola znaczy, że granice warstw NIE zostały sprawdzone
    // kodem; to nie jest zieleń, więc zawsze w raporcie (wcześniej takie wyjście znikało bez śladu).
    if (probe && (layer.checks || []).some(isDepValidateCheck) && (probe.depValidate === 'skipped' || probe.depValidate == null)) {
      report.warnings = (report.warnings || []).concat(layer.id + ': kontrola dep:validate ' + (probe.depValidate == null ? 'nie zwróciła pola' : 'zwróciła skipped (brak skryptu w package.json)') + ' — granice warstw NIE zostały sprawdzone kodem (ORC-017, ORC-180)')
    }
    // TASK-ORC-LINT-DELEGATION-001: `skipped` z lint-ratchet (brak plików w zakresie, brak skryptu, błąd narzędzia projektu) znaczy,
    // że lint NIE sprawdził tej warstwy — nie jest zielenią, więc w raporcie, a delegowanie reguł z weryfikatora nie wchodzi w grę.
    if (probe && (layer.checks || []).some(isLintRatchetCheck) && (probe.projectLint === 'skipped' || probe.projectLint == null)) {
      report.warnings = (report.warnings || []).concat(layer.id + ': kontrola lint-ratchet ' + (probe.projectLint == null ? 'nie zwróciła pola' : 'zwróciła skipped (brak plików w zakresie, skryptu albo błąd narzędzia projektu)') + ' — lint projektu NIE sprawdził tej warstwy')
    }
    // ORC-140: `skipped` z kontroli conformance (brak baseline / narzędzia, exit 3) znaczy, że reguły ciała pliku NIE zostały
    // sprawdzone — to nie jest zieleń, więc zawsze w raporcie (inaczej brak SHA wyglądałby jak czysty kod).
    if (probe && (layer.checks || []).some(isConformanceCheck)) {
      if (probe.conformance === 'skipped' || probe.conformance == null) {
        report.warnings = (report.warnings || []).concat(layer.id + ': kontrola conformance ' + (probe.conformance == null ? 'nie zwróciła pola' : 'zwróciła skipped (brak baseline albo narzędzia)') + ' — reguły ciała pliku NIE zostały sprawdzone (ORC-140)')
      }
      // #4/#5: ciche zawężenia kontroli (brak SHA startu → porównanie z HEAD; odrzucone ścieżki) zawsze w raporcie, raz na warstwę
      const sc = conformanceScope(a, layer)
      const notes = []
      if (!conformanceBaseShaOk(a)) notes.push('brak przypiętego SHA startu (a.baseSha) — porównanie z HEAD, commit w trakcie przebiegu ukryje naruszenia')
      if (sc.droppedOnly.length) notes.push('odrzucone ścieżki zakresu (' + sc.droppedOnly.join(', ') + ')' + (sc.only.length ? ' — kontrola węższa niż warstwa' : ' — kontrola obejmie całe repo'))
      if (sc.droppedSkip.length || sc.truncatedSkip) notes.push('pominięte pliki brudne przed startem: ' + sc.droppedSkip.length + ' odrzuconych, ' + sc.truncatedSkip + ' ponad limit — mogą wrócić jako cudze naruszenia')
      if (notes.length && !(report.conformanceNoted || {})[layer.id]) {
        report.conformanceNoted = Object.assign({}, report.conformanceNoted, { [layer.id]: true })
        report.warnings = (report.warnings || []).concat(layer.id + ': conformance — ' + notes.join('; ') + ' (ORC-140)')
      }
    }

    // ORC-085: warstwa ma skonfigurowane checks, a sonda zwróciła „skipped" dla obu — ślepa
    // sonda (złe nazwy skryptów/brak skryptów). Głośno, nie po cichu: weryfikator dostaje
    // fakty „skipped" jako brak dowodu, a GO_WITH_GAPS wymaga co najmniej jednego `pass`.
    if (probe && (layer.checks || []).length && probe.typecheck === 'skipped' && probe.tests === 'skipped') {
      log(layer.id + ': UWAGA — sonda ślepa (checks ' + layer.checks.join(', ') + ' → wszystko skipped); sprawdź nazwy skryptów w pakiecie (ORC-085)')
      report.warnings = (report.warnings || []).concat(layer.id + ': sonda ślepa — checks ' + layer.checks.join(', ') + ' wszystkie skipped')
    }

    if (typecheckRedIsLaterLayers(probe, layer, plan.filter((s) => s.run).map((s) => s.layer))) {
      log(layer.id + ': typecheck czerwony wyłącznie w plikach późniejszych warstw — odroczony (ORC-082)')
      probe = Object.assign({}, probe, { typecheck: 'deferred' })
    } else {
      // ORC-082: ślad, dlaczego czerwonego typechecku nie odroczono (powód sprzed zmiany: tylko BLOCKED_BY_PRIOR)
      const tcMismatch = typecheckDeferralMismatch(probe)
      const hasLaterLayer = plan.slice(plan.findIndex((x) => x.layer.id === layer.id) + 1).some((s) => s.run)
      if (tcMismatch && hasLaterLayer) {
        log(layer.id + ': odroczenie typechecku niemożliwe — ' + tcMismatch + ' (ORC-082)')
        report.warnings = (report.warnings || []).concat(layer.id + ': odroczenie typechecku niemożliwe — ' + tcMismatch)
      }
    }
    if (testsRedIsLaterLayers(probe, layer, plan.filter((s) => s.run).map((s) => s.layer))) {
      log(layer.id + ': testy czerwone wyłącznie w plikach późniejszych warstw — odroczone (ORC-099)')
      probe = Object.assign({}, probe, { tests: 'deferred' })
    } else {
      const mismatch = testDeferralMismatch(probe)
      if (mismatch) {
        log(layer.id + ': odroczenie testów niemożliwe — ' + mismatch + ' (ORC-099)')
        report.warnings = (report.warnings || []).concat(layer.id + ': odroczenie testów niemożliwe — ' + mismatch)
      }
    }

    if (testsFlakyUnderLoad(probe)) {
      log(layer.id + ': testy czerwone w całym zestawie, zielone osobno (' + probe.testFilesFailed + ' plików) — niestabilne pod obciążeniem (ORC-103)')
      report.warnings = (report.warnings || []).concat(layer.id + ': ' + probe.testFilesFailed + ' plików testowych padło w pełnym zestawie, ale przeszło po osobnym uruchomieniu (niestabilne) — sprawdź izolację testów (ORC-103): ' + testFailPaths(probe.testFailFiles).join(', '))
      probe = Object.assign({}, probe, { tests: 'pass' })
    }
    const crashed = probeCrashed(probe)
    if (crashed) {
      log(layer.id + ': ' + crashed + ' (ORC-134)')
      settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: crashed, cause: 'machine' }
      break
    }
    blocksSeen = blocksSeenAfter(blocksSeen, probe) // ORC-171: przed `continue` na czerwonej sondzie, nie po nim
    if (probeIsRed(probe)) {
      violations = 'deterministyczna bramka na czerwono (typecheck: ' + probe.typecheck +
        ', testy: ' + probe.tests + (probe.lint != null ? ', lint: ' + probe.lint : '') +
        (probe.conformance != null ? ', conformance: ' + probe.conformance : '') + ')\n' + (probe.tail || '') +
        (probe.conformance === 'fail' ? '\n' + conformanceFixText(probe) : '') +
        (probe.projectLint === 'fail' ? '\n' + lintRatchetFixText(probe) : '') +
        (probe.depValidate === 'fail' ? '\n' + depValidateFixText(probe) : '')
      log(layer.id + ': sonda NO_GO — bez analizy kodu, prosto do poprawki')
      probeRed = violations
      probeRedFacts = probe
      mode = 'implement'
      if (attempt >= maxAttempts) {
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: violations, cause: 'code' }
        break
      }
      continue
    }

    probeRed = null
    probeRedFacts = null
    const deltaFail = deltaGateFails(layer, probe, layerFiles, mode, blocksSeen)
    if (deltaFail) {
      violations = deltaFail
      log(layer.id + ': ' + deltaFail)
      mode = 'implement'
      if (attempt >= maxAttempts) {
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: deltaFail, cause: 'code' }
        break
      }
      continue
    }

    // 2026-12-03: lista niedokończonych plików od implementera = praca przerwana, nie ma czego weryfikować. Próba wraca do
    // implementera z tą listą (bez kosztu weryfikatora); po ostatniej próbie stop z powodem `budget` — zakres do podziału na `units[]`.
    if (budgetHit.unfinished.length && mode !== 'verify-existing') {
      violations = unfinishedFixText(budgetHit.unfinished)
      log(layer.id + ': niedokończone pliki od implementera (' + budgetHit.unfinished.length + ') — wracam do implementera bez weryfikatora')
      mode = 'implement'
      if (attempt >= maxAttempts) {
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: 'implementer zostawił niedokończone pliki po ' + maxAttempts + ' próbach (' + budgetHit.unfinished.join(', ') + ') — podziel jednostkę na mniejsze (units[])', files: layerFiles, cause: 'budget' }
        break
      }
      continue
    }

    // ── 4. weryfikacja — sekwencyjnie, ze schemą, w try/catch, z twardym limitem
    // `layers[].verify` (per warstwa, np. refine-quality-verifier dla apps/web w monorepo)
    // ma pierwszeństwo przed slotem inner_loop.verify.
    const verifyAgent = firstAgentName(layer.verify || (a.verifiers && a.verifiers.layer))
    if (!verifyAgent) {
      log(layer.id + ': brak slotu weryfikatora w runtime.yml — warstwa zamknięta na sondzie')
      settled = { id: layer.id, status: 'GO', files: layerFiles, note: 'brak slotu verify' }
      break
    }
    // ORC-179: próbkowanie weryfikatora (opcja `verifySample`, domyślnie wyłączona). Sonda w pełni zielona i pierwsza próba po zwykłej
    // implementacji: część warstw (deterministycznie, z ziarna) zamyka się tu bez weryfikatora. Brak `treeHash` takiej warstwy jest
    // zamierzony: nikt nie wydał o niej werdyktu, który dałoby się związać z drzewem.
    const sample = verifySampleDecision(a, layer, probe, layerFiles, mode, attempt, silentDeaths)
    if (sample) {
      report.verifySample[sample.skip ? 'skipped' : 'sampledIn'].push(layer.id)
      if (sample.skip) {
        log(layer.id + ': sonda zielona, weryfikator pominięty przez próbkowanie (verifySample ' + report.verifySample.rate + ', ORC-179)')
        settled = { id: layer.id, status: 'GO', files: layerFiles, attempts: attempt, verifySkipped: 'sample' }
        break
      }
    }
    // ORC-183: recenzja PRZED hashem drzewa — sama niczego w drzewie nie zmienia i nie należy do okna oceny weryfikatora.
    const agy = agyReviewOn(a) ? await agyReview(layer, layerFiles.concat(layerDeleted), attempt) : null
    const agyClaims = agy && agy.review.findings.length ? agy.review : null
    const verifyOpts = Object.assign(
      { label: layer.id + '-verify', agentType: verifyAgent, maxTurns: scaledBudget(a, 'verify', layerFiles.length), schema: agyClaims ? agyVerdictSchema() : VERDICT_SCHEMA },
      modelFor('verify'),
    )
    // ORC-139: hash drzewa tuż przed weryfikatorem i tuż po nim (numer próby w etykiecie — ORC-077).
    const treePre = await treeHash(layer.id + '-tree-pre-' + attempt)
    let verdict = null
    try {
      // Po odrzuconym (nieaktualnym) GO prompt dostaje dopisek z numerem próby: etykieta jest stała (`<id>-verify`,
      // rozpoznaje ją final-gate-blame), a cache silnika kluczuje etykietą + promptem (ORC-077) — bez różnicy w
      // prompcie wróciłoby to samo, nieaktualne GO.
      const staleNote = staleRetries
        ? '\n\nOCENA Z PRÓBY ' + (attempt - 1) + ' BYŁA NIEAKTUALNA: kod zmienił się w trakcie weryfikacji. Oceń obecny stan i NIE edytuj żadnych plików — każda zmiana w trakcie oceny unieważnia werdykt.'
        : ''
      // E2a: tryb delegacji reguł do lintu. `off` nie zostawia śladu (prompt i wynik jak bez funkcji); pozostałe tryby idą do
      // `report.delegation` (kolektor łączy wpisy z krokami weryfikatora po etykiecie, w kolejności wywołań).
      const dele = delegationFor(a, layer, probe)
      if (dele.mode !== 'off') {
        (report.delegation = report.delegation || []).push({ label: layer.id + '-verify', attempt: attempt, mode: dele.mode, rules: dele.rules })
        log(layer.id + ': delegacja reguł do lintu — ' + dele.mode + ' (' + dele.rules.length + ' reguł)')
      }
      verdict = await ask(buildVerifierPrompt(a, layer, probe, layerFiles, mode, undefined, undefined, layerDeleted, dele) + (agyClaims ? agyReviewBlock(a, agyClaims, layerFiles.concat(layerDeleted)) : '') + staleNote + budgetVerifierNote(budgetHit), verifyOpts)
    } catch (e) {
      verdict = null
    }
    if (agyClaims && verdict) {
      const judged = (verdict.agy_adjudication || []).filter(Boolean)
      agy.entry.confirmed = judged.filter((x) => x.confirmed === true).length
      agy.entry.rejected = judged.filter((x) => x.confirmed === false).length
      verdict = applyAgyAdjudication(verdict, agyClaims)
    }
    if (a.autoFixMinor !== false) verdict = reclassifyMinor(verdict) // ORC-141
    if (verdict) deviationNotes = addDeviationNote(deviationNotes, 'verifier', verdict.deviation_note)
    const treePost = await treeHash(layer.id + '-tree-post-' + attempt)
    const bound = treeBindingOn ? treeBinding(treePre, treePost) : { state: 'off' }
    layerTreeHash = bound.state === 'fresh' ? bound.hash : null
    if (verdict && String(verdict.verdict).toUpperCase() === 'GO') {
      if (bound.state === 'stale') {
        // GO dotyczy innego kodu niż ten, który jest w drzewie (weryfikator edytował pliki albo ktoś zmienił je
        // w trakcie). To nie jest werdykt o kodzie: ponowna weryfikacja bez implementera (jak ORC-074), na
        // wyczerpaniu prób zatrzymanie z powodem `machine`.
        log(layer.id + ': ' + bound.reason + ' (ORC-139)')
        staleRetries++
        report.warnings = (report.warnings || []).concat(layer.id + ': GO z próby ' + attempt + ' odrzucone — ' + bound.reason + ' (ORC-139)')
        if (attempt >= maxAttempts) {
          settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: 'GO nieaktualne: ' + bound.reason + ' — w każdej próbie kod zmieniał się w trakcie weryfikacji (ORC-139)', files: layerFiles, cause: 'machine' }
          break
        }
        violations = null
        prevGaps = null
        mode = 'verify-existing'
        continue
      }
      if (bound.state === 'fresh') report.treeHash.bound++
      if (bound.state === 'missing' || bound.state === 'unknown') {
        report.treeHash.unbound++
        report.warnings = (report.warnings || []).concat(layer.id + ': ' + bound.warning + ' (ORC-139)')
      }
    }

    const decision = decideVerdict(verdict, attempt, maxAttempts, layer, plan.map((s) => s.layer))
    if (decision.next === 'go') {
      // ORC-091: GO z drobnymi ustaleniami → jedno przejście naprawcze implementera, potem zwykła
      // sonda + weryfikacja. Zostaje zapas 2 prób (przejście + ewentualna poprawka po nim), żeby
      // opcjonalne sprzątanie nie mogło zatrzymać warstwy, która była już GO.
      const minors = a.autoFixMinor !== false ? collectMinor(verdict) : []
      if (minors.length && !minorPassDone && attempt + 2 <= maxAttempts) {
        minorPassDone = true
        cleanupNext = true
        log(layer.id + ': GO z ' + minors.length + ' drobnymi ustaleniami — przejście naprawcze przed zamknięciem warstwy (ORC-091)')
        violations = formatMinorFix(minors)
        mode = 'implement'
        continue
      }
      if (minors.length) report.minorFindings.push({ layer: layer.id, items: minors })
      settled = { id: layer.id, status: 'GO', files: layerFiles, attempts: attempt }
      break
    }
    if (repeatedGapsAcceptable(prevGaps, decision, verdict, probe)) {
      settled = { id: layer.id, status: 'GO_WITH_GAPS', files: layerFiles, attempts: attempt, gaps: decision.gaps }
      report.gaps.push({ layer: layer.id, items: decision.gaps })
      log(layer.id + ': te same luki po powtórnej weryfikacji (ORC-100) — GO z lukami bez kolejnych prób; luki w raporcie: ' + decision.gaps.join(', '))
      break
    }
    prevGaps = decision.next === 'reverify' ? decision.gaps : null
    if (decision.next === 'escalate' && layerGapsAcceptable(decision, verdict, probe)) {
      settled = { id: layer.id, status: 'GO_WITH_GAPS', files: layerFiles, attempts: attempt, gaps: decision.gaps }
      report.gaps.push({ layer: layer.id, items: decision.gaps })
      log(layer.id + ': GO z lukami (ORC-084) — sonda zielona, zero naruszeń, przebieg idzie dalej; luki w raporcie: ' + decision.gaps.join(', '))
      break
    }
    if (decision.next === 'escalate') {
      settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: decision.reason, files: layerFiles, cause: decision.cause || 'machine' }
      break
    }
    if (decision.next === 'silent') {
      silentDeaths++
      if (silentDeaths >= 2) {
        if (silentVerifierGapsAcceptable(probe, layerFiles)) {
          const gap = ['(cała warstwa ' + layer.id + ') weryfikator dwukrotnie bez wyniku — nieoceniona semantycznie, sonda zielona']
          settled = { id: layer.id, status: 'GO_WITH_GAPS', files: layerFiles, attempts: attempt, gaps: gap }
          report.gaps.push({ layer: layer.id, items: gap })
          log(layer.id + ': weryfikator bez wyniku 2x, sonda zielona — GO z luką, przebieg idzie dalej (ORC-086)')
          break
        }
        settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: 'weryfikator dwukrotnie bez wyniku', cause: 'machine' }
        break
      }
      mode = 'verify-existing'
      continue
    }
    if (decision.next === 'reverify') {
      // ORC-074: GO z unverified_scope — kod jest OK, weryfikatorowi zabrakło czasu/kompetencji
      // na część zakresu. 'verify-existing' pomija implementera i idzie prosto do sondy+verify
      // ze świeżym budżetem tur, zamiast palić pełną rundę implement→verify na niezmienionym kodzie.
      log(layer.id + ': ' + decision.reason)
      // ORC-117: drobne ustalenia z tej samej rundy naprawia implementer przed dokończeniem weryfikacji.
      const minorsBeforeReverify = minorPassBeforeReverify(verdict, a.autoFixMinor, minorPassDone, attempt, maxAttempts)
      if (minorsBeforeReverify.length) {
        minorPassDone = true
        cleanupNext = true
        log(layer.id + ': ' + minorsBeforeReverify.length + ' drobnych ustaleń obok unverified_scope — przejście naprawcze przed reverify (ORC-117)')
        violations = formatMinorFix(minorsBeforeReverify)
        mode = 'implement'
        continue
      }
      violations = null
      mode = 'verify-existing'
      continue
    }
    violations = decision.reason
    mode = 'implement'
  }

  if (!settled) settled = { id: layer.id, status: 'ESCALATE_AND_HALT', reason: 'pętla warstwy zamknęła się bez werdyktu', cause: 'machine' }
  if (deviationNotes.length) settled.deviation_notes = deviationNotes
  if (layerTreeHash && (settled.status === 'GO' || settled.status === 'GO_WITH_GAPS')) settled.treeHash = layerTreeHash
  report.layers.push(settled)
  for (const f of settled.files || []) if (allChangedFiles.indexOf(f) === -1) allChangedFiles.push(f)

  if (haltsRun(settled.status)) {
    log(settled.status + ' na warstwie ' + layer.id + ' — ' + settled.reason)
    report.statusLine = statusLine(report, 'halt', { id: layer.id, cause: settled.cause })
    return report
  }
  // ORC-095: to NIE jest polecenie dla głównego agenta w trakcie przebiegu. layers_done dopisuje
  // orchestrator JEDNYM Edit po zakończeniu Workflow (z report.layers), bez pytania i komunikatu.
  log('warstwa ' + layer.id + ' — GO (kontynuuję; layers_done uzupełni orchestrator po przebiegu).')
}

// ── 4b. ORC-101: drobne poprawki z analizy, które nie należą do ŻADNEJ warstwy (dokumentacja, rejestry,
// karty). Każda warstwa dostaje `minor_fixes` z poleceniem „zrób te w swoim zakresie, resztę pomiń", a
// pliki poza `dirs` wszystkich warstw pomija każda — nikt ich nie robił, bramka końcowa zgłaszała je
// jako niewykonane, a przebieg kończył się pytaniem „dopisać to mam ja czy ty?" (ai-gateway AIG-069:
// TM, karta niezmienników, architecture.md, CLAUDE-LOCAL.md, KANBAN). Robi je jednym przejściem
// ostatni implementer jako JAWNY wyjątek od zakresu; błąd tego kroku nie zatrzymuje przebiegu.
const ranLayersAll = plan.filter((s) => s.run).map((s) => s.layer)
const orphanFixes = a.autoFixMinor !== false ? orphanMinorFixes(a.task.minorFixes, ranLayersAll) : []
if (orphanFixes.length) {
  const implOnly = ranLayersAll.filter((l) => l.agent && !l.tests)
  const docOwner = implOnly[implOnly.length - 1] || ranLayersAll.filter((l) => l.agent).slice(-1)[0]
  if (docOwner) {
    log('drobne poprawki z analizy bez właściciela warstwy: ' + orphanFixes.length + ' — jedno przejście przez ' + docOwner.id + ' (ORC-101)')
    const docText = 'WYJĄTEK OD ZAKRESU WARSTWY — DROBNE POPRAWKI Z ANALIZY, które nie należą do żadnej warstwy ' +
      '(dokumentacja, rejestry, karty). Zakres tej warstwy NIE ogranicza poniższych pozycji: edytuj wskazane ' +
      'pliki mechanicznie, bez zmiany zachowania kodu i bez dotykania czegokolwiek poza listą:\n' +
      orphanFixes.map((x, i) => (i + 1) + '. ' + x).join('\n')
    const docOpts = Object.assign(
      { label: docOwner.id + '-doc-fixes', agentType: docOwner.agent, maxTurns: implBudget(a, docOwner, 0), schema: IMPL_SCHEMA },
      modelFor('implement'),
    )
    let docFixed = null
    try {
      docFixed = await ask(buildImplPrompt(a, docOwner, 2, docText, 0, null), docOpts)
    } catch (e) {
      docFixed = null
    }
    if (docFixed) {
      for (const f of docFixed.changed_files || []) if (allChangedFiles.indexOf(f) === -1) allChangedFiles.push(f)
      report.docFixes = { layer: docOwner.id, items: orphanFixes, files: docFixed.changed_files || [] }
    } else {
      report.minorFindings.push({ layer: 'analysis-minor-fixes', items: orphanFixes })
      report.warnings = (report.warnings || []).concat(docOwner.id + ': drobne poprawki z analizy bez właściciela — implementer bez wyniku, pozycje w minorFindings (ORC-101)')
    }
  }
}

// ── 5. bramka końcowa: checks z final_gate ∪ checks warstw, które weszły — raz, na całości.
// Lista plików z DRZEWA względem bazy przebiegu, nie z raportów warstw (no-op oddaje []).
phase('Bramka końcowa')

const treeOpts = Object.assign(
  { label: 'final-tree-probe', maxTurns: DEFAULTS.diffProbeTurns, schema: DIFF_PROBE_SCHEMA },
  modelFor('probe'),
)
let tree = null
try {
  tree = await ask(buildTreeProbePrompt(a.baseSha), treeOpts)
} catch (e) {
  tree = null
}
const treeSource = tree && tree.files ? 'tree' : 'layers'
// ORC-087: implementer zacommitował mimo STAGE_NOT_COMMIT — nie zatrzymuje przebiegu (diff względem
// bazy nadal działa), ale trafia do raportu, żeby człowiek nie zdziwił się historią.
if (a.baseSha && tree && typeof tree.commits !== 'number') {
  // ORC-094: ai-os-bot BOT-024 — 40 commitów, a raport nie miał ostrzeżenia: sonda nie zwróciła
  // licznika. Brak odpowiedzi to też informacja, nie milczenie.
  report.warnings = (report.warnings || []).concat('sonda drzewa nie zwróciła licznika commitów od bazy — nie wiadomo, czy agenci commitowali; sprawdź `git log ' + a.baseSha + '..HEAD`')
}
if (tree && typeof tree.commits === 'number' && tree.commits > 0) {
  log('UWAGA: ' + tree.commits + ' commit(ów) od bazy przebiegu mimo STAGE_NOT_COMMIT (ORC-087)')
  report.warnings = (report.warnings || []).concat(
    'implementery zacommitowały ' + tree.commits + ' commit(ów) od bazy ' + a.baseSha +
    ' — przejrzyj `git log ' + a.baseSha + '..HEAD`; spłaszczenie do stagingu: `git reset --soft ' + a.baseSha + '`')
}
const finalFiles = finalFileList(tree && tree.files, allChangedFiles).filter((f) => deletedAll.indexOf(f) === -1)
if (treeSource === 'layers') log('sonda drzewa przed bramką końcową bez wyniku — lista plików z raportów warstw (może być niepełna)')

const finalAgent = firstAgentName(a.verifiers && a.verifiers.finalGate)
if (!finalAgent) {
  log('brak slotu final_gate w runtime.yml — kończę na werdyktach warstw')
} else {
  const finalOpts = Object.assign(
    { label: 'final-gate', agentType: finalAgent, maxTurns: scaledBudget(a, 'final-gate', finalFiles.length), schema: VERDICT_SCHEMA },
    modelFor('final', a),
  )
  if (a.gateDiff === true) report.finalGateDiff = true // E3: tryb widoczny w raporcie przebiegu (etykieta kroku bez zmian)
  // ORC-091: runda naprawcza po bramce końcowej. Ustalenia [BLOKUJĄCE] (violations z cause=code) i
  // [DROBNE] (minor_findings) idą do implementera warstwy, która jest ich właścicielem (po
  // ścieżkach; reszta do ostatniej warstwy produkcyjnej), po każdej naprawie biegnie sonda warstwy.
  // Zwraca false, gdy implementer zamilkł albo sonda po naprawie jest czerwona.
  const repairFinalFindings = async (blocking, minor) => {
    // ORC-131: warstwy zamknięte w poprzednim przebiegu (layers_done) są właścicielami swoich plików
    // także teraz. Bez nich wznowienie z samą warstwą testową kierowało WSZYSTKIE ustalenia do niej
    // (zakaz zmian kodu produkcyjnego): 5 z 6 wróciło bez zmian (juz-ide-api TS-SEC-SP-LOCATION-001).
    const ranLayers = plan.filter((s) => s.run || /layers_done/.test(s.reason || '')).map((s) => s.layer)
    const implLayers = ranLayers.filter((l) => l.agent)
    const fallback = (implLayers.filter((l) => !l.tests).slice(-1)[0] || implLayers.slice(-1)[0] || {}).id
    const items = blocking.map((x) => '[BLOKUJĄCE] ' + x).concat(minor.map((x) => '[DROBNE] ' + x))
    const groups = groupFindingsByLayer(items, implLayers, fallback)
    let ok = true
    const noop = []
    const skipped = []
    // ORC-103: odcisk drzewa przed i po każdej naprawie; `ask` zwraca null przy awarii sondy.
    const fingerprint = async (label) => {
      try {
        const r = await ask(buildFingerprintPrompt(a.baseSha), Object.assign({ label, maxTurns: DEFAULTS.diffProbeTurns, schema: FINGERPRINT_SCHEMA }, modelFor('probe')))
        return r && typeof r.fingerprint === 'string' ? r.fingerprint.trim() : null
      } catch (e) {
        return null
      }
    }
    let fpBefore = await fingerprint('final-fix-fp-0')
    const fixedFiles = [] // E2: pliki zmienione przez naprawę = delta dla rundy 2 bramki (opcja gateDelta)
    for (const id of Object.keys(groups)) {
      const layer = implLayers.find((l) => l.id === id)
      if (!layer) continue
      const text = 'USTALENIA BRAMKI KOŃCOWEJ do poprawy w zakresie TEJ warstwy (pozycje [BLOKUJĄCE] ' +
        'obowiązkowe; [DROBNE] mechanicznie, bez zmiany zachowania; pozycję wymagającą decyzji albo ' +
        'spoza zakresu warstwy POMIŃ i opisz w `deviation_note`):\n' + groups[id].map((x, i) => (i + 1) + '. ' + x).join('\n') +
        // ORC-144: pliki z ustaleń grupy, których nie obejmuje żadna warstwa, to jawny wyjątek od zakresu
        orphanFindingNote(orphanFindingFiles(groups[id], ranLayers))
      const fixOpts = Object.assign(
        { label: layer.id + '-final-fix', agentType: layer.agent, maxTurns: implBudget(a, layer, 0), schema: IMPL_SCHEMA },
        modelFor('implement'),
      )
      const fixed = await ask(buildImplPrompt(a, layer, 2, text, 0, null), fixOpts)
      if (!fixed) {
        ok = false
        report.warnings = (report.warnings || []).concat(layer.id + ': naprawa po bramce końcowej — implementer bez wyniku')
        continue
      }
      // ORC-121: pozycje spoza zakresu warstwy implementer POMIJA i opisuje w deviation_note — runda 2 ma o tym wiedzieć
      const fixedNote = normalizeDeviationNote(fixed.deviation_note)
      if (fixedNote) skipped.push(layer.id + ': ' + fixedNote.text)
      // ORC-135: usunięcia przed odciskiem — naprawa złożona wyłącznie z usunięć zmienia drzewo
      await applyDeletions(layer, fixed, 'final-fix')
      const fpAfter = await fingerprint('final-fix-fp-' + layer.id)
      if (fixLeftTreeUnchanged(fpBefore, fpAfter)) {
        ok = false
        noop.push(layer.id)
        report.warnings = (report.warnings || []).concat(layer.id + ': implementer zgłosił naprawę ' + groups[id].length + ' ustaleń bramki końcowej (' + (fixed.changed_files || []).length + ' plików), ale drzewo robocze się nie zmieniło — pomijam sondę i ponowną bramkę (ORC-103)')
        continue
      }
      fpBefore = fpAfter
      for (const f of fixed.changed_files || []) {
        if (allChangedFiles.indexOf(f) === -1) allChangedFiles.push(f)
        if (finalFiles.indexOf(f) === -1) finalFiles.push(f)
        if (fixedFiles.indexOf(f) === -1) fixedFiles.push(f)
      }
      const prOpts =Object.assign({ label: layer.id + '-final-fix-checks', maxTurns: DEFAULTS.probeTurns, schema: CHECKS_SCHEMA }, modelFor('probe'))
      const pr = await ask(buildProbePrompt(a, layer), prOpts)
      // ORC-121: lint też liczy się jako czerwona sonda — naprawa, która wnosi błędy import/order i prettier, nie jest zieloną naprawą
      if (probeIsRed(pr)) {
        ok = false
        report.warnings = (report.warnings || []).concat(layer.id + ': sonda czerwona po naprawie ustaleń bramki końcowej (typecheck: ' + pr.typecheck + ', testy: ' + pr.tests + (pr.lint != null ? ', lint: ' + pr.lint : '') + ')')
      }
    }
    report.finalFix = { blocking: blocking.length, minor: minor.length, layers: Object.keys(groups), noop, skipped, changedFiles: fixedFiles }
    return ok
  }

  let roundExtra = ''
  for (let round = 1; round <= 2; round++) {
  // ORC-168: runda 2 w trybie delty na Sonnecie za opcją `gateR2Model: 'sonnet'` (domyślnie 'auto' = bez zmian). `report.finalGateDelta`
  // ustawia runda 1 tylko wtedy, gdy delta była aktywna i naprawa coś zmieniła, więc runda 2 pełna (bez delty) zostaje na modelu rundy 1.
  const r2Model = a.gateR2Model === 'sonnet' && report.finalGateDelta ? { model: 'sonnet' } : {}
  const gateOpts = round === 1 ? finalOpts : Object.assign({}, finalOpts, { label: 'final-gate-r2' }, r2Model)
  // ORC-098: checks bramki końcowej uruchamia SONDA silnika (Haiku, raz na rundę), nie agent bramki —
  // ten ich nie uruchamiał (AIG-064/069: „bramka nie dostała wyników checks") i każdy przebieg kończył
  // się NO_GO z unverified_scope. Wynik jedzie do bramki jako fakt i do decyzji o lukach niżej.
  const finalChecks = (a.checks && a.checks.finalGate) || []
  let finalProbe = null
  if (finalChecks.length) {
    try {
      finalProbe = await ask(
        buildProbePrompt(a, { id: 'final', checks: finalChecks, dirs: [], tests: false }),
        Object.assign({ label: 'final-checks' + (round === 1 ? '' : '-r2'), maxTurns: DEFAULTS.probeTurns, schema: CHECKS_SCHEMA }, modelFor('probe')),
      )
    } catch (e) {
      finalProbe = null
    }
    // ORC-116: sonda odpowiedziała, ale pominęła zadeklarowaną kontrolę — widoczne w raporcie, nie po cichu
    const skippedFinal = finalProbeSkippedFields(finalChecks, finalProbe)
    if (skippedFinal.length) report.warnings = (report.warnings || []).concat('sonda bramki końcowej: ' + skippedFinal.join(', ') + ' = skipped mimo zadeklarowanych checks.finalGate (' + finalChecks.join(', ') + ') — brak dowodu, sprawdź ręcznie (ORC-116)')
    if (!finalProbe) report.warnings = (report.warnings || []).concat('sonda checks bramki końcowej bez wyniku — bramka uruchamia je sama, luki nie będą obniżane do GO (ORC-098)')
    report.finalProbe = finalProbe
  }
  // E2b: tryb delegacji reguł do lintu w bramce. Ziarno (zadanie + SHA startu + `final-gate`) daje ten sam tryb w obu rundach
  // i przy ponowieniach; `off` nie zostawia śladu. Wpis idzie do `report.delegation` tuż przed KAŻDYM wywołaniem bramki
  // (kolektor łączy wpisy z krokami po etykiecie, w kolejności wywołań).
  const gateDele = gateDelegationFor(a, finalChecks, finalProbe)
  const noteGateDele = (label) => {
    if (gateDele.mode !== 'off') (report.delegation = report.delegation || []).push({ label: label, attempt: round, mode: gateDele.mode, rules: gateDele.rules })
  }
  if (gateDele.mode !== 'off') log('bramka: delegacja reguł do lintu — ' + gateDele.mode + ' (' + gateDele.rules.length + ' reguł)')
  let forcedGaps = null
  let final = null
  // ORC-139: hash drzewa tuż przed bramką końcową (po sondzie checks) i tuż po werdykcie.
  const roundTag = round === 1 ? '' : '-r2'
  const gatePre = await treeHash('final-tree-pre' + roundTag)
  try {
    noteGateDele(gateOpts.label)
    final = await ask(buildFinalGatePrompt(a, finalChecks, finalFiles, treeSource, report.gaps, finalProbe, deletedAll, gateDele) + roundExtra, gateOpts)
  } catch (e) {
    final = null
  }
  // ORC-087: bramka końcowa bez wyniku (padła/wyczerpała budżet bez werdyktu) to awaria maszyny,
  // nie werdykt — juz-ide-api-1 TS-REP-FACET-TIER-EXPOSURE-001 (33 plików, 2x cicho, także po
  // podniesieniu budżetu do 60) i grant-flow TS-UI-003 (`agent empty result`). Jedno ponowienie
  // z innym kształtem zadania: werdykt najpóźniej po ~70% budżetu, najpierw checks i pliki
  // najwyższego ryzyka, reszta do unverified_scope. Inna etykieta (cache silnika, ORC-077).
  if (!final) {
    const retryCalls = scaledBudget(a, 'final-gate', finalFiles.length)
    log('bramka końcowa bez wyniku — ponawiam raz z werdyktem po ~70% budżetu (ORC-087)')
    try {
      noteGateDele('final-gate-retry' + (round === 1 ? '' : '-r2'))
      final = await ask(
        buildFinalGatePrompt(a, finalChecks, finalFiles, treeSource, report.gaps, finalProbe, deletedAll, gateDele) + roundExtra +
          '\n\nPOPRZEDNIE WYWOŁANIE NIE ZWRÓCIŁO WYNIKU (budżet wyczerpany bez werdyktu). Wydaj werdykt ' +
          'NAJPÓŹNIEJ po ' + Math.floor(retryCalls * 0.7) + ' wywołaniach: najpierw deterministyczne bramki, ' +
          'potem pliki najwyższego ryzyka (migracje, auth, kontrakty, publiczne API); resztę wpisz do ' +
          '`unverified_scope`. Werdykt częściowy jest poprawnym wynikiem, jego brak nie.',
        Object.assign({}, finalOpts, { label: 'final-gate-retry' + (round === 1 ? '' : '-r2') }),
      )
    } catch (e) {
      final = null
    }
  }
  // ORC-139: werdykt GO bramki końcowej wiąże się z hashem drzewa z chwili oceny. Kod zmienił się w trakcie
  // (bramka edytowała pliki albo ktoś je ruszył) → GO nieważne. Jedna powtórka bramki z INNĄ etykietą (cache
  // silnika zwróciłby ten sam nieaktualny wynik, ORC-077); nadal rozjazd → NO_GO `machine` bez werdyktu.
  let gateTreeHash = null
  let staleFinalReason = null
  if (final && treeBindingOn) {
    const gatePost = await treeHash('final-tree-post' + roundTag)
    let gateBound = treeBinding(gatePre, gatePost)
    if (gateBound.state === 'stale' && String(final.verdict).toUpperCase() === 'GO') {
      log('bramka końcowa: ' + gateBound.reason + ' — powtarzam ocenę na obecnym drzewie (ORC-139)')
      report.warnings = (report.warnings || []).concat('bramka końcowa: GO odrzucone — ' + gateBound.reason + ' (ORC-139)')
      const gatePre2 = await treeHash('final-tree-pre-restale' + roundTag)
      let final2 = null
      try {
        noteGateDele('final-gate-restale' + roundTag)
        final2 = await ask(
          buildFinalGatePrompt(a, finalChecks, finalFiles, treeSource, report.gaps, finalProbe, deletedAll, gateDele) + roundExtra +
            '\n\nPOPRZEDNIA OCENA BYŁA NIEAKTUALNA: drzewo robocze zmieniło się w trakcie bramki. Oceń je w stanie obecnym ' +
            'i NIE edytuj żadnych plików — każda zmiana w trakcie oceny unieważnia werdykt.',
          Object.assign({}, finalOpts, { label: 'final-gate-restale' + roundTag }),
        )
      } catch (e) {
        final2 = null
      }
      const gatePost2 = await treeHash('final-tree-post-restale' + roundTag)
      gateBound = treeBinding(gatePre2, gatePost2)
      final = final2
      if (final2 && gateBound.state === 'stale') {
        staleFinalReason = 'GO bramki końcowej nieaktualne: ' + gateBound.reason + ' — także w powtórzonej ocenie (ORC-139)'
        final = null
      }
    }
    if (final && gateBound.state === 'fresh') { gateTreeHash = gateBound.hash; report.treeHash.bound++ }
    if (final && (gateBound.state === 'missing' || gateBound.state === 'unknown')) {
      report.treeHash.unbound++
      report.warnings = (report.warnings || []).concat('bramka końcowa: ' + gateBound.warning + ' (ORC-139)')
    }
  }
  // ORC-083: `cause` — 'machine' = bramka nie dała werdyktu albo NO_GO wymuszone przez
  // unverified_scope (ORC-069); 'code' = weryfikator sam znalazł naruszenia w kodzie.
  report.finalGate = final
    ? Object.assign({}, final, { cause: undefined })
    : { verdict: 'NO_GO', violations: [staleFinalReason || 'bramka końcowa nie zwróciła werdyktu (także po ponowieniu)'], cause: 'machine' }
  if (!final) noteGateOverride(report, staleFinalReason ? 'stale-tree' : 'no-verdict', round)
  if (final && a.autoFixMinor !== false) report.finalGate = reclassifyMinor(report.finalGate) // ORC-141
  if (gateTreeHash) report.finalGate.treeHash = gateTreeHash
  // ORC-140: deterministyczny fakt wygrywa z werdyktem LLM — czerwone `conformance` z sondy bramki to NO_GO z naruszeniami
  // `plik:linia — reguła`, nawet gdy bramka dała GO; cause=code (nie machine), więc wchodzi runda naprawcza ORC-091.
  if (finalProbe && finalProbe.conformance === 'fail') {
    if (isGoVerdict(report.finalGate)) noteGateOverride(report, 'conformance', round)
    report.finalGate = Object.assign({}, report.finalGate, {
      verdict: 'NO_GO',
      violations: (report.finalGate.violations || []).concat(conformanceViolations(finalProbe)),
    })
    if (!staleFinalReason) report.finalGate.cause = undefined // czerwone conformance to błąd kodu: wchodzi runda naprawcza, także bez werdyktu LLM
  }
  // TASK-ORC-LINT-DELEGATION-001: tak samo czerwony `projectLint` z sondy bramki to NO_GO z naruszeniami, cause=code (runda naprawcza)
  if (finalProbe && finalProbe.projectLint === 'fail') {
    if (isGoVerdict(report.finalGate)) noteGateOverride(report, 'projectLint', round)
    report.finalGate = Object.assign({}, report.finalGate, {
      verdict: 'NO_GO',
      violations: (report.finalGate.violations || []).concat(lintRatchetViolations(finalProbe)),
    })
    if (!staleFinalReason) report.finalGate.cause = undefined
  }
  // ORC-180: i czerwony `depValidate` (granice warstw, dependency-cruiser) z sondy bramki: NO_GO z naruszeniami, cause=code, także przy GO LLM
  if (finalProbe && finalProbe.depValidate === 'fail') {
    if (isGoVerdict(report.finalGate)) noteGateOverride(report, 'depValidate', round)
    report.finalGate = Object.assign({}, report.finalGate, {
      verdict: 'NO_GO',
      violations: (report.finalGate.violations || []).concat(depValidateViolations(finalProbe)),
    })
    if (!staleFinalReason) report.finalGate.cause = undefined
  }
  // ORC-087: brak werdyktu przy wszystkich warstwach GO — pliki idą do stagingu z flagą przeglądu.
  // ORC-139: nieaktualne GO to NO_GO bez wiarygodnej oceny tego drzewa — nic nie idzie do `git add`
  if (!final && !staleFinalReason && !(finalProbe && (finalProbe.conformance === 'fail' || finalProbe.projectLint === 'fail' || finalProbe.depValidate === 'fail'))) report.stageForReview = stageableFiles(finalFiles, a.dirtyAtStart, allChangedFiles, deletedAll)
  // Bramka końcowa nie ma pętli retry (jeden strzał) — GO z niepustym unverified_scope nie może
  // więc "skonsumować próby" jak w decideVerdict(); jedyna bezpieczna reakcja to potraktować to
  // jak NO_GO, żeby uczciwie przyznana luka trafiła do człowieka zamiast do cichego stage'owania.
  // ORC-076 (docs/decisions/orchestrate-rule-history.md#orc-076): do 2026-09-29 ten blok nie
  // wołał decideVerdict() w ogóle i nie miał filtra self-admission (ORC-071) — KAŻDE szczere
  // przyznanie "poza zakresem tej bramki" (plik niezmieniony, sprawdzony tylko grepem; test
  // niewysyłany w binarce release) liczyło się identycznie jak realna, niedokończona
  // weryfikacja. Ten sam filtr co w decideVerdict(), zastosowany tu wprost.
  // ORC-079: dodatkowo filtr strukturalny (po ścieżce, nie po prozie) dla pliku analizy/task
  // tego przebiegu — patrz komentarz przy definicji filterOwnTaskArtifacts.
  // ORC-080: i filtr mechaniczny dla pozycji już adjudykowanych przez a.task.decisions —
  // patrz komentarz przy definicji filterAdjudicatedByDecision.
  const finalUnverifiedAll = Array.isArray(report.finalGate.unverified_scope)
    ? filterSelfAdmittedOutOfScope(filterOwnTaskArtifacts(filterAdjudicatedByDecision(report.finalGate.unverified_scope.filter(Boolean), a.task.decisions), a.task))
    : []
  // ORC-084: pozycje już zapisane przez warstwy jako znane luki (GO_WITH_GAPS) nie wymuszają NO_GO
  const knownSplit = filterKnownLayerGaps(finalUnverifiedAll, report.gaps)
  const finalUnverified = knownSplit.kept
  if (knownSplit.absorbed.length) report.finalGate.absorbed_gaps = knownSplit.absorbed
  if (finalGapsAcceptable(report.finalGate, finalUnverified, finalProbe)) {
    // ORC-098: zero naruszeń + zielona sonda silnika → GO z lukami, nie halt. Pliki idą do stagingu
    // z flagą przeglądu, luki do raportu (statusLine: „niesprawdzone fragmenty", „wymaga uważnego przeglądu").
    report.gaps.push({ layer: 'final-gate', items: finalUnverified })
    report.finalGate.gaps_accepted = finalUnverified
    report.stageForReview = stageableFiles(finalFiles, a.dirtyAtStart, allChangedFiles, deletedAll)
    log('bramka końcowa: GO z lukami (ORC-098) — checks zielone, zero naruszeń; luki w raporcie: ' + finalUnverified.join(', '))
  } else if (String(report.finalGate.verdict).toUpperCase() === 'GO' && finalUnverified.length) {
    // ORC-084: NO_GO wymuszone WYŁĄCZNIE przez unverified_scope (zero własnych naruszeń) —
    // pliki idą do stagingu z flagą „wymaga przeglądu"; człowiek i tak robi review przed commitem.
    if (!(report.finalGate.violations || []).length) {
      report.stageForReview = stageableFiles(finalFiles, a.dirtyAtStart, allChangedFiles, deletedAll)
      forcedGaps = finalUnverified
    }
    noteGateOverride(report, 'unverified-scope', round)
    report.finalGate.verdict = 'NO_GO'
    report.finalGate.cause = 'machine'
    report.finalGate.violations = (report.finalGate.violations || []).concat(
      'GO z niezweryfikowanym zakresem (unverified_scope), bramka końcowa nie ma retry: ' + finalUnverified.join(', ') +
      ' [sonda silnika: ' + finalProbeSummary(finalProbe) + '] (ORC-123)')
  }
  const fgNotGo = String(report.finalGate.verdict).toUpperCase() !== 'GO'
  if (fgNotGo && !report.finalGate.cause) report.finalGate.cause = 'code'
  // ORC-091: ustalenia bramki, które agent może naprawić sam — blokujące (cause=code, do 8 sztuk;
  // więcej to nie „łatwe poprawki") i drobne. Runda 1 → naprawa → przy blokujących ponowna bramka
  // (runda 2); same drobne: naprawa + sonda, bez ponownej bramki (werdykt zostaje).
  const minorFinal = a.autoFixMinor !== false ? collectMinor(report.finalGate) : []
  const blockingFinal = fgNotGo && report.finalGate.cause === 'code' && a.autoFixMinor !== false ? (report.finalGate.violations || []) : []
  if (round === 1 && (blockingFinal.length || minorFinal.length) && blockingFinal.length <= 8) {
    log('bramka końcowa: ' + blockingFinal.length + ' blokujących i ' + minorFinal.length + ' drobnych ustaleń — runda naprawcza (ORC-091)')
    const repaired = await repairFinalFindings(blockingFinal, minorFinal)
    if (repaired && blockingFinal.length) {
      report.finalGateRound1 = report.finalGate
      // E2: delta tylko za opcją `gateDelta: true` (--overrides); domyślnie runda 2 czyta całość jak dotąd
      const gateDelta = a.gateDelta === true && report.finalFix
        ? { files: report.finalFix.changedFiles || [], ruleIds: findingRuleIds(report.finalGateRound1 && report.finalGateRound1.findings) }
        : null
      roundExtra = finalRoundExtra(blockingFinal.concat(minorFinal), report.finalFix && report.finalFix.skipped, gateDelta)
      // ślad trybu w raporcie przebiegu: bez niego runy A (pełna runda 2) i B (delta) nie dają się odróżnić przy analizie kosztu
      if (gateDelta && gateDelta.files.length) report.finalGateDelta = { files: gateDelta.files.length, ruleIds: gateDelta.ruleIds }
      continue
    }
    // ORC-123: werdykt „NO_GO wymuszone samymi lukami" zapadł na sondzie SPRZED naprawy. Naprawa, która
    // wyleczyła czerwień (prettier, lint) i przeszła sondy warstw, nie uzdrawiała werdyktu — halt
    // zostawał mimo zielonego drzewa (marketing-hub TS-MH-026: prettier na 7 plikach, potem halt).
    // Ponowna sonda bramki końcowej + ta sama ocena luk co w ORC-098.
    if (repaired && !blockingFinal.length && forcedGaps && finalChecks.length) {
      let reprobe = null
      try {
        reprobe = await ask(
          buildProbePrompt(a, { id: 'final', checks: finalChecks, dirs: [], tests: false }),
          Object.assign({ label: 'final-checks-after-fix', maxTurns: DEFAULTS.probeTurns, schema: CHECKS_SCHEMA }, modelFor('probe')),
        )
      } catch (e) {
        reprobe = null
      }
      report.finalProbeAfterFix = reprobe
      if (finalGapsAcceptable({ verdict: 'GO', violations: [] }, forcedGaps, reprobe)) {
        report.finalGate.verdict = 'GO'
        report.finalGate.cause = undefined
        report.finalGate.violations = []
        report.finalGate.gaps_accepted = forcedGaps
        report.gaps.push({ layer: 'final-gate', items: forcedGaps })
        log('bramka końcowa: GO z lukami po naprawie (ORC-123) — ponowna sonda zielona; luki w raporcie: ' + forcedGaps.join(', '))
      } else {
        report.warnings = (report.warnings || []).concat('ponowna sonda bramki końcowej po naprawie: ' + finalProbeSummary(reprobe) + ' — halt zostaje (ORC-123)')
      }
    }
    const noopFix = report.finalFix && report.finalFix.noop && report.finalFix.noop.length
    if (!repaired && !blockingFinal.length && noopFix) {
      // ORC-103: drobiazgi nie zostały naprawione (implementer nic nie zapisał) — to nie jest naruszenie,
      // zostają w minorFindings dla człowieka; werdykt bramki bez zmian.
      report.minorFindings.push({ layer: 'final-gate', items: minorFinal })
    } else if (!repaired && !blockingFinal.length) {
      // naprawa drobiazgów zepsuła sondę — to nasze naruszenie, nie szum
      if (isGoVerdict(report.finalGate)) noteGateOverride(report, 'minor-repair-red', round)
      report.finalGate.verdict = 'NO_GO'
      report.finalGate.cause = 'code'
      report.finalGate.violations = (report.finalGate.violations || []).concat('naprawa drobnych ustaleń zostawiła czerwoną sondę lub implementer bez wyniku (patrz report.warnings)')
    }
  } else if (minorFinal.length) {
    report.minorFindings.push({ layer: 'final-gate', items: minorFinal })
  }
  if (String(report.finalGate.verdict).toUpperCase() !== 'GO') {
    log('ESCALATE_AND_HALT — bramka końcowa: ' + formatViolations(report.finalGate.violations))
    report.statusLine = statusLine(report, 'halt', { cause: report.finalGate.cause })
    return report
  }
  break
  }
}

// ── 5b. ORC-139: pieczęć końcowa. `verified` = drzewo, dla którego zapadł werdykt bramki końcowej;
// `sealed` = drzewo, które idzie do stagingu. Krok 4 komendy porównuje `sealed` z drzewem TUŻ PRZED `git add`
// (`scripts/orchestrate-tree-hash.mjs --check`, kod, nie model — poza cache silnika, więc łapie też zmianę
// między końcem Workflow a stagingiem). Rozjazd `verified` ≠ `sealed` oznacza, że po bramce drzewo zmieniła
// runda naprawcza silnika (ORC-091/ORC-123: poprawki drobne przechodzą sondy warstw, nie ponowną bramkę) —
// to zmiana zamierzona, ale jawna w raporcie, nie cicha.
if (treeBindingOn) {
  const sealed = await treeHash('final-tree-seal')
  const verified = (report.finalGate && report.finalGate.treeHash) || null
  Object.assign(report.treeHash, { verified, sealed, excludes: treeHashExcludes(a), postGateChanges: false })
  if (!sealed) {
    report.warnings = (report.warnings || []).concat('sonda hasha drzewa przed stagingiem bez wyniku — krok 4 nie potwierdzi, że staged kod to kod zweryfikowany (ORC-139)')
  } else if (verified && verified !== sealed) {
    report.treeHash.postGateChanges = true
    report.warnings = (report.warnings || []).concat('po werdykcie bramki końcowej drzewo zmieniła runda naprawcza silnika (' + verified.slice(0, 10) + ' → ' + sealed.slice(0, 10) + ') — poprawki przeszły sondy warstw, ale nie ponowną bramkę; przejrzyj je przed commitem (ORC-139)')
  }
}

// ── 6. wyjście: staged, NIE zacommitowane. Commit robi człowiek.
report.staged = stageableFiles(finalFiles, a.dirtyAtStart, allChangedFiles, deletedAll)
report.statusLine = statusLine(report, 'ok')
log('Gotowe. Stan: staged, not committed — ' + finalFiles.length + ' plików. Commit robi człowiek.')
return report
