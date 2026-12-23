# Tasks Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the tasks module: tasks linked to events, kanban board, rich-text detail with comments, and a full activity history.

**Architecture:** New API module `tasks` (`resource → repository → service → router`) with a generic, optional `subjectType`/`subjectId` link resolved by a registry file that is the only code aware of events. Web feature `tasks` provides the board, the detail drawer (TipTap editor, comments, merged timeline) and an event tab reusing the same board. History is append-only and written in the same transaction as each change.

**Tech Stack:** Express 5, tRPC v11, Drizzle (Postgres), Zod, Vitest, multer + R2 `StorageProvider`; Next.js 15, React 19, AntD v6, Tailwind v4, TanStack Query, `@dnd-kit` (already installed), TipTap (new).

**Spec:** `docs/superpowers/specs/2026-12-22-tasks-module-design.md`

## Global Constraints

- Follow `docs/backend/architecture.md` (API) and `docs/frontend/architecture.md` + `docs/frontend/styling-guide.md` (web). Read them before the first task of each side.
- Mobile-first; no CSS modules, inline styles or hex colors; icons from `lucide-react`; dates through `useDateFormatter`; no `uppercase`; buttons filled/primary, never plain outlined AntD `Button`.
- Code comments in English, only where they explain a non-obvious why.
- Status enum: `todo | in_progress | in_review | done`. Priority enum: `low | medium | high`.
- Images: image MIME types only, 5 MB max each. TipTap JSON is the only stored format; never render HTML.
- Single assignee; no subtasks, labels, configurable columns, reminders or push in this plan.
- Never start servers or open the browser. Verify with `pnpm --filter api test <file>`, `pnpm check-types`. The schema is applied by the user with `pnpm --filter api db:push`.
- Git: do not commit per task. Each task ends with a checkpoint (tests + types green) and the changes stay uncommitted until the user asks. Ask before any commit or push.
- Run only the tests of the file you changed; the full suite (`pnpm test`) once at the end.

## Review Focus

- Archived tasks reject `update`, `move` and a second `archive`; `archiveBySubject` is idempotent; unarchiving a task of a cancelled event is rejected.
- Moving a task within its own column (reorder only) must not write a history row and must keep positions contiguous.
- Moving a task to an empty column, or to `position` beyond the end, clamps instead of erroring.
- A task whose `subjectType` is unknown, or whose subject id does not exist, is rejected on create.
- A pasted image whose URL is not under the storage origin is rejected by the document schema (no remote tracking pixels).
- Editing a comment as a non-author without `delete` permission is forbidden; deleting the last reference to an image removes the file from R2.
- `completedAt` is set when a task enters `done` and cleared when it leaves, including via drag and drop.

---

## File Structure

API (`apps/api/src`):
- `db/schema/tasks.ts` — four tables; re-export in `db/schema/index.ts`.
- `modules/tasks/tasks.subjects.ts` — subject registry (only file that knows events).
- `modules/tasks/tasks.resource.ts` — output mappers.
- `modules/tasks/tasks.positions.ts` — pure `computeMove` for column renumbering.
- `modules/tasks/tasks.repository.ts`, `tasks.service.ts`, `tasks.router.ts`.
- `modules/tasks/tasks.express.ts` + `tasks.controller.ts` — image upload route.
- Tests next to each file (`*.test.ts`).

Shared: `packages/schemas/src/tasks.ts` (+ export in `index.ts`), `packages/guards` (resource, action, matrices).

Web (`apps/web/src`): `features/tasks/{components,hooks,types.ts,index.ts}`, `app/admin/tasks/page.tsx`, nav item, `locales/{es,en}/tasks.json`, `api.json` error keys, "Tasks" tab in `features/events/components/detail/EventDetailPage.tsx`.

---

### Task 1: Permissions and shared contract

**Files:**
- Modify: `packages/guards/src/constants/resources.ts`, `packages/guards/src/constants/actions.ts`, `packages/guards/src/mappings/permissions.matrix.ts`, `packages/guards/src/mappings/rolesPermissions.matrix.ts`
- Create: `packages/schemas/src/tasks.ts`; Modify: `packages/schemas/src/index.ts`
- Test: `packages/schemas/src/tasks.test.ts` (use the runner already configured for that package; if none exists, place the test at `apps/api/src/modules/tasks/tasks.schemas.test.ts`)

**Interfaces:**
- Produces: `RESOURCES.TASK = 'task'`, `ACTIONS.COMMENT = 'comment'` (`ACTIONS.VIEW_ARCHIVED` already exists); in `@repo/schemas`: `TASK_STATUSES`, `TASK_PRIORITIES`, `taskDocSchema`, `tasksListQuerySchema`, `taskBoardQuerySchema`, `createTaskSchema`, `updateTaskSchema`, `moveTaskSchema`, `addTaskCommentSchema`, `editTaskCommentSchema`, `deleteTaskCommentSchema`, `TASK_IMAGE_MAX_SIZE_BYTES = 5 * 1024 * 1024`, `TASK_IMAGE_MIME_TYPES`, types `TaskStatus`, `TaskPriority`, `TaskDoc`, `CreateTaskInput`, `UpdateTaskInput`, `MoveTaskInput`.

- [ ] **Step 1: Write failing tests for `taskDocSchema`** — assertions: accepts a doc with paragraph/bold/bulletList/taskList/image whose `src` starts with the storage origin; rejects an unknown node type (`{type:'iframe'}`); rejects an image `src` from `https://evil.example/x.png`; rejects a non-`doc` root. Also `moveTaskSchema` rejects negative `position`; `createTaskSchema` requires `subjectType` and `subjectId` together or neither.
- [ ] **Step 2: Run to confirm failure.**
- [ ] **Step 3: Implement** the contract in `packages/schemas/src/tasks.ts`. Image origin check receives the allowed origin through a factory `makeTaskDocSchema(allowedImageOrigin: string)`; export `taskDocSchema` built from `process.env`-free default that only checks the shape, and have the API service call `assertImagesInStorage(doc, origin)` (exported helper `collectImageUrls(doc: TaskDoc): string[]` also lives here and is reused by Task 5). Validation messages are i18n keys, as in other schema files.
- [ ] **Step 4: Add the guards.** `TASK` resource, `COMMENT` action, matrix entry `{ resource: RESOURCES.TASK, actions: [...CRUD, COMMENT, VIEW_ARCHIVED] }`, and grant to the same roles that hold `RESOURCES.EVENT` today (mirror that entry in `rolesPermissions.matrix.ts`; `COMMENT` goes to every role that gets `READ`; `VIEW_ARCHIVED` follows how `quote` grants it). Add `archived: z.boolean().optional()` to `tasksListQuerySchema` and `taskBoardQuerySchema`.
- [ ] **Step 5: Run tests and `pnpm check-types`.** Expected: PASS, no type errors.
- [ ] **Step 6: Checkpoint** (no commit).

---

### Task 2: Database schema and error codes

**Files:**
- Create: `apps/api/src/db/schema/tasks.ts`; Modify: `apps/api/src/db/schema/index.ts`, `apps/api/src/lib/errors/constants.ts`, `apps/web/src/locales/{es,en}/api.json`

**Interfaces:**
- Produces: Drizzle tables `tasks`, `taskComments`, `taskHistory`, `taskAttachments` exactly as in the spec's data model (`tasks` also has `archivedAt` and `archivedById`; `taskAttachments.taskId` is nullable so images uploaded before the first save can be linked on create; cascade when set). Check constraint: `subject_type` and `subject_id` both null or both set. Indexes from the spec. `ErrorCodes.task.{NOT_FOUND, INVALID_SUBJECT, INVALID_ASSIGNEE, INVALID_DOCUMENT, COMMENT_NOT_FOUND, COMMENT_FORBIDDEN, IMAGE_TOO_LARGE, IMAGE_INVALID_TYPE, IMAGE_UPLOAD_FAILED}`.

- [ ] **Step 1: Create the tables** following the style of `db/schema/events.ts` (`eventHistory` is the template for `taskHistory`).
- [ ] **Step 2: Add error codes and es/en translations** under the same keys the existing codes use in `api.json`.
- [ ] **Step 3: `pnpm check-types`.** Expected: PASS.
- [ ] **Step 4: Ask the user to run `pnpm --filter api db:push`** and wait for confirmation before Task 3's integration-dependent code is exercised (unit tests use fakes and do not need it).
- [ ] **Step 5: Checkpoint** (no commit).

---

### Task 3: Subject registry, resource mappers and move algorithm

**Files:**
- Create: `apps/api/src/modules/tasks/tasks.subjects.ts`, `tasks.resource.ts`, `tasks.positions.ts`
- Test: `apps/api/src/modules/tasks/tasks.positions.test.ts`, `tasks.subjects.test.ts`

**Interfaces:**
- Produces:
  - `computeMove(column: { id: string }[], movingId: string, toIndex: number): { id: string; position: number }[]` — returns the new 0-based positions for the whole destination column after inserting `movingId` at `toIndex` (clamped to `[0, length]`; `movingId` removed from `column` first if present).
  - `resolveSubject(type: string, id: string, deps): Promise<{ label: string } | null>` and `SUBJECT_TYPES`; `deps` carries the events repository so the registry stays testable. `event` resolves to the event's client name plus date.
  - `taskResource(row)`, `taskCollectionResource(rows)`, `taskHistoryResource(row)`, `taskCommentResource(row)`.

- [ ] **Step 1: Write failing tests** for `computeMove`: reorder within a column yields contiguous 0..n-1; insert at index beyond end clamps; insert into empty column gives `[{id, position: 0}]`; moving to the same index returns identical order (caller uses this to skip history). For `resolveSubject`: unknown type → `null`; `event` with a missing id → `null`.
- [ ] **Step 2: Run to confirm failure.**
- [ ] **Step 3: Implement** the three files. `SUBJECT_TYPES` is the single list the schema layer references for allowed `subjectType` values.
- [ ] **Step 4: Run both test files.** Expected: PASS.
- [ ] **Step 5: Checkpoint** (no commit).

---

### Task 4: Repository and service (CRUD, move, comments, history)

**Files:**
- Create: `apps/api/src/modules/tasks/tasks.repository.ts`, `tasks.service.ts`
- Test: `apps/api/src/modules/tasks/tasks.service.test.ts`

**Interfaces:**
- Consumes: Task 1 schemas, Task 2 tables, Task 3 `computeMove`/`resolveSubject`.
- Produces: `TasksRepository` (constructor takes `Database`) with `findPaginated`, `findBoard`, `findById`, `create`, `update`, `move`, `deleteById`, `archive`, `unarchive`, `archiveBySubject`, comment CRUD, `appendHistory(tx, rows)`, `listTimeline(taskId)`. Every mutating method that changes a task runs in `db.transaction` and writes its history rows inside it. `TasksService` (constructor takes `TasksRepository`, `StorageProvider`, subject deps, `storageOrigin: string`) with `list`, `board`, `get`, `create`, `update`, `move`, `remove`, `archive`, `unarchive`, `archiveBySubject(type: string, id: string, actorId: string)`, `addComment`, `editComment`, `deleteComment`.
- Actor/permission inputs: methods take `actor: { id: string; canDeleteAny: boolean }` where they need it (comments).

- [ ] **Step 1: Write failing service tests** using fake repositories (pattern in `events.service.reschedule.test.ts`). Test names and key assertions:
  - `create appends to end of todo and writes a created history row`
  - `create rejects unknown subjectType` → `AppError` with `ErrorCodes.task.INVALID_SUBJECT`; same for a missing subject id
  - `create rejects a document with an image outside the storage origin` → `INVALID_DOCUMENT`
  - `update writes one row per changed field and none when nothing changed`
  - `update records description_edited with no content in data`
  - `move to done sets completedAt; move out of done clears it`
  - `move within the same column and same index writes no history`
  - `move across columns writes status_changed {from,to}`
  - `editComment forbidden for non-author without delete permission` → `COMMENT_FORBIDDEN`; allowed for author; sets `editedAt`/`editedById` and writes `comment_edited`
  - `deleteComment by a user with canDeleteAny succeeds` and writes `comment_deleted`
  - `archive sets archivedAt and archivedById and writes archived {reason:'manual'}`
  - `archived task rejects update, move and a second archive`
  - `unarchive clears archivedAt and writes unarchived; rejected when the subject event is cancelled`
  - `archiveBySubject archives every active task of the subject, writes reason subject_cancelled, and skips already archived ones`
  - `list and board hide archived by default; archived:true returns only archived`
- [ ] **Step 2: Run to confirm failure.**
- [ ] **Step 3: Implement the repository.** `findBoard` returns every task ordered by `status, position` with the same filters as `list`. `listTimeline` returns history and comments merged and sorted by date descending, each tagged `kind: 'history' | 'comment'`.
- [ ] **Step 4: Implement the service.** History `data` shapes are exactly the spec table. Read the permission rules for who may edit/delete comments from the spec (author, or `canDeleteAny`).
- [ ] **Step 5: Run `tasks.service.test.ts`.** Expected: all PASS.
- [ ] **Step 6: Wire the automatic archive.** Add an optional constructor dependency to `QuotesService` typed as `{ archiveBySubject(type: string, id: string, actorId: string): Promise<void> }` and a repository method `QuotesRepository.findEventIdByQuoteId(quoteId: string): Promise<string | undefined>`. In `QuotesService.cancel`, after `updateStage` succeeds, resolve the event id and call `archiveBySubject('event', eventId, userId)` when one exists. Inject the `TasksService` where `quotes.router.ts` builds the service. Test in `apps/api/src/modules/quotes/quotes.cancel.test.ts`: cancel with an event archives tasks; cancel without an event (quote never approved) does not call the archiver.
- [ ] **Step 7: Checkpoint** (no commit).

---

### Task 5: Image upload and attachment sync

**Files:**
- Create: `apps/api/src/modules/tasks/tasks.express.ts`, `tasks.controller.ts`; Modify: `apps/api/src/server.ts`, `tasks.service.ts`, `tasks.repository.ts`
- Test: `apps/api/src/modules/tasks/tasks.attachments.test.ts`

**Interfaces:**
- Consumes: `collectImageUrls` (Task 1), `createUploadMiddleware`/`createUploadErrorHandler` (existing), `StorageProvider`.
- Produces: `POST /api/uploads/task-images` (`guardSession` with `{ [RESOURCES.TASK]: [ACTIONS.UPDATE] }`, field `file`, optional body `taskId`) returning `{ url: string }`; `TasksService.uploadImage(file, actor, taskId?)`; `TasksService.syncAttachments(taskId): Promise<void>`.

- [ ] **Step 1: Write failing tests**: `uploadImage stores under tasks/<id|draft>/ and inserts an attachment row`; `syncAttachments deletes rows and files for urls no longer referenced by the description or any comment`; `syncAttachments links unlinked uploads that are now referenced`; `create calls syncAttachments after insert`.
- [ ] **Step 2: Run to confirm failure.**
- [ ] **Step 3: Implement.** Mirror `events.express.ts` for the route (mount it in `server.ts` next to `/api/uploads/event-payments`, before `express.json()`). `update`, `addComment`, `editComment`, `deleteComment` and `create` call `syncAttachments`. Uploads never saved remain unlinked; this is a known limitation, no cleanup job in this plan.
- [ ] **Step 4: Run `tasks.attachments.test.ts` and `tasks.service.test.ts`.** Expected: PASS.
- [ ] **Step 5: Checkpoint** (no commit).

---

### Task 6: tRPC router and permission tests

**Files:**
- Create: `apps/api/src/modules/tasks/tasks.router.ts`, `tasks.permissions.test.ts`; Modify: `apps/api/src/core/trpc/router.ts`

**Interfaces:**
- Produces: `tasksRouter` registered as `appRouter.tasks` with `list`, `board`, `get`, `create`, `update`, `move`, `delete`, `archive`, `unarchive`, `comments.add|edit|delete`, using the procedures/guards table in the spec. `archive`/`unarchive` use `ACTIONS.UPDATE`; `archived: true` filters on `list`/`board` require `ACTIONS.VIEW_ARCHIVED` (otherwise `FORBIDDEN`); `comments.*` use `ACTIONS.COMMENT`; comment edit/delete pass `canDeleteAny` from `hasPermission(... [RESOURCES.TASK]: [ACTIONS.DELETE])`.

- [ ] **Step 1: Write failing permission tests** copying the approach of `events.permissions.test.ts`: a role without `task:create` is rejected on `create`; a role with only `read` can call `list`/`board`/`get` but not `move`; `comment` permission is required for `comments.add`; `archived: true` without `view_archived` is forbidden; `archive` requires `update`.
- [ ] **Step 2: Run to confirm failure.**
- [ ] **Step 3: Implement the router and register it.**
- [ ] **Step 4: Run `tasks.permissions.test.ts`, then `pnpm --filter api check-types`.** Expected: PASS.
- [ ] **Step 5: Checkpoint** (no commit). API side is complete here.

---

### Task 7: Web data layer and board hooks

**Files:**
- Create: `apps/web/src/features/tasks/types.ts`, `hooks/useTasksBoard.ts`, `hooks/useTask.ts`, `hooks/useTaskMutations.ts`, `hooks/useMoveTask.ts`, `helpers.ts`
- Test: `apps/web/src/features/tasks/helpers.test.ts`

**Interfaces:**
- Consumes: `RouterOutputs['tasks']['board'|'get']`, `MoveTaskInput`.
- Produces: `groupByStatus(tasks): Record<TaskStatus, Task[]>`; `applyMove(board, taskId, toStatus, toIndex): board` (pure, used for the optimistic update); `useTasksBoard(filters)`, `useTask(id)`, `useCreateTask`, `useUpdateTask`, `useDeleteTask`, `useArchiveTask` (archive and unarchive), `useAddComment`, `useEditComment`, `useDeleteComment`, `useMoveTask()` returning `{ moveTask(input), isPending }`.

- [ ] **Step 1: Write failing tests** for `applyMove`: moves across columns and renumbers both; same-column reorder; clamps index; does not mutate the input. `groupByStatus` returns all four keys even when empty.
- [ ] **Step 2: Run `pnpm --filter web test helpers`.** Expected: FAIL.
- [ ] **Step 3: Implement helpers and hooks** following `useEventStaff.ts` (`useApiError`, `App.useApp` messages, query invalidation by `trpc.tasks.pathFilter()`). `useMoveTask` does an optimistic `setQueryData` with `applyMove` in `onMutate`, restores the snapshot in `onError`, invalidates on settle.
- [ ] **Step 4: Run the helpers test and `pnpm --filter web check-types`.** Expected: PASS.
- [ ] **Step 5: Checkpoint** (no commit).

---

### Task 8: Board UI, page, navigation and i18n

**Files:**
- Create: `features/tasks/components/TasksPage.tsx`, `TaskBoard.tsx`, `TaskColumn.tsx`, `TaskCard.tsx`, `TaskFilters.tsx`, `CreateTaskModal.tsx`, `index.ts`; `apps/web/src/app/admin/tasks/page.tsx`; `locales/{es,en}/tasks.json`
- Modify: `lib/navigation/constants/items.ts`, `lib/navigation/config.ts`, `lib/navigation/constants/icons.tsx` (if icons are registered there), the i18n namespace registration used by other features

**Interfaces:**
- Consumes: Task 7 hooks. Produces: `<TaskBoard subject?={{ type, id }} />` (filters by subject when given, hides the event filter, pre-fills subject on create) and `<TasksPage />`.

- [ ] **Step 1: Read `docs/frontend/architecture.md` and a sibling feature page (e.g. `reschedule-reasons`) for the page/`<Can>`/`useCan` pattern.**
- [ ] **Step 2: Implement `TaskBoard`** mobile-first: columns in a horizontal scroll container with `snap-x`; each `TaskCard` shows title, priority tag, assignee, due date (`useDateFormatter`) and event label; a status menu on the card (`Dropdown`) moves the task on every viewport. From `md`, wrap the board in `@dnd-kit` `DndContext` + sortable columns and call `moveTask` on drag end (`onDragEnd` computes `status` and `position` from the over target).
- [ ] **Step 3: Implement filters** (assignee, event; search) and `CreateTaskModal` (title, priority, due date, assignee; subject pre-filled and read-only when given). Primary filled buttons only.
- [ ] **Step 4: Add the "Show archived" toggle to `TaskFilters`, rendered only with `useCan` on `task:view_archived`; archived cards are not draggable and show no status menu.
- [ ] **Step 5: Page, route, nav item (Tasks, lucide icon) gated by `task:read`, es/en strings.**
- [ ] **Step 6: `pnpm --filter web check-types`.** Expected: PASS.
- [ ] **Step 7: Checkpoint.** Tell the user what to verify by hand: archive and unarchive a task, show archived with and without the permission, create a task, change status from the card menu on a phone-width viewport, drag between columns on desktop, filters, permissions with a read-only role.

---

### Task 9: Rich-text editor, detail drawer, comments and timeline

**Files:**
- Create: `features/tasks/components/RichTextEditor.tsx`, `RichTextView.tsx`, `TaskDetailDrawer.tsx`, `TaskTimeline.tsx`, `TaskCommentForm.tsx`, `hooks/useTaskImageUpload.ts`
- Test: `features/tasks/components/timeline.helpers.test.ts` (pure helper `describeHistoryEntry(entry): { key: string; values: Record<string, string> }`)

**Interfaces:**
- Produces: `<RichTextEditor value onChange taskId? />` and `<RichTextView value />` (render from TipTap JSON, never HTML), `useTaskImageUpload(taskId?)` posting to `/api/uploads/task-images` and returning the URL; `<TaskDetailDrawer taskId onClose />`.

- [ ] **Step 1: Add dependencies:** `pnpm --filter web add @tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-image @tiptap/extension-link @tiptap/extension-task-list @tiptap/extension-task-item @tiptap/extension-placeholder`.
- [ ] **Step 2: Write failing test** for `describeHistoryEntry`: one case per history `type` in the spec table mapping to an i18n key and interpolation values (status labels, assignee names).
- [ ] **Step 3: Run to confirm failure; implement the helper.**
- [ ] **Step 4: Implement the editor** with StarterKit, Link, TaskList/TaskItem, Image, Placeholder. A `handlePaste`/`handleDrop` hook intercepts image files, calls `useTaskImageUpload`, and inserts the returned URL as an image node. Load `RichTextEditor` through `next/dynamic` (`ssr: false`) wherever it is used.
- [ ] **Step 5: Implement the drawer** (full-screen on mobile, side drawer from `md`): inline-editable title, status, priority, due date, assignee, description editor with explicit save, delete with confirm, archive/unarchive action (unarchive hidden when the event is cancelled), a read-only banner when archived (fields disabled, comments still enabled), `TaskTimeline` merging history and comments by date (each entry: actor, action, timestamp; edited comments show who edited and when), `TaskCommentForm` with the same editor.
- [ ] **Step 6: Open the drawer from card click and from a `?task=<id>` search param so it is linkable.**
- [ ] **Step 7: Run the helper test and `pnpm --filter web check-types`.** Expected: PASS.
- [ ] **Step 8: Checkpoint.** Tell the user what to verify: paste an image into the description and a comment, reload (image persists), edit as another user, history shows who/when for every change.

---

### Task 10: Event tab

**Files:**
- Modify: `apps/web/src/features/events/components/detail/EventDetailPage.tsx`, `apps/web/src/locales/{es,en}/events.json`

**Interfaces:**
- Consumes: `<TaskBoard subject={{ type: 'event', id }} />` exported from `features/tasks`.

- [ ] **Step 1: Add a "Tasks" tab** to the `Tabs` items in `EventDetailPage.tsx`, gated with `useCan` on `task:read`, rendering the board filtered by the event.
- [ ] **Step 2: Add `detail.tabs.tasks` to es/en `events.json`.**
- [ ] **Step 3: `pnpm check-types`.** Expected: PASS.
- [ ] **Step 4: Run the full suite once: `pnpm test`.** Expected: PASS.
- [ ] **Step 5: Final checkpoint.** List the changed files for the user and ask whether to commit. Note for the user: cancelling a quote now archives the tasks of its event.
