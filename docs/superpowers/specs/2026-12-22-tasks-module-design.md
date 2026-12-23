# Tasks module — design (spec 1 of 3)

## Context

Mach Portal needs a task module. A task is a unit of work (e.g. "design the sticker for this
event") with a due date, an assignee, a rich-text description and a full activity trail. In Mach
every task hangs off an event, but the module is built decoupled so it can be ported to the
multi-tenant project with only tenant scoping added.

This is spec 1 of 3:

1. **Tasks** (this spec): data model, API, kanban, task detail, comments, history.
2. PWA and Web Push (service worker, subscriptions, VAPID keys). Separate spec.
3. Reminders (reminder table, scheduler job, per-task toggle, push delivery). Separate spec.

## Goals

- Create, edit, assign, move and delete tasks, optionally linked to an event.
- Kanban board (global `/tasks` and an event-scoped tab) plus a task detail view.
- Rich-text description and comments with pasted/dropped images, Jira-ticket style.
- Complete history of who did what and when, including who edited and when.
- Module independent of events: the event link is generic and optional.

## Non-goals

Reminders and push (specs 2 and 3), multiple assignees, subtasks, labels, configurable
columns, email or WhatsApp notifications, retaining previous versions of edited rich text.

## Data model (`apps/api/src/db/schema/tasks.ts`)

### `tasks`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `title` | text, not null | |
| `description` | jsonb, nullable | TipTap JSON document |
| `status` | text enum | `todo`, `in_progress`, `in_review`, `done` |
| `priority` | text enum | `low`, `medium`, `high` |
| `dueDate` | date (string mode), nullable | |
| `position` | integer, not null | order inside a status column |
| `assigneeId` | text → `user.id`, `on delete set null` | single assignee |
| `subjectType` | text, nullable | e.g. `event`; null = standalone task |
| `subjectId` | uuid, nullable | both subject columns null or both set (check constraint) |
| `createdById` | text → `user.id`, `on delete set null` | |
| `createdAt`, `updatedAt` | timestamp | |
| `completedAt` | timestamp, nullable | set when status becomes `done`, cleared when it leaves |
| `archivedAt` | timestamp, nullable | null = active; set by manual archive or when the linked event is cancelled |
| `archivedById` | text → `user.id`, `on delete set null` | null when archived automatically |

Indexes: `(status, position)`, `(subjectType, subjectId)`, `(assigneeId)`, `(dueDate)`, `(archivedAt)`.

There is no FK on `subjectId` (it is polymorphic). A registry in `tasks.subjects.ts` maps each
allowed `subjectType` to a resolver (existence check, display label, web route). Mach registers
`event`. Events are never deleted in Mach: a cancelled quote leaves its event cancelled. Cancelling
the quote therefore archives the event's tasks (see Archiving).

### `task_comments`

`id`, `taskId` (→ `tasks`, cascade), `body` (jsonb TipTap, not null), `authorId`
(→ `user`, set null), `createdAt`, `editedAt` (nullable), `editedById` (nullable).

### `task_history`

Append-only, same pattern as `event_history`: `id`, `taskId` (cascade), `type`, `data` (jsonb),
`changedById` (set null), `changedAt`. `data` shape varies by `type`.

| `type` | `data` |
|---|---|
| `created` | `{ title }` |
| `status_changed` | `{ from, to }` |
| `assigned` | `{ from: userId \| null, to: userId \| null }` |
| `due_date_changed` | `{ from, to }` |
| `priority_changed` | `{ from, to }` |
| `title_edited` | `{ from, to }` |
| `description_edited` | `{}` (who and when only) |
| `comment_added` | `{ commentId }` |
| `comment_edited` | `{ commentId }` |
| `comment_deleted` | `{ commentId }` |
| `archived` | `{ reason: 'manual' \| 'subject_cancelled' }` |
| `unarchived` | `{}` |

Rows are written in the same transaction as the change they describe. A change that alters
nothing writes no row. Moving within the same column (reorder only) writes no row.

### `task_attachments`

`id`, `taskId` (cascade), `storageKey`, `url`, `contentType`, `size`, `uploadedById`,
`createdAt`. One row per image uploaded through the editor.

## Rich text and images

- Editor: TipTap (ProseMirror). Extensions: bold, italic, lists, checklists, links, inline
  code, code block, image (paste and drop).
- Persisted as TipTap JSON, never HTML. Rendering is done from the JSON, with no
  `dangerouslySetInnerHTML`.
- The API validates the document with a Zod schema that whitelists node and mark types and
  allows image `src` only from the configured storage origin.
- Image flow: the editor uploads the file to `tasks.uploadImage` (multipart endpoint),
  which stores it through `StorageProvider` (R2), inserts a `task_attachments` row and returns
  the URL. Limits: image MIME types only, 5 MB each.
- Images uploaded while a task is not yet saved are attached to a draft id and linked on
  create. Orphans (uploaded but never referenced in the saved document) are removed by the
  service on save when it diffs referenced URLs against `task_attachments`.
- Plain text is derived from the JSON by a shared helper and used for search and for any
  future notification body.
- The editor bundle is loaded with `dynamic import`: it is only needed in the task form and
  detail.

## API (`apps/api/src/modules/tasks`)

Follows `docs/backend/architecture.md`: `tasks.resource.ts`, `tasks.repository.ts`,
`tasks.service.ts`, `tasks.router.ts`, plus `tasks.subjects.ts` for the subject registry.
Zod contract in `packages/schemas/src/tasks.ts`.

Procedures (all `guardedProcedure({ [RESOURCES.TASKS]: [ACTIONS.X] })`):

| Procedure | Action | Notes |
|---|---|---|
| `list` | read | paginated; filters: `subjectType`, `subjectId`, `assigneeId`, `status`, `search`, `archived` (requires `view_archived`) |
| `board` | read | all active tasks grouped by status, same filters, ordered by `position`; `archived: true` (requires `view_archived`) returns archived ones instead |
| `get` | read | task + comments + history merged by date |
| `create` | create | validates subject through the registry, appends to end of `todo` |
| `update` | update | title, description, priority, due date, assignee; writes history |
| `move` | update | `{ id, status, position }`; renumbers affected column in one transaction |
| `delete` | delete | cascades comments, history and attachments; removes files from R2 |
| `archive` / `unarchive` | update | manual; writes `archived` / `unarchived` history |
| `comments.add` / `edit` / `delete` | comment | edit and delete: author only, or users with `delete` |
| `uploadImage` | create or update | see above |

Errors: new codes under `ErrorCodes.tasks.*` (not found, invalid subject, invalid assignee,
invalid document, comment not found, image too large or wrong type) with translations in
`apps/web/src/locales/*/api.json`.

Permissions: new `task` resource in `@repo/guards` statements with actions `read`, `create`,
`update`, `delete`, `comment`, `view_archived`, assigned to roles in `rolesPermissions.matrix.ts`.

`tasks.subjects.ts` is the only file that knows about events. Everything else operates on
`subjectType`/`subjectId`.

## Web (`apps/web/src/features/tasks`)

Structure and patterns per `docs/frontend/architecture.md` (feature-sliced, tRPC hooks,
`<Can>`/`useCan`, i18n es/en). Styling per `docs/frontend/styling-guide.md`; icons from
`lucide-react`; dates through `useDateFormatter`.

- **Kanban board** (`/tasks`): four columns by status, task cards (title, priority, assignee,
  due date, event label). Filters by event and assignee.
- **Event tab "Tasks"**: the same board component filtered by the event; creating a task there
  pre-fills the subject.
- **Task detail** (drawer): editable fields, rich-text description, and a timeline that merges
  comments and history by date. Each history entry shows actor, action and timestamp. Edited
  comments show "edited by X, date".
- **Mobile-first**: columns scroll horizontally with snap; status changes through a menu on
  the card. Drag and drop (dnd-kit) is enabled from `md` up. The detail opens full-screen on
  mobile.
- `useMoveTask` applies an optimistic update to the board cache and rolls back on error.

## Testing

Vitest, per targeted-test workflow:

- Service: archiving (manual, automatic on cancel, read-only once archived, idempotent), status transitions (including `completedAt`), history row per change, no row when
  nothing changes, permission and author rules for comments, subject validation, orphan image
  cleanup, quote cancellation archiving the event's tasks.
- Repository: `move` renumbering keeps positions contiguous.
- Schemas: TipTap document whitelist (rejects unknown nodes and foreign image origins).
- Web: `useMoveTask` optimistic update and rollback.

## Archiving

- Archived tasks are hidden from the board and lists by default and are read-only: `update`,
  `move` and `archive` of an already-archived task are rejected. Comments stay open.
- Manual: `archive` / `unarchive` on any task. Unarchiving a task whose event is cancelled is
  rejected (cancellation is final: the quote stage has no outgoing transitions).
- Automatic: `QuotesService.cancel` resolves the quote's event id and calls
  `TasksService.archiveBySubject('event', eventId, actorId)` right after the stage update.
  They are two repositories, so it is not one transaction; the call is idempotent (already
  archived tasks are skipped) so a retry is safe. History rows use `reason: 'subject_cancelled'`.
- Web: a "Show archived" filter visible only with `view_archived`, and a banner on archived
  tasks in the detail.

## Hooks for the next specs

`dueDate` and `assigneeId` are the inputs the reminders spec needs; the generic subject link
lets a future notification point at the task without schema changes. Multi-tenant port: add
`tenantId` to the four tables and to every repository query, scope the subject registry per
tenant, and gate the module behind the module/add-on system.
