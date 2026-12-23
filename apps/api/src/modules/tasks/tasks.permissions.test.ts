import { describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES, ROLES, hasPermission } from '@repo/guards';
import { assertCanViewArchived } from './tasks.permissions';

type TaskAction =
  'read' | 'create' | 'update' | 'delete' | 'comment' | 'view_archived' | 'view_history';
const can = (role: string, action: TaskAction) =>
  hasPermission(role, { [RESOURCES.TASK]: [action] });

describe('task permissions matrix', () => {
  it('superadmin and admin manage tasks and comment', () => {
    for (const role of [ROLES.SUPERADMIN, ROLES.ADMIN]) {
      for (const action of [
        ACTIONS.READ,
        ACTIONS.CREATE,
        ACTIONS.UPDATE,
        ACTIONS.DELETE,
        ACTIONS.COMMENT,
      ]) {
        expect(can(role, action)).toBe(true);
      }
    }
  });

  it('operator can work on tasks but not delete them', () => {
    expect(can(ROLES.OPERATOR, ACTIONS.READ)).toBe(true);
    expect(can(ROLES.OPERATOR, ACTIONS.UPDATE)).toBe(true);
    expect(can(ROLES.OPERATOR, ACTIONS.COMMENT)).toBe(true);
    expect(can(ROLES.OPERATOR, ACTIONS.DELETE)).toBe(false);
  });

  it('member has no task access', () => {
    expect(can(ROLES.MEMBER, ACTIONS.READ)).toBe(false);
  });

  it('only superadmin lists archived tasks', () => {
    expect(can(ROLES.SUPERADMIN, ACTIONS.VIEW_ARCHIVED)).toBe(true);
    expect(can(ROLES.ADMIN, ACTIONS.VIEW_ARCHIVED)).toBe(false);
    expect(can(ROLES.OPERATOR, ACTIONS.VIEW_ARCHIVED)).toBe(false);
  });
});

it('only superadmin sees task history', () => {
  expect(can(ROLES.SUPERADMIN, ACTIONS.VIEW_HISTORY)).toBe(true);
  expect(can(ROLES.ADMIN, ACTIONS.VIEW_HISTORY)).toBe(false);
  expect(can(ROLES.OPERATOR, ACTIONS.VIEW_HISTORY)).toBe(false);
});

describe('assertCanViewArchived', () => {
  it('lets anyone through when archived is not requested', () => {
    expect(() => assertCanViewArchived(ROLES.OPERATOR, undefined)).not.toThrow();
    expect(() => assertCanViewArchived(ROLES.OPERATOR, false)).not.toThrow();
  });

  it('forbids archived: true without the view_archived permission', () => {
    expect(() => assertCanViewArchived(ROLES.ADMIN, true)).toThrowError(
      expect.objectContaining({ code: 'FORBIDDEN' }),
    );
  });

  it('allows archived: true with the permission', () => {
    expect(() => assertCanViewArchived(ROLES.SUPERADMIN, true)).not.toThrow();
  });
});
