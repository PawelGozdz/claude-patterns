# Repository Pattern

**Tags**: "api:data-access"
**Level**: exhaustive
**Layer**: Infrastructure
**Status**: production

**Rule card**: [`repository-pattern_summary.md`](./repository-pattern_summary.md) (RP1-RP12, N1-N7) — that
card is what gets injected into implementer prompts; this file is the reasoning behind it.

## When to Use

**Use this pattern for:**
- ✅ any class that reads or writes aggregate state through Kysely — command side (`*-command-kysely.repository.ts`) and query side (`*-query-kysely.repository.ts`) alike
- ✅ deciding which of the two shapes a new repository takes (write-side inherits `BaseKyselyRepository`, read-side does not — see the decision tree below)
- ✅ wiring optimistic locking, upsert configuration and `TransactionHost` into a write-side repository
- ✅ cron jobs, schedulers and application services that need aggregate data — they go through the repository port, never through a raw DB client (RP12/N7)

**Do NOT use for:**
- ❌ the `eventMap` reconstruction rules specifically — that is `repository-events-pattern.md`, which this pattern references rather than repeats
- ❌ domain ↔ persistence conversion detail — that is `mapper-pattern.md`; here the mapper is only injected and called
- ❌ PostGIS/spatial predicates and index-shape matching — that is `geo-spatial-query-pattern.md`
- ❌ outbox delivery and cross-context publication — that is `transactional-outbox-pattern.md` and `integration-event-pattern.md`

## 🎯 Problem

**Challenges with repository implementation**:
- Code duplication across repositories → 80% duplicate code in auth repositories
- Manual transaction management → database connection pool exhaustion
- Missing optimistic locking → concurrent modification bugs
- Inconsistent event handling → missing eventMap registration causes runtime errors
- Manual version tracking → race conditions in high-concurrency scenarios
- No separation of read/write concerns → inefficient queries

**Real-world pain points**:
- **Production bug (2025-12-25)**: Missing event in eventMap → `TypeError: event.getChangeReason is not a function`
- **Performance issue**: Loading aggregate for read queries → 10x slower than read models
- **Concurrency bug**: Two users editing same comment → lost update (no optimistic locking)
- **Memory leak**: Forgot to commit transaction → database connection pool exhausted after 50 requests

---

## ✅ Solution

**Repository pattern with**:
- **BaseKyselyRepository** extension → eliminates 80% code duplication
- **CQRS separation**: Command repositories (write) vs Query repositories (read)
- **Optimistic locking**: aggregate_versions table join pattern
- **Event handling**: 3-layer protection (imports, eventMap, verification test)
- **Upsert pattern**: Configurable conflict resolution
- **Mapper integration**: Type-safe toDomain() / toPersistence()
- **Transaction management**: TransactionHost automatic handling
- **Result pattern**: Return `Result<T, Error>` for all operations

---

## 🔧 Implementation

### Example 1: CommentCommandKyselyRepository (Write-Side)

**File**: `src/contexts/engagement/infrastructure/repositories/comment-command-kysely.repository.ts` (~250 lines)

**Key characteristics**:
- Extends BaseKyselyRepository
- 3-layer event protection (imports, eventMap, verification test)
- Optimistic locking via aggregate_versions join
- Upsert with conflict resolution
- TransactionHost for automatic transaction management

```typescript
import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterKysely } from '@nestjs-cls/transactional-adapter-kysely';
import { IEnhancedEventDispatcher, IEventPersistenceHandler, Result } from '@vytches/ddd';
import { sql } from 'kysely';

import type { Database } from '@shared/database/types/database.types';
import { ProjectDomainEvent } from '@shared/domain/events/project-domain-event.base';
import {
  BaseKyselyRepository,
  EVENT_PERSISTENCE_HANDLER_TOKEN,
  UNIVERSAL_EVENT_DISPATCHER_TOKEN,
  type IRepositoryConfig,
} from '@shared/infrastructure';
import { SystemCryptoService } from '@shared/infrastructure/security/system-crypto.service';

import { CommentAggregate } from '../../domain/aggregates/comment.aggregate';

// ========================================
// Layer 1: Comprehensive Event Imports (ALL events from context)
// ========================================
import {
  CommentCreatedEvent,
  CommentDeletedEvent,
  CommentEditedEvent,
  CommentModeratedEvent,
} from '../../domain/events';
import type { ICommentCommandRepository } from '../../domain/repositories/comment-command.repository';
import { CommentRepositoryError } from '../../domain/repositories/comment-command.repository';
import { CommentId, NestingLevel } from '../../domain/value-objects';

import { CommentAggregateMapper } from './mappers/comment-aggregate.mapper';

/**
 * Kysely-based implementation of Comment Command Repository
 *
 * Performance targets:
 * - findById() operations <5ms
 * - Save operations with event handling <10ms
 * - getParentInfo() <5ms (for reply validation)
 */
@Injectable()
export class CommentCommandKyselyRepository
  extends BaseKyselyRepository<CommentAggregate, CommentRepositoryError, 'engagement_comments'>
  implements ICommentCommandRepository
{
  private readonly commentMapper: CommentAggregateMapper;

  constructor(
    // 1. ✅ TransactionHost for automatic transaction management
    @Inject(TransactionHost) txHost: TransactionHost<TransactionalAdapterKysely<Database>>,

    // 2. ✅ Mapper for toDomain() / toPersistence()
    @Inject(CommentAggregateMapper) mapper: CommentAggregateMapper,

    // 3. ✅ Event handling infrastructure
    @Inject(UNIVERSAL_EVENT_DISPATCHER_TOKEN) eventDispatcher: IEnhancedEventDispatcher,
    @Inject(EVENT_PERSISTENCE_HANDLER_TOKEN) eventPersistenceHandler: IEventPersistenceHandler,

    // 4. ✅ GDPR crypto for PII encryption
    @Inject(SystemCryptoService) systemCrypto: SystemCryptoService
  ) {
    super('engagement_comments', txHost, mapper as any, eventDispatcher, eventPersistenceHandler, systemCrypto);
    this.commentMapper = mapper;
  }

  // ========================================
  // BaseKyselyRepository Implementation
  // ========================================

  /**
   * Implementation of createQueryWithVersionJoin for optimistic locking
   *
   * Joins engagement_comments with engagement_aggregate_versions to get current_version.
   * Single query approach eliminates N+1 issues.
   *
   * NOTE: the version table is **per bounded context**:
   *   - auth_aggregate_versions
   *   - engagement_aggregate_versions
   *   - geographic_auth_aggregate_versions
   *   - neighborhood_economy_aggregate_versions
   *   - etc.
   *
   * Never use a single shared `aggregate_versions` table — that creates cross-context
   * write contention and makes migrations riskier. See "Per-Context Version Table" section below.
   */
  protected createQueryWithVersionJoin() {
    return this.getDb()
      .selectFrom('engagement_comments')
      .leftJoin('engagement_aggregate_versions', join =>
        join.onRef('engagement_aggregate_versions.aggregate_id', '=', sql`engagement_comments.id::varchar`)
      )
      .selectAll('engagement_comments')
      .select(['engagement_aggregate_versions.current_version']);
  }

  /**
   * Create CommentRepositoryError for type-safe error handling
   */
  protected createRepositoryError(
    message: string,
    operation?: string,
    _cause?: unknown
  ): CommentRepositoryError {
    return CommentRepositoryError.persistenceError(`${operation}: ${message}`);
  }

  /**
   * Repository configuration for upsert behavior
   *
   * Defines:
   * - conflictColumns: Columns used for conflict detection (usually ['id'])
   * - updateColumns: Columns updated on conflict (excludes immutable fields)
   * - insertOnlyColumns: Columns set ONLY on insert (created_at, id, etc.)
   */
  protected getRepositoryConfig(): IRepositoryConfig<Database['engagement_comments']> {
    return {
      conflictColumns: ['id'], // Primary key for conflict detection

      // Update these fields on conflict (mutable)
      updateColumns: [
        'content',
        'content_hash',
        'moderation_status',
        'moderation_level',
        'moderation_category',
        'moderation_confidence',
        'moderated_at',
        'moderated_by',
        'is_edited',
        'edit_count',
        'last_edited_at',
        'is_deleted',
        'deleted_at',
        'deleted_by',
        'delete_reason',
        'updated_at',
      ],

      // Insert ONLY (never update)
      insertOnlyColumns: [
        'id',
        'user_id',
        'target_type',
        'target_id',
        'parent_id',
        'root_id',
        'nesting_level',
        'created_at',
      ],
    };
  }

  /**
   * Get aggregate type name for error messages
   */
  protected getAggregateTypeName(): string {
    return 'Comment';
  }

  /**
   * Type guard for CommentRepositoryError
   */
  protected isRepositoryError(error: unknown): error is CommentRepositoryError {
    return error instanceof CommentRepositoryError;
  }

  // ========================================
  // Layer 2: Event Map Registration (ALL imported events)
  // ========================================

  /**
   * Reconstruct domain event from database JSON
   *
   * CRITICAL: ALL domain events from engagement context MUST be registered here.
   * Missing events cause runtime errors when loading aggregates from database.
   *
   * @see Layer 1 imports for complete event list
   * @see repository-events-pattern.md for 3-layer protection system
   */
  protected override async reconstructEventByType(plainEvent: any): Promise<any | null> {
    // eventMap: ALL domain events from context (alphabetically)
    const eventMap: Record<string, any> = {
      CommentCreatedEvent,
      CommentDeletedEvent,
      CommentEditedEvent,
      CommentModeratedEvent,
    };

    const EventClass = eventMap[plainEvent.eventName];

    if (!EventClass) {
      // Log warning for debugging unknown events
      console.warn(
        `[CommentRepository] Unknown event type: ${plainEvent.eventName}. ` +
        `Available events: ${Object.keys(eventMap).join(', ')}`
      );
      return null;
    }

    try {
      return ProjectDomainEvent.fromPlainObject(EventClass as any, plainEvent);
    } catch (error) {
      console.error(`Failed to reconstruct ${plainEvent.eventName}:`, error);
      return null;
    }
  }

  // ========================================
  // ICommentCommandRepository Implementation
  // ========================================

  /**
   * Find Comment by ID (uses optimistic locking)
   *
   * Single query with version join for efficiency.
   * Returns null if not found (NOT an error).
   */
  async findById(
    id: CommentId
  ): Promise<Result<CommentAggregate | null, CommentRepositoryError>> {
    try {
      // Single query with version join
      const result = await this.createQueryWithVersionJoin()
        .where('engagement_comments.id', '=', id.value)
        .executeTakeFirst();

      if (!result) {
        return Result.ok(null); // Not found is OK
      }

      // Extract version and record
      const { current_version, ...record } = result;
      const version = current_version || 0;

      // Mapper reconstructs aggregate
      const aggregateResult = await this.commentMapper.toDomain(
        record as Database['engagement_comments'],
        version
      );

      if (aggregateResult.isFailure) {
        return Result.fail(
          CommentRepositoryError.persistenceError(
            `Failed to reconstruct Comment aggregate: ${aggregateResult.error.message}`
          )
        );
      }

      return Result.ok(aggregateResult.value);
    } catch (error) {
      return Result.fail(
        CommentRepositoryError.persistenceError(
          `Database error finding comment by ID: ${(error as Error).message}`
        )
      );
    }
  }

  /**
   * Get parent comment info for reply validation
   *
   * Custom query for specific business need (BR-COMMENT-002: max 3 nesting levels).
   * NOT provided by BaseKyselyRepository (domain-specific).
   */
  async getParentInfo(
    parentId: CommentId
  ): Promise<Result<ParentCommentInfo | null, CommentRepositoryError>> {
    try {
      const result = await this.getDb()
        .selectFrom('engagement_comments')
        .select(['nesting_level', 'user_id'])
        .where('id', '=', parentId.value)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!result) {
        return Result.ok(null);
      }

      return Result.ok({
        nestingLevel: result.nesting_level,
        authorId: result.user_id,
      });
    } catch (error) {
      return Result.fail(
        CommentRepositoryError.persistenceError(
          `Database error getting parent info: ${(error as Error).message}`
        )
      );
    }
  }
}
```

---

### Example 2: CommentQueryKyselyRepository (Read-Side)

**File**: `src/contexts/engagement/infrastructure/repositories/comment-query-kysely.repository.ts` (~300 lines)

**Key characteristics**:
- Read-only queries (CQRS)
- NO BaseKyselyRepository (no events, no transactions needed)
- Direct Kysely<Database> injection
- Pagination support
- User projection joins (engagement_users)
- Performance-optimized queries

```typescript
import { Inject, Injectable } from '@nestjs/common';
import { Result } from '@vytches/ddd';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

import { DATABASE_TOKEN } from '@shared/database/tokens';
import type { Database, EngagementCommentsTable } from '@shared/database/types/database.types';
import type { ModerationStatusEnum } from '@shared/domain';

import type {
  CommentListResponse,
  CommentReadModel,
  ICommentQueryRepository,
  PaginationOptions,
} from '../../domain/repositories/comment-query.repository';
import { CommentQueryRepositoryError } from '../../domain/repositories/comment-query.repository';
import type { TargetTypeEnum } from '../../domain/value-objects/target-reference.vo';

/**
 * Kysely-based implementation of Comment Query Repository
 *
 * Query optimization strategies:
 * - Indexed columns: user_id, target_type, target_id, parent_id, moderation_status
 * - Top-level queries filter by parent_id IS NULL
 * - Thread queries use root_id for efficient subtree retrieval
 * - COUNT queries use indexed aggregation
 *
 * Performance targets:
 * - findById: <5ms
 * - findByTarget (paginated): <20ms
 * - findTopLevelByTarget: <15ms
 * - findReplies: <10ms
 * - countByTarget: <5ms
 */
@Injectable()
export class CommentQueryKyselyRepository implements ICommentQueryRepository {
  constructor(
    // ✅ Direct Kysely<Database> injection (NO TransactionHost, read-only)
    @Inject(DATABASE_TOKEN)
    private readonly db: Kysely<Database>
  ) {}

  /**
   * Get database connection (read-only, no transactions needed for queries)
   */
  private getDb() {
    return this.db;
  }

  // ========================================
  // ICommentQueryRepository Implementation
  // ========================================

  /**
   * Find comment by ID
   *
   * TS-USER-PROJECTION-002: Joins with engagement_users for display fields.
   * No version join (query repository doesn't need optimistic locking).
   */
  async findById(
    commentId: string
  ): Promise<Result<CommentReadModel | null, CommentQueryRepositoryError>> {
    try {
      const result = await this.getDb()
        .selectFrom('engagement_comments as c')
        .leftJoin('engagement_users as u', 'c.user_id', 'u.user_id')
        .selectAll('c')
        .select(sql`u.display_name`.as('author_display_name'))
        .select(sql`u.profile_picture_url`.as('author_profile_picture_url'))
        .select(sql`u.verification_level`.as('author_verification_level'))
        .where('c.id', '=', commentId)
        .executeTakeFirst();

      if (!result) {
        return Result.ok(null);
      }

      return Result.ok(this.mapToReadModel(result));
    } catch (error) {
      return Result.fail(
        CommentQueryRepositoryError.queryFailed(
          `Failed to find comment by ID: ${(error as Error).message}`
        )
      );
    }
  }

  /**
   * Find comments for a target entity (paginated)
   *
   * Returns all comments (including replies) for a target.
   * TS-USER-PROJECTION-002: Joins with engagement_users for display fields.
   * TS-MOD-003 Phase 1: Visibility filtering based on author identity.
   */
  async findByTarget(
    targetType: TargetTypeEnum,
    targetId: string,
    options: PaginationOptions,
    sort?: CommentSortOptions,
    currentUserId?: string
  ): Promise<Result<CommentListResponse, CommentQueryRepositoryError>> {
    try {
      const effectiveSort = sort ?? { sortBy: 'createdAt', sortOrder: 'desc' };

      // Build query with user projection join
      let query = this.getDb()
        .selectFrom('engagement_comments as c')
        .leftJoin('engagement_users as u', 'c.user_id', 'u.user_id')
        .selectAll('c')
        .select(sql`u.display_name`.as('author_display_name'))
        .select(sql`u.profile_picture_url`.as('author_profile_picture_url'))
        .select(sql`u.verification_level`.as('author_verification_level'))
        .where('c.target_type', '=', targetType as EngagementCommentsTable['target_type'])
        .where('c.target_id', '=', targetId)
        .where('c.is_deleted', '=', false);

      // Build count query (same filters)
      let countQuery = this.getDb()
        .selectFrom('engagement_comments as c')
        .select(sql<number>`count(*)::integer`.as('total'))
        .where('c.target_type', '=', targetType as EngagementCommentsTable['target_type'])
        .where('c.target_id', '=', targetId)
        .where('c.is_deleted', '=', false);

      // TS-MOD-003 Phase 1: Apply visibility filter based on author
      if (currentUserId) {
        // Author can see own PENDING/ESCALATED comments + all APPROVED
        query = query.where((eb) =>
          eb.or([
            eb('c.moderation_status', '=', 'approved'),
            eb.and([
              eb('c.moderation_status', 'in', ['pending', 'escalated']),
              eb('c.user_id', '=', currentUserId),
            ]),
          ])
        );
        countQuery = countQuery.where((eb) =>
          eb.or([
            eb('c.moderation_status', '=', 'approved'),
            eb.and([
              eb('c.moderation_status', 'in', ['pending', 'escalated']),
              eb('c.user_id', '=', currentUserId),
            ]),
          ])
        );
      } else {
        // Public: only APPROVED
        query = query.where('c.moderation_status', '=', 'approved');
        countQuery = countQuery.where('c.moderation_status', '=', 'approved');
      }

      // Apply sorting
      query = query.orderBy(`c.${effectiveSort.sortBy}`, effectiveSort.sortOrder);

      // Apply pagination
      const offset = (options.page - 1) * options.limit;
      query = query.limit(options.limit).offset(offset);

      // Execute queries
      const [items, countResult] = await Promise.all([
        query.execute(),
        countQuery.executeTakeFirst(),
      ]);

      const totalCount = countResult?.total || 0;

      return Result.ok({
        items: items.map(this.mapToReadModel),
        totalCount,
        page: options.page,
        limit: options.limit,
      });
    } catch (error) {
      return Result.fail(
        CommentQueryRepositoryError.queryFailed(
          `Failed to find comments by target: ${(error as Error).message}`
        )
      );
    }
  }

  /**
   * Map database record to read model (NO aggregate reconstruction)
   *
   * Read models are simple DTOs, NOT domain aggregates.
   * No business logic, just data transformation.
   */
  private mapToReadModel(record: any): CommentReadModel {
    return {
      id: record.id,
      userId: record.user_id,
      content: record.content,
      targetType: record.target_type,
      targetId: record.target_id,
      parentId: record.parent_id,
      nestingLevel: record.nesting_level,
      moderationStatus: record.moderation_status,
      authorDisplayName: record.author_display_name,
      authorProfilePictureUrl: record.author_profile_picture_url,
      authorVerificationLevel: record.author_verification_level,
      createdAt: record.created_at,
      updatedAt: record.updated_at,
    };
  }
}
```

---

## 📋 Rules

### MUST

1. **Command repositories MUST extend BaseKyselyRepository** - 80% code reduction. The one recorded exception is a narrower write WITHOUT an aggregate (Art. 17 cascade, bootstrap row): `// RP2-EXCEPTION: <reason>` above the class, its own port, an L2 test, and the entry in the Exceptions section below
2. **Query repositories MUST NOT extend BaseKyselyRepository** - Direct Kysely<Database> injection
3. **MUST implement createQueryWithVersionJoin()** - Optimistic locking pattern
4. **MUST configure getRepositoryConfig()** - Upsert behavior (conflictColumns, updateColumns, insertOnlyColumns)
5. **MUST inject TransactionHost** - Command repositories use transactional context. Be precise about what that guarantees — see "`getDb()` outside a transaction" below
6. **MUST inject mapper** - Type-safe toDomain() / toPersistence()
7. **MUST follow 3-layer event protection** - imports, eventMap, verification test (see repository-events-pattern.md)
8. **MUST return Result<T, Error>** - NO throwing exceptions
9. **MUST use specific repository errors** - Type-safe error handling
10. **MUST implement domain-specific queries** - Business logic queries beyond CRUD
11. **MUST reach aggregate data through a repository port** - cron jobs, schedulers and application
    services inject the interface from `domain/repositories/`, never a raw `Kysely<Database>` /
    `DATABASE_TOKEN` (RP12). A method the port is missing is a signal to add it to the port.

### `getDb()` outside a transaction

`BaseKyselyRepository.getDb()` returns `txHost.tx`. `TransactionHost.tx` returns the active CLS transaction, and **when none is active it returns the adapter's fallback instance, which for the Kysely adapter is the plain `Kysely` database** (`getFallbackInstance: () => kyselyDb`). So:

- Outside a transaction (a call from a cron, a reconciler, a test without `@Transactional`) the repository **works** on the plain connection in autocommit — it does NOT throw. The `if (!tx) throw` guard in `getDb()` is effectively unreachable (it fires only if `txHost` itself is missing).
- In that mode `save()` is **not atomic**: the aggregate row, the `aggregate_versions` row and the event persistence/dispatch are separate autocommit statements; a failure in the middle leaves partial state. Events are dispatched inside `save()`, before the data write completes.
- Even inside a transaction, events dispatched from `save()` run BEFORE commit — an event handler's effects outside the transaction (`queue.add`, cache invalidation) survive a rollback. The handler of a domain event must be reversible together with the transaction (see `integration-event-pattern.md`).
- Therefore: a write that must be atomic with other writes is called inside an active transaction (a handler, or `@Transactional(Propagation.Nested)` / `Required` on a service method). "Command repositories use transactional context" is a convention enforced by callers, not by the repository.

### MUST NOT

1. **NEVER use BaseKyselyRepository for query repositories** - Adds unnecessary overhead
2. **NEVER skip optimistic locking** - Concurrent modification bugs
3. **NEVER load aggregates in query repositories** - Use read models instead
4. **NEVER manual transaction management** - TransactionHost handles it
5. **NEVER throw exceptions** - Always return Result
6. **NEVER skip eventMap registration** - Runtime errors when loading aggregates
7. **NEVER skip mapper integration** - Direct DB record manipulation breaks encapsulation
8. **NEVER inject a raw DB client outside `infrastructure/repositories/`** - not without a
   `// RP12-EXCEPTION: <reason>` comment and an entry in the Exceptions section (N7)

---

## ⚠️ Anti-Patterns

### 1. Using BaseKyselyRepository for Query Repository (Performance Issue)

```typescript
// ❌ WRONG: Query repository extends BaseKyselyRepository
export class CommentQueryKyselyRepository
  extends BaseKyselyRepository<CommentAggregate, CommentQueryError, 'engagement_comments'>
  implements ICommentQueryRepository
{
  // Overhead: event handling, transaction management, optimistic locking
  // All unnecessary for read-only queries!
}

// ✅ CORRECT: Query repository uses direct Kysely<Database>
@Injectable()
export class CommentQueryKyselyRepository implements ICommentQueryRepository {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Kysely<Database>
  ) {}

  private getDb() {
    return this.db; // No TransactionHost, no events, no overhead
  }
}
```

---

### 2. Loading Aggregates for Read Queries (10x Slower)

```typescript
// ❌ WRONG: Loading full aggregate for read query
async findByTarget(targetId: string): Promise<Result<CommentDto[], Error>> {
  // Loads full aggregate with version join, event reconstruction, domain logic
  const comments = await this.commentRepository.findByTargetId(targetId);

  return Result.ok(comments.map(c => c.toDto())); // 10x slower than read model!
}

// ✅ CORRECT: Use denormalized read model
async findByTarget(targetId: string): Promise<Result<CommentReadModel[], Error>> {
  const result = await this.db
    .selectFrom('engagement_comments as c')
    .leftJoin('engagement_users as u', 'c.user_id', 'u.user_id')
    .selectAll('c')
    .select(['u.display_name', 'u.profile_picture_url'])
    .where('c.target_id', '=', targetId)
    .execute();

  return Result.ok(result.map(this.mapToReadModel)); // 10x faster!
}
```

---

### 3. Missing Optimistic Locking (Concurrent Modification Bug)

```typescript
// ❌ WRONG: No version join (lost updates possible)
protected createQueryWithVersionJoin() {
  return this.getDb()
    .selectFrom('engagement_comments')
    .selectAll('engagement_comments');
  // Missing: engagement_aggregate_versions join
}

// Later: Two users edit same comment → last write wins (lost update!)

// ✅ CORRECT: Version join for optimistic locking (per-context version table)
protected createQueryWithVersionJoin() {
  return this.getDb()
    .selectFrom('engagement_comments')
    .leftJoin('engagement_aggregate_versions', join =>
      join.onRef('engagement_aggregate_versions.aggregate_id', '=', sql`engagement_comments.id::varchar`)
    )
    .selectAll('engagement_comments')
    .select(['engagement_aggregate_versions.current_version']); // ✅ Optimistic locking
}
```

---

### 4. Wrong Aggregate Version Table (Cross-Context Write Contention)

```typescript
// ❌ WRONG: single shared `aggregate_versions` table across all contexts
await trx
  .deleteFrom('aggregate_versions')
  .where('aggregate_id', '=', id)
  .execute();

// Problems:
// - Every context writes to the same table → hot row contention
// - Schema migrations affect every bounded context at once
// - Breaks logical isolation between contexts (and makes per-context DBs impossible)

// ✅ CORRECT: per-context table name derived from the bounded context
// - auth_aggregate_versions
// - engagement_aggregate_versions
// - geographic_auth_aggregate_versions
// - neighborhood_economy_aggregate_versions
// - user_profile_aggregate_versions
//
// Rule: the table name is ALWAYS `{context}_aggregate_versions`. DELETE/INSERT/UPDATE
// and every JOIN must reference the per-context table — never a shared `aggregate_versions`.

await trx
  .deleteFrom('engagement_aggregate_versions') // ✅ Bound to this context
  .where('aggregate_id', '=', id)
  .execute();
```

**Why this matters** (regression caught by commit `c38adaa1`): a repository was deleting from a non-existent shared `aggregate_versions` table, silently succeeding with zero rows affected and leaving orphan version rows in `{ctx}_aggregate_versions`. Always derive the table name from the context the repository belongs to.

---

### 5. Manual Transaction Management (Connection Pool Exhaustion)

```typescript
// ❌ WRONG: Manual transaction management
async save(aggregate: CommentAggregate): Promise<Result<void, Error>> {
  const tx = await this.db.transaction().execute(async (trx) => {
    // Manual transaction handling
    const record = await this.mapper.toPersistence(aggregate);
    await trx.insertInto('engagement_comments').values(record).execute();
    await trx.commit(); // Manual commit
  });
  // Forgot to commit in error path → connection leak!
}

// ✅ CORRECT: TransactionHost automatic handling
constructor(
  @Inject(TransactionHost) txHost: TransactionHost<TransactionalAdapterKysely<Database>>,
  // ...
) {
  super('engagement_comments', txHost, mapper, eventDispatcher, eventPersistenceHandler, systemCrypto);
}

// BaseKyselyRepository.save() handles transactions automatically
// Auto-commit on success, auto-rollback on error
```

---

### 6. Throwing Exceptions (Should Return Result)

```typescript
// ❌ WRONG: Throwing exception
async findById(id: CommentId): Promise<CommentAggregate | null> {
  const result = await this.createQueryWithVersionJoin()
    .where('engagement_comments.id', '=', id.value)
    .executeTakeFirst();

  if (!result) {
    throw new NotFoundException('Comment not found'); // ❌ Exception!
  }

  return this.mapper.toDomain(result); // ❌ Throws on mapper error
}

// ✅ CORRECT: Returning Result
async findById(
  id: CommentId
): Promise<Result<CommentAggregate | null, CommentRepositoryError>> {
  try {
    const result = await this.createQueryWithVersionJoin()
      .where('engagement_comments.id', '=', id.value)
      .executeTakeFirst();

    if (!result) {
      return Result.ok(null); // ✅ Not found is OK
    }

    const { current_version, ...record } = result;
    const aggregateResult = await this.mapper.toDomain(record, current_version || 0);

    if (aggregateResult.isFailure) {
      return Result.fail(
        CommentRepositoryError.persistenceError(
          `Failed to reconstruct aggregate: ${aggregateResult.error.message}`
        )
      );
    }

    return Result.ok(aggregateResult.value); // ✅ Result pattern
  } catch (error) {
    return Result.fail(
      CommentRepositoryError.persistenceError(
        `Database error: ${(error as Error).message}`
      )
    );
  }
}
```

---

### 7. Missing Event Registration (Runtime Error)

```typescript
// ❌ WRONG: Incomplete eventMap
protected override async reconstructEventByType(plainEvent: any): Promise<any | null> {
  const eventMap: Record<string, any> = {
    CommentCreatedEvent,
    CommentEditedEvent,
    // Missing: CommentDeletedEvent, CommentModeratedEvent
  };

  const EventClass = eventMap[plainEvent.eventName];

  if (!EventClass) {
    return null; // Silently returns null → runtime error later!
  }

  return ProjectDomainEvent.fromPlainObject(EventClass as any, plainEvent);
}

// Later: Loading comment with CommentDeletedEvent → TypeError: event.getDeletionReason is not a function

// ✅ CORRECT: Complete eventMap with all events (see repository-events-pattern.md)
protected override async reconstructEventByType(plainEvent: any): Promise<any | null> {
  // Import ALL events from context (Layer 1)
  const eventMap: Record<string, any> = {
    CommentCreatedEvent,
    CommentDeletedEvent,
    CommentEditedEvent,
    CommentModeratedEvent,
  };

  const EventClass = eventMap[plainEvent.eventName];

  if (!EventClass) {
    // Log warning for debugging (Layer 2)
    console.warn(
      `[CommentRepository] Unknown event type: ${plainEvent.eventName}. ` +
      `Available events: ${Object.keys(eventMap).join(', ')}`
    );
    return null;
  }

  return ProjectDomainEvent.fromPlainObject(EventClass as any, plainEvent);
}

// Layer 3: Create verification test (see repository-events-pattern.md)
```

---

### 8. Raw DB Client in a Cron / Scheduler / Application Service (Layer Bypass)

The first live `/orchestrate-ddd` run in `juz-ide-api-1` (TS-SEC-ANTI-SPOOF-003, 2026-07-05)
produced this. The port had no `purgeExpired()` yet, so the implementer took the shortcut instead of
adding the method. Human review caught it; a survey of the other 18 crons and schedulers in that
repo found none doing the same, so it was the single outlier — which is exactly the shape a rule
should catch, because one exception is what a convention erodes from.

```typescript
// ❌ WRONG: cron talks to the database directly
@Injectable()
export class DeviceNoncePurgeCron {
  constructor(@Inject(DATABASE_TOKEN) private readonly db: Kysely<Database>) {}

  @Cron('0 * * * *')
  async purge(): Promise<void> {
    await this.db.deleteFrom('device_nonces').where('expires_at', '<', new Date()).execute();
  }
}
```

Two costs, both paid later: the cron cannot be unit-tested without a real database client, and the
delete bypasses whatever the repository does around that table (soft-delete, audit, event dispatch).

```typescript
// ✅ CORRECT: the port grows a method, the cron stays thin
// domain/repositories/device-nonce.repository.ts
export interface IDeviceNonceRepository {
  purgeExpired(now: Date): Promise<number>;
}

@Injectable()
export class DeviceNoncePurgeCron {
  constructor(
    @Inject(DEVICE_NONCE_REPOSITORY) private readonly repo: IDeviceNonceRepository,
  ) {}

  @Cron('0 * * * *')
  async purge(): Promise<void> {
    const removed = await this.repo.purgeExpired(new Date());
    this.logger.log({ removed }, 'device nonces purged');
  }
}
```

**Exceptions** are real and allowed — a cross-aggregate bulk operation where a per-aggregate
repository would be an artificial detour, or a poller working outside a single aggregate boundary
(`KyselyOutboxRepository` is the in-tree example). They require a `// RP12-EXCEPTION: <reason>`
comment above the injection and an entry in the Exceptions section of this file. A raw token with
neither is a VETO, not "they probably had a reason" — same standard as the RP2 exception.

---

## Exceptions

Deviations from RP2 (command repository without `extends BaseKyselyRepository`) and RP12 (raw DB
client outside `infrastructure/repositories/`) are recorded here, one entry per case: the file, the
reason, and what was checked before accepting it. An empty section means no accepted deviations —
not that nobody looked.

- `KyselyOutboxRepository` (RP12) — the outbox poller works across aggregates by design; a
  per-aggregate repository would invert the relationship. See `transactional-outbox-pattern.md`.

- `FinancialAuditLogKyselyRepository` (RP2, grant-flow `project` context, TS-AUDIT-001) — the
  `financial_audit_log` table is an append-only projection, not a domain aggregate: it has no
  domain events to dispatch and no `aggregate_versions` optimistic-locking row, so
  `BaseKyselyRepository`'s dispatch/locking machinery would apply to data that was never
  reconstituted through `create()`/`reconstituteFromPersistence()`. Checked before accepting:
  the class has no update/delete methods (insert-only by design, TM-AUDIT-002), and writes go
  through `TransactionHost.tx` so they still join the caller's `@Transactional` CLS context.

- `BetaSignalReportSnapshotKyselyStore` (RP2, juz-ide `reputation` context,
  TS-REP-BETA-SIGNAL-REPORT-001) — the `reputation_beta_report_snapshots` table is an append-only
  read-model store of MASKED aggregates (no subject identifiers), not a domain aggregate: no domain
  events to dispatch, no `version`/`eventMap`. It is deliberately named `*Store`, not `*Repository`,
  so the name does not suggest an aggregate repository. Checked before accepting: the class exposes
  a single insert (`save`) with no update/delete, and the port lives in `domain/repositories/`
  (`IBetaSignalReportSnapshotStore`) with the `// RP2-EXCEPTION:` annotation above the class.

- `BehaviorSignalSubjectErasureKyselyRepository` (RP2, juz-ide `reputation` context,
  TS-REP-SUBJECT-ERASURE-001) — bulk GDPR Art.17 unlinking of a deleted account from its
  `behavior_signals` (one UPDATE + deletes of derived/event-store rows): no aggregate is loaded or
  saved and no domain event is emitted, so `BaseKyselyRepository` dispatch/locking does not apply.
  Sibling of `AppealsAnonymizationKyselyRepository`. Checked before accepting: port in
  `domain/repositories/`, joins the ambient `@Transactional` via `TransactionHost.tx`, throws on
  failure, no logger, `// RP2-EXCEPTION:` annotation above the class.

- `ImmuneSignalsErasureKyselyRepository` (RP2, juz-ide `reputation` context,
  TS-REP-IMMUNE-CONSOLIDATION-001, D5/D7) — bulk GDPR Art.17 deletion of a deleted account's
  immune-signals data: `trust_signals`, `risk_flags`, `trust_signals_aggregate_versions` (no FK to
  users) and the `UserSignalProfile` rows of `domain_events`, in one transaction. No aggregate is
  loaded or saved and no domain event is emitted, so `BaseKyselyRepository` dispatch/locking does
  not apply (the port is deliberately NOT part of `IUserSignalProfileCommandRepository`, which
  extends it). Sibling of `BehaviorSignalSubjectErasureKyselyRepository`. Checked before accepting:
  port `IImmuneSignalsErasureRepository` in `domain/repositories/`, joins the ambient
  `@Transactional` via `TransactionHost.tx`, idempotent (DELETEs only, returns counts), no logger,
  `// RP2-EXCEPTION:` annotation above the class.

- `BlockCleanupKyselyRepository` (RP2, juz-ide `community-communication` context,
  TS-SEC-BLOCK-CACHE-001) — bulk deletion of `user_blocks` rows after account anonymization
  (GDPR Art.17 / Art.5(1)(e)), in both directions (`blocker_id` or `blocked_id`): no aggregate is
  loaded or saved and no domain event is emitted, so `BaseKyselyRepository` dispatch/locking does
  not apply. Checked before accepting: port `IBlockCleanupRepository` in
  `domain/blocking/repositories/`, no logger, a DB error returns `Result.fail` (the integration
  handler rethrows it, so BullMQ retries), idempotent, `// RP2-EXCEPTION:` annotation above the
  class. Unlike the siblings above, it sits in `infrastructure/blocking/` and injects
  `DATABASE_TOKEN` rather than `TransactionHost`, so it runs in autocommit and does not join an
  ambient `@Transactional` — acceptable because it is a single idempotent DELETE called after the
  read-model update, not atomically with it.

- `ReputationBackfillCandidatesAclAdapter` (RP12, juz-ide `auth` context,
  `infrastructure/acl/reputation-backfill-candidates-acl.adapter.ts`, TS-REP-PROFILE-INIT-001) —
  read-only keyset scan over auth's own `users` / `gdpr_anonymization_requests` for the CLI
  backfill runner's light ACL adapter (cli-runner A4); no aggregate port exists for a scan of
  accounts, and the adapter is bound only in the job module.
- `GeographicAuthContextAPI` (RP12, juz-ide `geographic-auth` context, TS-REP-SUBJECT-ERASURE-001) —
  the ACL adapter injects `DATABASE_TOKEN` and `getMunicipalityIdsByResidenceIds` runs a readonly
  query joining `user_residences` to administrative units. Accepted as a cross-aggregate read
  shaped for an ACL consumer (batch residence -> municipality lookup); the repository port for it
  is reported as tech debt. Checked before accepting: readonly (no writes), batch (one query per
  call), `// RP12-EXCEPTION:` annotation above the constructor parameter.

- `CapabilityScoreAdapter` (RP12, juz-ide `reputation` context, `infrastructure/acl/capability-score.adapter.ts`) —
  ACL read-adapter of the reputation context reading its OWN `reputation_profiles` row for the capability
  guard (single-column PK-style lookup, no aggregate load/mapping/events involved); a repository port would
  add no behaviour here (read-model port without an aggregate). Checked before accepting: readonly (no
  writes), reads only the context's own table, `// RP12-EXCEPTION:` annotation above the class/constructor.

- `EventReachCenterBackfillKyselyRepository` (RP2, juz-ide `community-communication` context,
  TS-SEC-EVENT-GEOFILTER-ORACLE-001, D7, BR-GEO-EVT-012) — one-off backfill that re-centres EXISTING
  `community_events` rows on the organizer's displaced home point and replaces the stored home address
  text: no aggregate is loaded or saved and no domain event is dispatched (BDR-098: no event/outbox
  purges or replays), so `BaseKyselyRepository` persist+dispatch does not apply. Checked before
  accepting: port `IEventReachCenterBackfillRepository` in `domain/events/repositories/`; the write
  joins the caller's per-event transaction (`Propagation.RequiresNew`) via `TransactionHost.tx` and
  does its own optimistic locking (row `FOR UPDATE`, compare-and-set bump of
  `community_communication_aggregate_versions.current_version`, so a concurrent aggregate save fails
  with `VersionError`); idempotent; static error messages; `// RP2-EXCEPTION:` annotation above the
  class. Precedent in shape: the disclosed-point projection repair ports.

- `MapMarkerBackfillKyselyRepository` (RP12 + RP2, juz-ide `discovery` context,
  `infrastructure/backfill/`, TS-MAP-MARKER-PRIVACY-001, D2/D12) — the persistence adapter behind
  the application port `IMapMarkerBackfillPort`; it re-derives `location`, `target_area`,
  `location_provenance` and the density class of EXISTING `map_markers` rows (EVENT, JOB,
  LOCAL_SHARE) from the disclosed home point obtained through the geographic-auth ACL. It works
  across the rows of one projection table, not on an aggregate: no aggregate is loaded or saved,
  no domain event is dispatched, and there is no mapper, event dispatch or optimistic lock to
  bypass, so the injected `DATABASE_TOKEN` and the missing `BaseKyselyRepository` are accepted.
  Checked before accepting: the caller (`BackfillMapMarkersHandler`) depends on the port only and is
  tested against a port double; the port is bound in the lightweight CLI module
  (`src/app/cli/backfill-map-markers/`, `cli-runner.md`), not in `DiscoveryModule`; static
  `MapMarkerBackfillError`, no logger in the repository, the handler logs counters only; the run is
  idempotent and resumable by the `afterOwnerId` cursor; `// RP12-EXCEPTION:` annotation in the
  class docblock.

- `ContentReachAreaBackfillKyselyRepository` (RP12 + RP2, juz-ide `neighborhood-economy` context,
  `infrastructure/backfill/`, TS-GEO-HOME-POINT-CONTRACT-001, D7/D17 pkt 3,
  BR-NE-REACHAREA-BACKFILL-001) — the persistence adapter behind the application port
  `IContentReachAreaBackfillPort`; it rebuilds `target_area` of EXISTING `job_requests` and
  `local_shares` rows (legacy bounding-box rectangles) as the reach circle around the disclosed home
  point, which the handler obtains through the geographic-auth ACL (`getDisclosedHomePoints`). It
  works across the rows of two tables of one context, not on an aggregate: no aggregate is loaded or
  saved, no domain event is dispatched, there is no mapper, event dispatch or optimistic lock to
  bypass, so the missing `BaseKyselyRepository` and raw SQL (`ST_GeomFromGeoJSON`) are accepted.
  The aggregate `version` is deliberately not bumped (it is the event-store counter). Checked before
  accepting: the caller (`BackfillContentReachAreasHandler`) depends on the port only and is tested
  against a port double; the port is bound in the lightweight CLI module (`src/app/cli/`,
  `cli-runner.md`), not in the context module; one definition of the candidate rows is shared by the
  backfill and the D0 counter; the adapter never reads the exact address of a row; writes go through
  `TransactionHost.tx` (one batch = one transaction, `FOR NO KEY UPDATE`; a dry run takes no lock);
  static `ContentReachAreaBackfillError`, no logger in the repository, the handler logs counters
  only; idempotent and resumable by a cursor; `// RP12-EXCEPTION:` annotation in the class docblock
  (and `// RP2-EXCEPTION:` above the class if the project's guardian requires it separately).

- `EngagementGroupPostCountsACLImpl` (RP12, juz-ide `engagement` context,
  `infrastructure/acl/engagement-group-post-counts-acl.impl.ts`, TS-GROUPS-REACTION-COUNTS-001,
  BDR-119, BR-ENG-GROUP-POST-COUNTS-001) — ACL read-adapter returning the PUBLIC like counter of
  group posts to `community-communication`: one aggregate `COUNT ... GROUP BY target_id, action_type`
  over `engagement_actions`, no aggregate loaded or mapped, no events. The existing query port
  `IUserActionQueryRepository.getBatchActionCounts` selects EVERY action type (report, hide, ...)
  and takes a `targetType`, so it cannot enforce the BDR-119 whitelist at the SQL level; the adapter
  hard-wires `target_type = 'group_post'` and `action_type IN (<whitelist>)`. Checked before
  accepting: readonly, reads only the context's own table, typed `EngagementValidationError`
  (static message, no ids, no `error.message` in logs), L1 guardian on the ACL key, L2 test against
  real Postgres; `// RP12-EXCEPTION:` annotation above the injected `DATABASE_TOKEN`. Move behind the
  query repository when it can express a whitelist.

- `NeighborInviteRetentionKyselyRepository` (RP2, juz-ide `neighbor-relation` context,
  `infrastructure/growth/repositories/`, TS-ARCH-RP12-SHARED-JOBS-001, BR-INVITE-005, BDR-188) —
  retention delete of neighbour invites older than 90 days from `created_at` (hard delete,
  `DELETE ... RETURNING id`): no aggregate is loaded or saved and no domain event is emitted, so
  `BaseKyselyRepository` dispatch/locking does not apply. Checked before accepting: port
  `NeighborInviteRetentionPort` in `application/ports/`, the class sits in `repositories/` and
  injects `DATABASE_TOKEN`, it is called from a BullMQ processor (no command transaction, so
  autocommit is the intended semantics), no `queue.add`, the log carries counters only, the query
  is unchanged from the processor it was extracted from.

- `AuditLogAppendKyselyRepository`, `OnBehalfAccessLogKyselyRepository` (RP2, juz-ide
  `src/shared/infrastructure/audit/repositories/`, TS-ARCH-RP12-SHARED-JOBS-001) — append-only
  writers of the GDPR audit log (`appendIfAbsent`) and the on-behalf access log (`logAttempt`): audit rows are not aggregates and emit
  no domain events, so `BaseKyselyRepository` dispatch/locking does not apply. Checked before
  accepting: each implements its own port (`IAuditLogAppendRepository`,
  `IOnBehalfAccessLogRepository`), both sit in `repositories/` (moved there from the audit module
  root without changing the queries). The read-side repositories next to them
  (`AuditChainReadKyselyRepository`, `OnBehalfAccessLogQueryKyselyRepository`) are query repositories
  and need no exception.

- `FeedbackKyselyRepository` (RP2, juz-ide `src/shared/infrastructure/feedback/repositories/`,
  TS-ARCH-RP12-SHARED-JOBS-001) — persistence for user feedback records (create, find, list,
  `updateStatus`, delete, counters), not a domain aggregate: no domain events, no optimistic-locking
  row. Checked before accepting: implements the port `IFeedbackRepository` (kept in
  `feedback.repository.ts`), sits in `repositories/`, query bodies moved unchanged from the former
  `feedback.repository.ts`.

- `MediaKyselyRepository` (RP2, juz-ide `src/shared/infrastructure/media/repositories/`,
  ADR-0084, TS-ARCH-RP12-SHARED-JOBS-001) — media is an infrastructure service, not a DDD aggregate;
  `// RP2-EXCEPTION:` annotation above the class (moved from `media.repository.ts`). Checked before
  accepting: implements `IMediaRepository`, queries moved 1:1 (GDPR `gdpr_deleted_at IS NULL` filter,
  `approve`/`reject` through `txHost.tx ?? db`).

- **Narrower write without an aggregate** (RP2, a CLASS of exceptions, juz-ide; precedents
  TS-GDPR-ENGAGEMENT-ACTIONS-ERASURE-001, TS-GDPR-SP-PROFILE-CONTENT-ERASURE-001, TS-SEC-100-B,
  TS-ARCH-RP12-APP-PORTS-001, TS-REP-PROFILE-INIT-001: DELETE of the reputation profile row by
  `user_id` after Art. 17 anonymization, BDR-361: `ReputationProfileErasureKyselyRepository`,
  port `IReputationProfileErasureRepository`) — an adapter that performs ONE narrow write by the owner key
  (`UPDATE ... WHERE <owner column> = $1`, or the matching DELETE / `INSERT ... ON CONFLICT DO
  NOTHING`), typically the GDPR Art. 17 cascade or a bootstrap row: no aggregate is loaded or
  saved, so there is no mapper, no `eventMap`, no `reconstructEventByType`, no event dispatch and
  no load → modify → save cycle for an optimistic lock to protect. Forcing `BaseKyselyRepository`
  on it would mean loading and re-saving aggregates just to blank a few columns (and dispatching
  events nobody asked for), so the exception is accepted when ALL of these hold:
  1. `// RP2-EXCEPTION: <reason>` above the class (the reason names what makes it aggregate-less,
     e.g. "projection-level UPDATE, no aggregate to persist, no events to dispatch");
  2. a SEPARATE port in `domain/repositories/` (or the context's `domain/<area>/repositories/`) —
     never extra methods bolted onto the aggregate's `I*CommandRepository`, which `extends` the
     base and would drag the exception into the aggregate repository. The caller depends on the
     port only;
  3. NO business logic in the adapter (N2): it takes the key and the values to write from the
     caller — which rows qualify and what is blanked is decided in the handler/aggregate, not in
     the adapter;
  4. an L2 test against a REAL database (ADR-0035) — a port double proves nothing about the SQL;
  5. an entry in the project's `BUSINESS_RULES.yaml` for the rule the write implements, plus this
     entry in the Exceptions section, so the exception is traceable to a business reason and not
     only to a code comment.

  Checked in the in-tree examples (juz-ide-api, src paths under `src/contexts/`):
  `ServiceProviderOwnerContentErasureKyselyRepository`
  (`neighborhood-economy/infrastructure/service-provider/repositories/service-provider-owner-content-erasure.kysely.repository.ts`,
  port `IServiceProviderOwnerContentErasureRepository`; overwrites profile/provider rows in place
  by `actor_owner_id`, soft-deletes the individual owner's offerings, bumps `version`, removal of
  the discovery marker left to the outbox from the handler, BDR-293/294),
  `UserActionErasureKyselyRepository`
  (`engagement/infrastructure/repositories/user-action-erasure-kysely.repository.ts`, port
  `IUserActionErasureRepository`; physical DELETE by `user_id` plus the event/version rows of the
  actions, counter correction via outbox in the same transaction, BDR-291),
  `HistoricalPiiErasureKyselyRepository`
  (`auth/infrastructure/repositories/historical-pii-erasure-kysely.repository.ts`, port
  `IHistoricalPiiErasurePort`, TS-SEC-100-B / ADR-0197; a use-case-shaped Art. 17 step over the
  technical `domain_events` table and the outbox, via `TransactionHost.tx`) and
  `ServiceProviderProfileBootstrapKyselyRepository`
  (`neighborhood-economy/infrastructure/service-provider/repositories/service-provider-profile-bootstrap-kysely.repository.ts`,
  idempotent `INSERT ... ON CONFLICT (user_id) DO NOTHING`). Siblings already recorded above:
  `BehaviorSignalSubjectErasureKyselyRepository`, `ImmuneSignalsErasureKyselyRepository`,
  `BlockCleanupKyselyRepository`. Two further Art. 17 adapters (juz-ide-api,
  TS-GDPR-ERASURE-ROUTES-P2-STATE-001): `AuthResidualPiiErasureKyselyRepository`
  (`auth/infrastructure/repositories/auth-residual-pii-erasure-kysely.repository.ts`, port
  `IAuthResidualPiiErasureRepository`; DELETE by `user_id` over seven residual auth tables,
  BR-AUTH-GDPR-FANOUT-002, ADR-0206) and `FeedbackErasureKyselyRepository`
  (`shared/infrastructure/feedback/repositories/feedback-erasure-kysely.repository.ts`, port
  `IFeedbackErasurePort`; hard DELETE of whole `feedback` rows by `user_id`,
  BR-FEEDBACK-ERASURE-001, BDR-314; the shared feedback area has no domain layer, so the port lives
  next to `feedback.repository.ts` instead of `domain/repositories/`). One more (juz-ide-api,
  TS-REP-TAGS-002): `RatingTagSubjectErasureKyselyRepository` (context `reputation`, port
  `IRatingTagSubjectErasureRepository`; DELETE by `rated_user_id` and detaching of `author_id`,
  BR-REP-TAG-014). A repository that DOES load and save an aggregate — even one
  that also has an erasure method — is not covered by this entry: it extends the base (RP2).
  Each new adapter of this shape still needs a one-line mention under this entry (or its own
  entry when it deviates from conditions 1-5); the class annotation alone is not the record.

- `EventCreatorErasureKyselyRepository` (RP2, juz-ide `community-communication` context,
  `infrastructure/events/repositories/`, port `IEventCreatorErasureRepository` in
  `domain/events/repositories/`, TS-UB-BLOCK-SUBJECT-ERASURE-001; Art. 17, ADR-0126,
  BDR-160 pkt 2, BR-EVT-CREATOR-ERASURE-PERSISTENCE-001, BR-COMM-EVT-048) — hides the personal
  events of an anonymized creator. Deviates from the one-write shape: inside the handler's
  transaction it locks the matching `community_events` rows in `id` order, bumps their aggregate
  versions, then marks them, drops the staged edit and overwrites the home or unclassified address
  with the city (BDR-446). Which rows qualify (owner, personal events only) and which addresses are
  overwritten are fixed in the adapter, as the port contract states (departs from condition 3).
  Checked before accepting: separate port, the handler depends on it only, L2 test against a real
  database, `// RP2-EXCEPTION:` annotation above the class. Outside a transaction the adapter falls
  back to the injected `DATABASE_TOKEN` (autocommit), so the steps are then not atomic.

- `LocalShareCreatorContentErasureKyselyRepository` (RP2, juz-ide `neighborhood-economy` context,
  `infrastructure/shares/repositories/`, port `ILocalShareCreatorContentErasureRepository` in
  `domain/shares/repositories/`, TS-GDPR-LOCAL-SHARES-ERASURE-FOLLOWUP-001; Art. 17, ADR-0126,
  BDR-437, BR-LS-ERASURE-001, BR-LS-ERASURE-003) — erases what an anonymized creator left in local
  shares. Deviates from the one-write shape: in one transaction it bumps aggregate versions, blanks
  the creator's text on `local_shares`, cancels open claims and blanks rejection reasons. The
  blanked columns, the claim statuses it touches and the system rejection reason it keeps are fixed
  in the adapter (departs from condition 3). Checked before accepting: separate port, the handler
  depends on it only, writes go through `TransactionHost.tx`, idempotent, L2 test against a real
  database, `// RP2-EXCEPTION:` annotation above the class.

- `ErasureReapplyKyselyRepository` (RP2, juz-ide shared area,
  `shared/infrastructure/erasure-registry/repositories/erasure-reapply-kysely.repository.ts`, port
  `IErasureReapplyStore`, TS-SEC-KEY-CUSTODY-HARDENING-001, ADR-0302,
  BR-SHARED-ERASURE-REGISTRY-REAPPLY-001) — restore procedure: queues erasures again with one
  `INSERT ... ON CONFLICT DO UPDATE` on `gdpr_anonymization_requests`; no aggregate, events or
  version. Deviates from conditions 2 and 3: the shared area has no domain layer, so the separate
  port lives in `shared/infrastructure/erasure-registry/erasure-reapply-store.ts` instead of
  `domain/repositories/`, and the adapter fixes the request status values and the `completed`
  filter.

---

## 📚 References

### ADRs
- **ADR-0012**: CQRS Structure - Command/Query separation
- **ADR-0013**: Hybrid Error Handling - Result pattern in application layer
- **ADR-0025**: Hybrid Event System - Domain events within transaction

### Implementation Files
- `src/shared/infrastructure/repositories/base-kysely.repository.ts` - Base repository (~400L)
- `src/contexts/engagement/infrastructure/repositories/comment-command-kysely.repository.ts` (~250L)
- `src/contexts/engagement/infrastructure/repositories/comment-query-kysely.repository.ts` (~300L)
- `src/contexts/engagement/infrastructure/repositories/mappers/comment-aggregate.mapper.ts` (~200L)

### Related Patterns
- **repository-events-pattern.md** - 3-layer event protection system
- **mapper-pattern.md** - toDomain() / toPersistence() conversion
- **aggregate-pattern.md** - Aggregates with optimistic locking
- **transactional-pattern.md** - @Transactional for command handlers
- **geo-spatial-query-pattern.md** - PostGIS predicates, cast shape = index shape, spatial predicate as access control

---

## Choosing Command vs Query Repository

### Use Command Repository (BaseKyselyRepository) When

✅ **Write operations**: Create, update, delete aggregates
✅ **Event sourcing**: Domain events need persistence
✅ **Optimistic locking**: Concurrent modification protection needed
✅ **Transaction management**: ACID guarantees required
✅ **Aggregate loading**: Full domain model reconstruction

### Use Query Repository (Direct Kysely) When

✅ **Read operations**: Fetching data without state changes
✅ **List views**: Paginated lists with filtering/sorting
✅ **Reporting**: Analytics, dashboards, metrics
✅ **Performance critical**: 10x faster than aggregate loading
✅ **User projections**: Joins with {context}_users tables

### Example Decision Tree

```
Need to persist aggregate?
├─ YES → Command Repository
│  ├─ Extends BaseKyselyRepository
│  ├─ TransactionHost injection
│  ├─ Event handling (eventMap)
│  ├─ Optimistic locking (version join)
│  └─ Mapper integration
│
└─ NO → Query Repository
   ├─ Direct Kysely<Database>
   ├─ No transactions
   ├─ No events
   ├─ Read models (NOT aggregates)
   └─ User projection joins
```

---

**Created**: 2026-01-04 · **Restored from git history**: 2026-09-07 (the file had been slimmed to a
20-line stub in `64906b8` while six `pattern_routing:` rules and `patterns/README.md` still pointed here)
**Primary users**: infrastructure-testing-implementer, code-quality-verifier
