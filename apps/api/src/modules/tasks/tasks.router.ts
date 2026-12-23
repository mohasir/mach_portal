import {
  addTaskCommentSchema,
  createTaskSchema,
  deleteTaskCommentSchema,
  editTaskCommentSchema,
  moveTaskSchema,
  taskBoardQuerySchema,
  taskIdSchema,
  tasksListQuerySchema,
  updateTaskSchema,
} from '@repo/schemas';
import { RESOURCES, ACTIONS, hasPermission } from '@repo/guards';
import { router, guardedProcedure } from '../../core/trpc/trpc';
import { tasksService as service } from './tasks.container';
import { assertCanViewArchived } from './tasks.permissions';

type Ctx = { user: { id: string; role?: string | null } };
const roleOf = (ctx: Ctx) => ctx.user.role;

const read = guardedProcedure({ [RESOURCES.TASK]: [ACTIONS.READ] });
const create = guardedProcedure({ [RESOURCES.TASK]: [ACTIONS.CREATE] });
const update = guardedProcedure({ [RESOURCES.TASK]: [ACTIONS.UPDATE] });
const remove = guardedProcedure({ [RESOURCES.TASK]: [ACTIONS.DELETE] });
const comment = guardedProcedure({ [RESOURCES.TASK]: [ACTIONS.COMMENT] });

export const tasksRouter = router({
  config: read.query(() => service.config()),

  assignees: read.query(() => service.assignees()),

  list: read.input(tasksListQuerySchema).query(({ input, ctx }) => {
    assertCanViewArchived(roleOf(ctx), input.archived);
    return service.list(input);
  }),

  board: read.input(taskBoardQuerySchema).query(({ input, ctx }) => {
    assertCanViewArchived(roleOf(ctx), input.archived);
    return service.board(input);
  }),

  get: read.input(taskIdSchema).query(({ input, ctx }) =>
    service.get(input.id, {
      canViewHistory: hasPermission(roleOf(ctx), { [RESOURCES.TASK]: [ACTIONS.VIEW_HISTORY] }),
    }),
  ),

  create: create
    .input(createTaskSchema)
    .mutation(({ input, ctx }) => service.create(input, ctx.user.id)),

  update: update
    .input(updateTaskSchema)
    .mutation(({ input, ctx }) => service.update(input, ctx.user.id)),

  move: update.input(moveTaskSchema).mutation(({ input, ctx }) => service.move(input, ctx.user.id)),

  archive: update
    .input(taskIdSchema)
    .mutation(({ input, ctx }) => service.archive(input.id, ctx.user.id)),

  unarchive: update
    .input(taskIdSchema)
    .mutation(({ input, ctx }) => service.unarchive(input.id, ctx.user.id)),

  delete: remove.input(taskIdSchema).mutation(({ input }) => service.remove(input.id)),

  comments: router({
    add: comment
      .input(addTaskCommentSchema)
      .mutation(({ input, ctx }) => service.addComment(input, ctx.user.id)),

    edit: comment.input(editTaskCommentSchema).mutation(({ input, ctx }) =>
      service.editComment(input, {
        id: ctx.user.id,
        canDeleteAny: hasPermission(roleOf(ctx), { [RESOURCES.TASK]: [ACTIONS.DELETE] }),
      }),
    ),

    delete: comment.input(deleteTaskCommentSchema).mutation(({ input, ctx }) =>
      service.deleteComment(input.commentId, {
        id: ctx.user.id,
        canDeleteAny: hasPermission(roleOf(ctx), { [RESOURCES.TASK]: [ACTIONS.DELETE] }),
      }),
    ),
  }),
});
