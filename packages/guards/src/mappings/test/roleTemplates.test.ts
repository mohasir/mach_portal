import { describe, expect, it } from 'vitest';
import { ROLES } from '../../constants/index';
import { isCatalogPermission } from '../../core/catalog';
import { rolesPermissionsMatrix } from '../rolesPermissions.matrix';
import { ROLE_TEMPLATES } from '../roleTemplates';

const template = (key: string) => ROLE_TEMPLATES.find((t) => t.key === key)!;

describe('ROLE_TEMPLATES', () => {
  it('defines the three base roles', () => {
    expect(ROLE_TEMPLATES.map((t) => t.key).sort()).toEqual(
      [ROLES.ADMIN, ROLES.OPERATOR, ROLES.SUPERADMIN].sort(),
    );
  });

  it('marks only superadmin as owner, with no stored permissions', () => {
    expect(ROLE_TEMPLATES.filter((t) => t.isOwner).map((t) => t.key)).toEqual([ROLES.SUPERADMIN]);
    expect(template(ROLES.SUPERADMIN).permissions).toEqual([]);
  });

  it.each([ROLES.ADMIN, ROLES.OPERATOR])('%s permissions match the matrix', (key) => {
    const expected = Object.entries(
      rolesPermissionsMatrix.find((r) => r.role === key)!.permissions,
    ).flatMap(([resource, grant]) => {
      const actions = Array.isArray(grant) ? grant : grant.actions;
      const scope = Array.isArray(grant) ? 'all' : grant.scope;
      return actions.map((action: string) => ({ resource, action, scope }));
    });
    const sort = (xs: typeof expected) =>
      [...xs].sort((a, b) =>
        `${a.resource}.${a.action}`.localeCompare(`${b.resource}.${b.action}`),
      );
    expect(sort([...template(key).permissions])).toEqual(sort(expected));
  });

  it('keeps operator scope own on quote and event', () => {
    const perms = template(ROLES.OPERATOR).permissions;
    expect(perms.find((p) => p.resource === 'quote' && p.action === 'read')?.scope).toBe('own');
    expect(perms.find((p) => p.resource === 'event' && p.action === 'read')?.scope).toBe('own');
    expect(perms.find((p) => p.resource === 'client' && p.action === 'read')?.scope).toBe('all');
  });

  it('only holds permissions a tenant role may grant', () => {
    for (const t of ROLE_TEMPLATES)
      for (const p of t.permissions) expect(isCatalogPermission(p.resource, p.action)).toBe(true);
  });

  it('gives units of measure to the roles that administer the catalog, at the product level', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'unit_of_measure')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['create', 'disable', 'read', 'update']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual(['read']);
    expect(isCatalogPermission('unit_of_measure', 'enable')).toBe(true);
    expect(isCatalogPermission('unit_of_measure', 'delete')).toBe(false);
  });

  it('gives product categories to the roles that administer the catalog, at the product level', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'product_category')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['create', 'delete', 'disable', 'read', 'update']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual(['read']);
    expect(isCatalogPermission('product_category', 'enable')).toBe(true);
    expect(isCatalogPermission('product_category', 'delete')).toBe(true);
  });

  it('gives charge types to the roles that manage tax rates, operators read them', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'charge_type')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['create', 'disable', 'read', 'update']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual(['read']);
    expect(isCatalogPermission('charge_type', 'enable')).toBe(true);
    expect(isCatalogPermission('charge_type', 'delete')).toBe(false);
  });

  it('gives payment methods to the roles that manage tax rates, operators read them', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'payment_method')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['create', 'disable', 'read', 'update']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual(['read']);
    for (const action of ['create', 'read', 'update', 'disable', 'enable'])
      expect(isCatalogPermission('payment_method', action)).toBe(true);
    expect(isCatalogPermission('payment_method', 'delete')).toBe(false);
  });

  it('gives the operating location settings to the roles that manage tax rates', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'location_settings')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['update', 'view']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual([]);
    expect(isCatalogPermission('location_settings', 'update')).toBe(true);
    expect(isCatalogPermission('location_settings', 'create')).toBe(false);
  });

  it('keeps the product cost to the roles that administer the catalog', () => {
    const actionsOf = (key: string) =>
      template(key)
        .permissions.filter((p) => p.resource === 'product_cost')
        .map((p) => p.action)
        .sort();
    expect(actionsOf(ROLES.ADMIN)).toEqual(['read', 'update']);
    expect(actionsOf(ROLES.OPERATOR)).toEqual([]);
    expect(isCatalogPermission('product_cost', 'read')).toBe(true);
    expect(isCatalogPermission('product_cost', 'update')).toBe(true);
    expect(isCatalogPermission('product_cost', 'create')).toBe(false);
  });

  it('gives admin a few hard-coded grants', () => {
    const perms = template(ROLES.ADMIN).permissions;
    expect(perms).toContainEqual({ resource: 'user', action: 'list', scope: 'all' });
    expect(perms).toContainEqual({ resource: 'quote', action: 'manage_assignment', scope: 'all' });
    expect(perms.some((p) => p.resource === 'role')).toBe(false);
  });

  it('gives invoices to admin in full and lets operators create and read their own', () => {
    const grants = (key: string, resource: string) =>
      template(key)
        .permissions.filter((p) => p.resource === resource)
        .map((p) => `${p.action}:${p.scope}`)
        .sort();
    expect(grants(ROLES.ADMIN, 'invoice')).toEqual([
      'create:all',
      'read:all',
      'regenerate_pdf:all',
      'void:all',
    ]);
    expect(grants(ROLES.OPERATOR, 'invoice')).toEqual(['create:own', 'read:own']);
    expect(grants(ROLES.ADMIN, 'invoice_settings')).toEqual(['update:all', 'view:all']);
    expect(grants(ROLES.OPERATOR, 'invoice_settings')).toEqual([]);
  });

  it('gives the organization profile to no template but the owner', () => {
    for (const { permissions } of ROLE_TEMPLATES) {
      expect(permissions.map((p) => p.resource)).not.toContain('organization_profile');
    }
    expect(isCatalogPermission('organization_profile', 'view')).toBe(true);
    expect(isCatalogPermission('organization_profile', 'update')).toBe(true);
  });
});
