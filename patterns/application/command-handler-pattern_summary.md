# Command Handler — Rule Card

**Tags**: "api:app"
<!-- Egzekwowalne streszczenie command-handler-pattern.md. WIĄŻĄCE dla implementacji.
     Pełny wzorzec (kontekst, uzasadnienie, przykłady): command-handler-pattern.md
     Verifier sprawdza KAŻDĄ regułę z ID poniżej i cytuje ją przy naruszeniu. -->

**Layer**: Application · **Applies to**: `*.handler.ts` w `**/application/commands/`
**Base**: `BaseCommandHandler<Command, Result<DTO, Error>>` · **Decorators**: `@Injectable()`, `@CommandHandler(CommandClass)`
**ADR**: 0012, 0013, 0021, 0035, 0117, 0119

## MUST
- **CH1** — extends `BaseCommandHandler<Command, Result<DTO, Error>>`.
- **CH2** — oba dekoratory obecne: `@Injectable()` i `@CommandHandler(CommandClass)`.
- **CH3** — WSZYSTKIE zależności przez konstruktor z `@Inject()` (logger, requestContext, redactionService, repozytoria, serwisy).
- **CH4** — userId WYŁĄCZNIE z `this.requestContext.getUserId()` — NIGDY z pola command (ADR-0021). Wyjątek: komenda SYSTEMOWA spełniająca wszystkie warunki z N1.
- **CH5** — `executeBusinessLogic()` zwraca `Result<DTO, Error>` — NIGDY nie rzuca wyjątku. Dotyczy CAŁEGO pliku handlera: także metod prywatnych i helperów wołanych z `executeBusinessLogic` (przeniesienie `throw` do metody pomocniczej nie czyni go legalnym; juz-ide-api-1 ChangePasswordHandler: 12 `throw` w jednej prywatnej metodzie). Uzasadniony wyjątek wymaga komentarza `// THROW-EXCEPTION: <powód>` nad linią albo wpisu w `.claude/conformance.json`; komentarz w kodzie o treści „callback wymaga wyjątków" NIE jest wyjątkiem. Egzekwuje to `tools/conformance` (ratchet względem HEAD).
- **CH6** — handler to CZYSTA ORKIESTRACJA: załaduj dane → stwórz VO → wywołaj fabrykę agregatu → zapisz → zwróć DTO.
- **CH7** — cross-context wywołania WYŁĄCZNIE przez `aclRegistry.getGlobalRequired<ILocalInterface>('context-name')` z lokalnym interfejsem ACL.
- **CH8** — transakcja obsługiwana przez `@Transactional` dziedziczone z `BaseCommandHandler` — auto-commit i auto-rollback.
- **CH9** — telemetria: `getOperationName()` i `getBoundedContext()` muszą być zaimplementowane.
- **CH10** — handler dodany do tablicy `providers` w module — wystarczy do auto-discovery przez `VytchesExplorerService`. Plik `*.module.ts` leży poza `application/`: gdy zakres warstwy go nie obejmuje, NIE edytuj go (ORC-042) — wpisz w raporcie, że rejestracja czeka na warstwę z modułem w zakresie (`infrastructure` lub jednostka wiringu); weryfikator warstwy `application` liczy to jako lukę (`unverified_scope`), nie jako naruszenie CH10.
- **CH11** — jeśli `executeBusinessLogic()`/`prepare()` ma WIĘCEJ NIŻ JEDNĄ gałąź warunkową tworzącą/finalizującą TEN SAM agregat (np. `if (command.location) {...} else {...}`), każdy obowiązkowy side-effect (audit call, side-channel repo write typu `setTag`, event emission, token confirm/release) MUSI wystąpić w KAŻDEJ gałęzi, w tym samym miejscu cyklu życia. Weryfikuj przez zestawienie side-effectów obu gałęzi obok siebie — czytanie jednej gałęzi osobno tego nie złapie.
- **CH12** — operacja zewnętrzna wymagająca kompensacji na porażkę (np. rezerwacja tokenów) MUSI wykonać się w `executeBusinessLogic()` (rdzeń transakcyjny), NIGDY w `prepare()` (ADR-0119 B4). `compensate(command, prepared, error)` — hak wołany PO rollbacku — nigdy się nie odpala, gdy porażka jest WEWNĄTRZ `prepare()`, więc nic zarezerwowanego tam nie ma kanału do zwolnienia.
- **CH13** — kompensowalna rezerwacja MUSI iść przez `CompensationStack.acquire(label, acquire, compensate)` z `@vytches/ddd-resilience` — NIGDY jako ręczne pola `tokenReservationId`/`compensationReason`. `prepare()` seeduje `stack: null`; `executeBusinessLogic()` tworzy `CompensationStack.create()` i woła `.acquire()` tuż przed rezerwacją; `compensate()` woła `stack.unwind()` na TYM SAMYM obiekcie `prepared`.
- **CH14** — ACL WRITE do kontekstu in-process (np. `ensurePhoneVerifiedCapability`) woła się w `executeBusinessLogic()` — dołącza do tej samej transakcji CLS, rollback go cofa, `compensate()` zbędne. `prepare()` jest dla ACL READ z zewnętrznym I/O/timeoutem i ACL poza procesem.

## MUST NOT
- **N1** — ❌ `userId` w klasie Command — userId pochodzi z JWT (RequestContext), nie z body (luka bezpieczeństwa, ADR-0021).
  **Wyjątek: komenda SYSTEMOWA** (uruchamiana przez integration event / kaskadę Art. 17 / procesor BullMQ, bez żądania HTTP, więc bez `RequestContext`) może mieć `ownerUserId` w konstruktorze — nośnikiem jest identyfikator ze zdarzenia. WSZYSTKIE warunki: (a) handler NIE czyta userId z `requestContext` (ani jako fallback) — jedyny id to podmiot z payloadu zdarzenia, zwalidowany (zły format → `Result.fail`/pominięcie, nie `throw`); (b) komenda jest wołana WYŁĄCZNIE z event handlera/procesora, nigdy z kontrolera ani ścieżki osiągalnej z uwierzytelnionego żądania HTTP — klasa oznaczona `@internal system-scoped` z uzasadnieniem w nagłówku pliku; (c) test guardiana L1 „no-controller-import” (CI pada, gdy klasa komendy występuje w `*.controller.ts` lub w plikach produkcyjnych `src/app/`; przykład: `erase-service-provider-owner-content-no-controller-import.guardian.spec.ts`, juz-ide-api-5). Komenda z żądania użytkownika nadal NIGDY nie niesie userId.
- **N2** — ❌ logika domenowa w handlerze (walidacja wieku, reguły biznesowe) — należy do agregatu/specyfikacji.
- **N3** — ❌ `throw` gdziekolwiek w pliku handlera (w `executeBusinessLogic` ORAZ w metodach prywatnych/helperach, które z niej wołasz) — zawsze `Result.fail(error)`.
- **N4** — ❌ ręczne zarządzanie transakcją (`beginTransaction`, `commit`, `rollback`) — `@Transactional` obsługuje to automatycznie.
- **N5** — ❌ bezpośredni import z innego kontekstu (`@contexts/other-context/...`) — wymagane ACL Registry.
- **N6** — ❌ ręczne `commandBus.register()` ani injekcja `CommandBus` w module — auto-discovery przez `@CommandHandler`.
- **N7** — ❌ brak `@Inject()` przy dowolnej zależności konstruktora.
- **N8** — ❌ dodanie obowiązkowego side-effectu (audit, tag, event, token confirm/release) tylko do gałęzi aktualnie edytowanej, gdy handler ma ≥2 gałęzie tworzące/finalizujące ten sam agregat — patrz CH11.
- **N9** — ❌ rezerwacja zasobu zewnętrznego wymagającego `compensate()` na porażkę, wywołana WEWNĄTRZ `prepare()` — brak kanału do jej cofnięcia, gdy TA konkretna rezerwacja zawiedzie (patrz CH12).
- **N10** — ❌ wołanie `stack.acquire()` na instancji `CompensationStack`, na której `unwind()` już się zakończył — wpis jest przyjęty po cichu i NIGDY skompensowany (jednorazowa zatrzaskująca się instancja). Nowy przepływ = nowy `CompensationStack.create()`.
- **N11** — ❌ ręcznie napisane pola `tokenReservationId`/`compensationReason` w nowym handlerze zamiast `CompensationStack` — to kształt, który ten mechanizm zastąpił (2 z 10 handlerów miały niekompletne ścieżki zwolnienia przed migracją).
- **N12** — ❌ `@InjectQueue`, `import … from 'bullmq'` / `'@nestjs/bullmq'` w handlerze komendy lub zapytania — kolejkuj przez port (Symbol + interfejs w `application/`, adapter w module/`infrastructure/`); pełny zestaw reguł: karta `command-handler-queue-port-pattern_summary.md` (QP1–QP6). Wyjątek: `// QUEUE-EXCEPTION: <powód>`.

## Minimal correct skeleton
```ts
import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler, Result } from '@vytches/ddd';
import { BaseCommandHandler } from '@shared/application/base/base-command-handler';
import { ACL_REGISTRY_SERVICE, type ACLRegistryService } from '@shared/infrastructure/acl';
import { ILoggerService, LOGGER_SERVICE } from '@shared/infrastructure/logging';
import { RequestContextService } from '@shared/infrastructure/request-context';
import { XxxAggregate } from '../../../domain/aggregates/xxx.aggregate';
import { XxxDomainError } from '../../../domain/errors/xxx.error';
import type { IXxxCommandRepository } from '../../../domain/repositories/xxx-command.repository';
import { XxxValueObject } from '../../../domain/value-objects';
import type { XxxDto } from '../../dto/xxx.dto';
import { XxxCommand } from './command';

// ✅ Lokalny interfejs ACL — NIGDY nie importuj z innego kontekstu (CH7/N5)
interface IExternalContextAPI {
  getData(id: string): Promise<{ value: string }>;
}

@Injectable()                       // CH2
@CommandHandler(XxxCommand)         // CH2
export class XxxHandler extends BaseCommandHandler<
  XxxCommand,
  Result<XxxDto, XxxDomainError>
> {
  constructor(
    @Inject(LOGGER_SERVICE) logger: ILoggerService,              // CH3
    @Inject(RequestContextService) requestContext: RequestContextService, // CH3
    @Inject(REDACTION_SERVICE) redactionService: RedactionService,
    @Inject(XXX_COMMAND_REPOSITORY)                              // CH3, N7
    private readonly repository: IXxxCommandRepository,
    @Inject(ACL_REGISTRY_SERVICE)
    private readonly aclRegistry: ACLRegistryService,
  ) {
    super(logger, requestContext, redactionService);
  }

  protected getOperationName(): string { return 'XxxOperation'; }  // CH9
  protected getBoundedContext(): string { return 'XxxContext'; }   // CH9

  public async executeBusinessLogic(
    command: XxxCommand
  ): Promise<Result<XxxDto, XxxDomainError>> {
    // Krok 1: userId z RequestContext — NIGDY z command (CH4/N1)
    const userId = this.requestContext.getUserId();
    if (!userId) return Result.fail(XxxDomainError.authenticationRequired()); // N3

    // Krok 2: cross-context przez ACL (CH7/N5)
    const externalACL = this.aclRegistry.getGlobalRequired<IExternalContextAPI>('external-context');
    const externalData = await externalACL.getData(userId);

    // Krok 3: tworzenie VO (format waliduje VO, nie handler — N2)
    const voResult = XxxValueObject.create(command.value);
    if (voResult.isFailure) return Result.fail(voResult.error as XxxDomainError);

    // Krok 4: wywołanie fabryki agregatu — reguły biznesowe tu (CH6/N2)
    const aggResult = XxxAggregate.create(userId, voResult.value);
    if (aggResult.isFailure) return Result.fail(aggResult.error);

    // Krok 5: persist — transakcja auto przez BaseCommandHandler (CH8/N4)
    await this.repository.save(aggResult.value);

    // Krok 6: mapuj do DTO i zwróć (CH5)
    return Result.ok({ id: aggResult.value.id.value });
  }
}
```

## Verifier — najczęstsze naruszenia → VETO
| Symptom w kodzie | Złamana reguła |
|---|---|
| `command.userId` lub `userId` jako pole Command (poza komendą SYSTEMOWĄ spełniającą warunki wyjątku z N1) | N1 |
| Komenda SYSTEMOWA z `ownerUserId` BEZ testu guardiana „no-controller-import”, BEZ `@internal system-scoped`, wołana z kontrolera albo handler czytający `requestContext.getUserId()` | N1 / CH4 (wyjątek niespełniony) |
| walidacja biznesowa (`if age < 16`) w handlerze | N2 |
| `throw new ...` / `throw error` gdziekolwiek w pliku handlera (też w metodzie prywatnej) | N3 / CH5 |
| `@InjectQueue(` / `from 'bullmq'` / `from '@nestjs/bullmq'` w handlerze komendy lub zapytania | N12 / QP1 |
| `beginTransaction()` / `commit()` / `rollback()` ręcznie | N4 |
| `import { ... } from '@contexts/other-context/...'` | N5 |
| `commandBus.register(...)` w module | N6 |
| brak `@Inject()` przy zależności konstruktora | N7 |
| brak `@CommandHandler(CommandClass)` lub `@Injectable()` | CH2 |
| handler nie rozszerza `BaseCommandHandler` | CH1 |
| brak `getOperationName()` lub `getBoundedContext()` | CH9 |
| ≥2 gałęzie tworzące ten sam agregat, side-effect (setTag/audit/event/token confirm) obecny tylko w jednej | CH11 / N8 |
| rezerwacja/side-effect-do-kompensacji wołane wewnątrz `prepare()` | CH12 / N9 |
| pole `tokenReservationId`/`compensationReason` zamiast `CompensationStack` | CH13 / N11 |
| `stack.acquire()` wywołane po `stack.unwind()` na tej samej instancji | N10 |

**Pełny wzorzec**: [`command-handler-pattern.md`](./command-handler-pattern.md)
