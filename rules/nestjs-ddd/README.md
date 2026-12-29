# NestJS-DDD Coding Rules

Stack-specific, enforceable coding rules for the **nestjs-ddd** stack. Each file
is a concise ALWAYS/NEVER contract distilled from the canonical pattern it links
to under `patterns/`. Read these BEFORE implementing; consult the full pattern
(and its `_summary.md` rule card with rule IDs) when you need rationale or examples.

These rules complement — they do not replace — `rules/common/` (immutability,
file organization, error handling) and `rules/typescript/`.

## Core invariants (apply across all files)

- **Domain is PURE** — no `infrastructure/`/`application/` imports, no thrown exceptions.
- **`Result<T>` always** — failure is typed data, never an exception, in domain + application.
- **Immutability** — new objects, never mutate; private fields, getters only.
- **Verify base classes** — `AggregateRoot`, `BaseEntity`, `BaseValueObject`.
- **NestJS DI** — `@Inject()` on every dependency; register handlers in `providers[]` / `onModuleInit`.
- **Cross-context** — only via ACL Registry or domain events (dot-notation EVENT_NAME enum as SSoT).
- **`BUSINESS_RULES.yaml`** — keep in sync with code whenever an invariant changes.
- **New `D_`-prefixed error class ⇒ mapper entry, same PR** — a new domain error and its context `IDomainErrorMapper` registration are ONE change, not two (see [error-mapper.md](./error-mapper.md); 72-class gap found repo-wide 2026-07 when this wasn't followed).

## Index

| Rule | One-liner | Full pattern |
|------|-----------|--------------|
| [aggregate.md](./aggregate.md) | Aggregate roots: factories, Result, sync, event emission with GDPR segregation. | `patterns/domain/aggregate-pattern.md` |
| [entity.md](./entity.md) | Entities: identity-based equality, no events, pure & sync (entity ≠ aggregate). | `patterns/domain/entity-pattern.md` |
| [value-object.md](./value-object.md) | Value objects: immutable, format-only validation, equality components. | `patterns/domain/value-object-pattern.md` |
| [domain-service.md](./domain-service.md) | Stateless cross-aggregate/policy logic; takes domain objects, returns Result. | `patterns/domain/domain-service-pattern.md` |
| [result-pattern.md](./result-pattern.md) | `Result<T>` everywhere — zero throw in domain, explicit failure propagation. | ADR-0013 (across domain + application patterns) |
| [repository.md](./repository.md) | Ports + mappers, event dispatch on save, `eventMap` enum SSoT, optimistic locking. | `patterns/infrastructure/repository-pattern.md` |
| [acl-registry.md](./acl-registry.md) | Cross-context only via ACL Registry or events; no cross-BC imports. | `patterns/architecture/acl-registry-pattern.md` |
| [application-handlers.md](./application-handlers.md) | Command/query handlers: orchestration only, `@Inject()`, auto-discovery, userId from context. | `patterns/application/command-handler-pattern.md`, `query-handler-pattern.md` |
| [geo-spatial-query.md](./geo-spatial-query.md) | PostGIS: predicate class dictates cast + index; catalogue before EXPLAIN; spatial predicate is access control. | `patterns/infrastructure/geo-spatial-query-pattern.md` |
| [cli-runner.md](./cli-runner.md) | Jednorazowy job bez HTTP/crona: osobny program na job w lekkim module CLI (nie `AppModule`), port zbindowany tam, nie w module kontekstu; błąd = kod ≠ 0; DRY_RUN/CONFIRM sprawdzane w procesie (distroless); wyzwalacz ustalony w analizie. Punkty `[cel]` czekają na spike nest-commander. | `patterns/infrastructure/cli-runner-pattern.md` (experimental, project-specific: juz-ide-api; ADR-0133) |
| [feature-flags.md](./feature-flags.md) | Flagi w każdej nowej pracy: prawne/eksperymentalne/niedokończone domyślnie OFF, deklaracja w kontekście, odczyt przez port przy każdym użyciu. | juz-ide-api ADR-0288 |
| [error-mapper.md](./error-mapper.md) | New `D_` error class ⇒ mapper entry same PR; `switch(errorCode)` covers every real code; guardian coverage test mandatory. | `patterns/cross-layer/domain-errors-pattern.md` (Anti-Pattern 5), `error-handler-chain-pattern.md` |

## Related patterns not (yet) given a dedicated rule file

- Domain events — `patterns/domain/domain-event-pattern.md` (covered inline by aggregate.md; see its rule card for the full event contract).
- Specifications & policies — `patterns/domain/specification-policy-pattern.md`.
- Mappers — `patterns/infrastructure/mapper-pattern.md` (covered inline by repository.md).
- Application services / sagas — `patterns/application/application-service-pattern.md` (covered inline by application-handlers.md).
- Controller schema — `patterns/infrastructure/controller-schema-pattern.md`.
- Audit handlers — `patterns/application/audit-handler-pattern.md`.
- Quote / price-lock (TTL + policyVersion, consume-at-commit) — `patterns/application/quote-reservation-pattern.md` (card: `quote-reservation-pattern_summary.md`).
- Configuration-as-data policy aggregate (cross-row Specifications for admin-editable pricing/limits) — `patterns/domain/config-policy-aggregate-pattern.md` (card: `config-policy-aggregate-pattern_summary.md`).
