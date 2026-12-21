---
id: DEV-anz-gate-input-missing
status: proposed
resolution: >
  Plik decisions-index.json istniał, więc to nie ANZ-GATE-INPUT-MISSING: gałąź
  refactor/TS-SEC-MAP-GROUP-PIN-001 była 5 commitów za origin/develop, a indeks
  (gitignorowany, budowany z drzewa roboczego) nie miał BDR-081..084. Naprawione
  2026-10-18 w silniku: scripts/index-decisions.mjs ostrzega na stderr o wpisach
  rejestru obecnych tylko na origin/develop lub origin/main (ANL-012,
  uzupełnienie w orchestrate-rule-history.md). W projekcie: merge/rebase na
  develop i ponowne index-decisions.mjs. 2026-10-21 marketing-hub (TS-MH-022):
  kolekcja code_marketing_hub była w knowledge.json, ale nie w Qdrancie —
  dopisana do reseed.config.json (origin/develop, apps/api/src, apps/web/src,
  packages/contracts/src, libs) i zaindeksowana (2380 fragmentów), retrieve_code
  działa. 2026-10-22 iam (TS-SSO-065): kolekcji code_iam nie było w
  reseed.config.json — dopisana (origin/develop, src) i zaindeksowana (1923
  fragmenty). Otwarta zostaje część aegis-flow (brak docs/adr/ — decyzja
  projektu). 2026-10-23 aegis-flow (TS-001): knowledge.json deklaruje
  code_aegis_flow, ale kolekcji nie ma w reseed.config.json, a runtime.yml nie
  ma knowledge.collection (ANL-009). Projekt jest w Pythonie (app, engine,
  daemon), więc wymaga decyzji, które katalogi indeksować; wpisać kolekcję i
  blok knowledge albo świadomie zostać bez RAG. 2026-10-23 juz-ide-api-2
  (TS-SEC-SP-LOCATION-001): BDR-090 ma supersedes: [BDR-083, BDR-089], a
  uchylane wpisy mają superseded_by: null, więc indeks dawał im
  needs_scope_check=false. index-decisions.mjs wyprowadza teraz odwrotne
  powiązanie (needs_scope_check, superseded_by_inferred, ⚠uchylany w briefie,
  problems.supersedes_not_reciprocated). Lista BDR w runtime.yml (rozwinięty
  glob docs/decisions/*) odświeżona materialize-runtime 2026-10-24. 2026-10-24
  aegis-flow (TS-007): to samo co 2026-10-23 TS-001, brak knowledge.collection w
  runtime.yml; czeka na decyzję, które katalogi projektu w Pythonie
  zaindeksować. 2026-10-28 grant-flow (TS-PROJ-WRITEOWN-002): brak pliku taska.
  ANL-052 (2026-10-29): raport zaczyna się od linii „Brak pliku zadania",
  artefakt ma sekcję „Źródła zakresu"; reguła tylko w prompcie.
trigger: analyze_gate
category: config
sources:
  - analyze
rule_ref: ANZ-GATE-INPUT-MISSING
first_seen: 2026-10-17
last_seen: 2026-12-15
occurrences: 19
projects:
  - juz-ide-api-2
  - aegis-flow
  - marketing-hub
  - iam
  - my-intelligence
  - grant-flow
  - juz-ide-mobile-app-2
  - juz-ide-mobile-app-1
  - juz-ide-api-8
  - juz-ide-api-4
  - juz-ide-mobile-app-3
reopened_at: 2026-10-20
reopened_from_status: promoted
---

# DEV-anz-gate-input-missing

## Occurrences

- 2026-12-15 juz-ide-api-2 (TS-ARCH-CONSISTENCY-AUDIT-001) — Korpus slotu strategy-fit w runtime.yml starszy niż drzewo: resolve-params drift true, 364 w migawce vs 373 na żywo (BDR-383, 384, 410 brak w migawce); zalecane materialize-runtime.mjs.
- 2026-12-13 juz-ide-mobile-app-3 (APP-GLOBAL-ERRORS-001) — stage threat-model: when 'auth|pii|cross_context|public_api' nie trafia w zadanie o mapowaniu bledow dotykajace sciezki 401 i wylogowania (runtime.yml analyze.panel); potraktowane jak trafienie wg ANL-020; luka w regexie
- 2026-12-08 juz-ide-mobile-app-1 (CONTENT-REPORT-CATEGORY-001) — verify-answer-sources odrzuca BRAND.md jako źródło (spoza lookup_order i kanonu), choć blok ./brand uznaje go za źródło prawdy; brak governance.canon w runtime.yml
- 2026-12-02 juz-ide-api-4 (TS-GDPR-ENGAGEMENT-ACTIONS-ERASURE-001) — Stage threat-model: wyrażenie when: nie zawiera słów anonimizacja/art. 17/usunięcie konta, zadanie o czyszczeniu danych po art. 17 trafiło tylko przez ryzyko PII (luka w regexie).
- 2026-11-12 juz-ide-api-8 (TS-TOOLING-HANDLER-NO-THROW-001) — runtime.yml: warstwa application i final_gate mają check 'conformance' (bramka z tools/conformance), a w projekcie tools/ zawiera tylko lint-ddd; brak tools/conformance i .claude/conformance.json (potwierdzone ls tools). Check conformance nie może się wykonać albo da fałszywy wynik
- 2026-11-08 juz-ide-mobile-app-2 (STATE-SESSION-RESET-DASHBOARD-001) — knowledge.json wskazuje kolekcję code_juz_ide_mobile_app_2, której nie ma w indeksie knowledge-retriever (dostępne m.in. code_juz_ide_mobile_app); runtime.yml bez knowledge.collection; RAG pominięty
- 2026-11-08 juz-ide-api-2 (TS-INFRA-MIGRATION-ORDER-GUARD-001) — Pole instruction z verify-answer-sources zwraca 'ok 2,3,4 · 1: odpowiedź' z separatorem '·', którego własny parser --reply nie rozumie (całość trafia do unparsed, wszystkie pytania w hold); działa separator ';'. Dodatkowo runtime.yml analyze.resolve.resolution_sink nie ma klucza tech, więc odpowiedzi domain: tech nie mają ścieżki utrwalenia (ANL-058)
- 2026-11-08 juz-ide-mobile-app-1 (STATE-CACHE-HONOR-NO-STORE-001) — knowledge.json wskazuje kolekcję code_juz_ide_mobile_app_1, której nie ma w Qdrant (istnieje code_juz_ide_mobile_app); runtime.yml nie ma knowledge.collection. retrieve_code zwraca błąd, RAG pominięty.
- 2026-11-08 juz-ide-mobile-app-1 (MOBILE-API-ALIGN-002) — knowledge.json wskazuje kolekcje code_juz_ide_mobile_app_1, ktora nie istnieje na serwerze retrieve_code (istnieje code_juz_ide_mobile_app, indeks z 2026-09-07)
- 2026-11-08 juz-ide-mobile-app-2 (TRUSTLEVEL-SOURCE-AUDIT-001) — runtime.yml/knowledge.json wskazuje kolekcję RAG code_juz_ide_mobile_app_2, której nie ma w indeksie (istnieje code_juz_ide_mobile_app); retrieve_code zwraca błąd, analiza poszła na celowanym grepie
- 2026-10-28 grant-flow (TS-PROJ-WRITEOWN-002) — /analyze TS-PROJ-WRITEOWN-002 wystartował bez pliku project-orchestration/tasks/TS-PROJ-WRITEOWN-002*.md (KANBAN i dwie zatwierdzone analizy tylko go wspominają jako 'TO TRZEBA STWORZYĆ'); zakres odtworzono z analiz UI-009/UI-010, bramka wejścia nie ostrzega o braku taska
- 2026-10-25 my-intelligence (TS-071) — knowledge.json wskazuje kolekcję code_my_intelligence, której nie ma w indeksie retrieve_code (dostępne: code_ai_gateway, code_grant_flow, ... bez my-intelligence); runtime.yml nie ma sekcji knowledge
- 2026-10-24 aegis-flow (TS-007) — runtime.yml bez sekcji knowledge.collection: ANL-009/ANL-010 wymagają kolekcji RAG, więc analiza zapisała rag: skipped; mcp knowledge-retriever dostępny w sesji
- 2026-10-23 juz-ide-api-2 (TS-SEC-SP-LOCATION-001) — decisions-index.json: needs_scope_check=false i scope=null dla BDR-083/089/090/096 mimo częściowych uchyleń opisanych w nagłówkach BDR; korpus strategy-fit w runtime.yml kończy się na BDR-090 (drift do BDR-099)
- 2026-10-23 aegis-flow (TS-001) — runtime.yml nie ma bloku knowledge.collection (ANL-009), a .claude/config/knowledge.json ma collection=code_aegis_flow; RAG pominięty w TS-001 (rag: skipped), ta sama luka co w TS-004
- 2026-10-22 iam (TS-SSO-065-admin-allowlist-sciezek) — knowledge.json wskazuje kolekcję code_iam, której nie ma w indeksie MCP (retrieve_code zwraca błąd); runtime.yml nie ma knowledge.collection — RAG niedostępny dla projektu iam
- 2026-10-21 marketing-hub (TS-MH-022) — runtime.yml knowledge.collection=code_marketing_hub nie istnieje w daemonie knowledge-retriever (dostępne: code_ai_gateway, code_grant_flow, code_juz_ide_api, ...); retrieve_code zwraca ERROR, analiza bez RAG kodu
- 2026-10-20 aegis-flow (TS-003) — CLAUDE.md (Documentation) wskazuje docs/adr/, a katalog nie istnieje; TS-003 wymaga decyzji w ADR (MVP tokeny vs OIDC), analiza nie ma gdzie sprawdzić precedensu ani wskazać numeru kolejnego ADR
- 2026-10-17 juz-ide-api-2 (TS-SEC-MAP-GROUP-PIN-001) — decisions-index.json nie zawiera BDR-081..084: galaz refactor/TS-SEC-MAP-GROUP-PIN-001 jest 5 commitow za origin/develop, bramka decision-gate dziala na nieaktualnym indeksie
