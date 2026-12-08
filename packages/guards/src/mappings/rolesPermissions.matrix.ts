import type { defaultStatements } from 'better-auth/plugins/admin/access';
import { ACTIONS, RESOURCES, ROLES, type RoleType } from '../constants/index';
import { permissionsMatrix } from './permissions.matrix';

// 'own' = row-level scoping (createdBy/assignedTo) applies when reading/writing that
// resource; 'all' = unrestricted, the default when a plain actions array is given.
export type ResourceScope = 'own' | 'all';

// A resource grant is either a plain actions array (implicit scope 'all', the common
// case) or an explicit { actions, scope } — lets one role mix scopes per resource
// (ej. QUOTE: 'own' pero PIPELINE: 'all' en el mismo rol).
export type ResourceGrant<Action> = Action[] | { actions: Action[]; scope: ResourceScope };

// Derived from `permissionsMatrix` (same pattern as `domainStatements` in
// core/access-control.ts) so each resource's array type is pinned to exactly the
// actions declared for THAT resource — not the full cross-resource action union.
// Without this, granting `upload_attachment` on `event` would widen every other
// resource's allowed values too, so a template could grant an action its resource lacks.
// `user` is better-auth's own resource (merged in separately via `defaultStatements`,
// see access-control.ts) — it lives outside `permissionsMatrix`, so it's added here as
// its own optional grant instead of widening the domain resources' mapped type above.
type UserResourceGrant = ResourceGrant<(typeof defaultStatements)['user'][number]>;

export type RolePermissions = Partial<{
  [Item in (typeof permissionsMatrix)[number] as Item['resource']]: ResourceGrant<
    Item['actions'][number]
  >;
}> & { user?: UserResourceGrant };

export type RolesPermissionsMatrixItem = {
  role: RoleType;
  permissions: RolePermissions;
};

const {
  CREATE,
  READ,
  UPDATE,
  DELETE,
  DISABLE,
  ENABLE,
  DUPLICATE,
  UPLOAD_ATTACHMENT,
  VIEW,
  MANAGE_SELECTIONS,
  MANAGE_LINE_PRICING,
  MANAGE_STAFF_ASSIGNMENTS,
  MANAGE_ASSIGNMENT,
  REGENERATE_PDF,
  VIEW_ARCHIVED,
  VIEW_SUMMARY,
  VIEW_QUOTES_CHART,
  VIEW_TOP_PRODUCTS,
  RESCHEDULE,
  VIEW_RESCHEDULES,
  VOID,
} = ACTIONS;

const CRUD = [CREATE, READ, UPDATE, DELETE];
// Superadmin gets both DISABLE and ENABLE; admin can disable but not re-enable
// (a soft-deleted product/section/item needs superadmin to bring back).
const PRODUCT_FULL = [...CRUD, DISABLE, ENABLE, DUPLICATE];
const PRODUCT_ADMIN = [...CRUD, DISABLE, DUPLICATE];
// Units of measure and product categories follow the product grants: only superadmin re-enables
// a disabled one.
const UNIT_FULL = [CREATE, READ, UPDATE, DISABLE, ENABLE];
const UNIT_ADMIN = [CREATE, READ, UPDATE, DISABLE];
const CATEGORY_FULL = [...CRUD, DISABLE, ENABLE];
const CATEGORY_ADMIN = [...CRUD, DISABLE];
const COST_FULL = [READ, UPDATE];
// Charge types are priced like the tax rates, so they go to the roles that manage those.
const CHARGE_TYPE_FULL = [CREATE, READ, UPDATE, DISABLE, ENABLE];
const CHARGE_TYPE_ADMIN = [CREATE, READ, UPDATE, DISABLE];
const PAYMENT_METHOD_FULL = [CREATE, READ, UPDATE, DISABLE, ENABLE];
const PAYMENT_METHOD_ADMIN = [CREATE, READ, UPDATE, DISABLE];
const INVOICE_FULL = [CREATE, READ, VOID, REGENERATE_PDF];
const READ_ONLY = [READ];
const VIEW_UPDATE = [VIEW, UPDATE];

const PAYMENT_FULL = [CREATE, READ, DELETE, UPLOAD_ATTACHMENT];
const EVENT_FULL = [
  ...CRUD,
  MANAGE_SELECTIONS,
  MANAGE_STAFF_ASSIGNMENTS,
  RESCHEDULE,
  VIEW_RESCHEDULES,
];
const DASHBOARD_FULL = [READ, VIEW_SUMMARY, VIEW_QUOTES_CHART, VIEW_TOP_PRODUCTS];
// Only admin/superadmin can override a quote line's quantity/price away from the
// catalog's price tiers, or reassign a quote to another user — operator (scope 'own')
// stays plain CRUD.
const QUOTE_FULL = [...CRUD, MANAGE_LINE_PRICING, MANAGE_ASSIGNMENT];
// Forcing a PDF regen (even when the current one isn't stale) and listing archived quotes are
// superadmin-only — admin stays on QUOTE_FULL without them.
const QUOTE_SUPERADMIN = [...QUOTE_FULL, REGENERATE_PDF, VIEW_ARCHIVED];

export const rolesPermissionsMatrix = [
  {
    role: ROLES.SUPERADMIN,
    permissions: {
      [RESOURCES.DASHBOARD]: DASHBOARD_FULL,
      [RESOURCES.EVENT]: EVENT_FULL,
      [RESOURCES.PAYMENT]: PAYMENT_FULL,
      [RESOURCES.CLIENT]: CRUD,
      [RESOURCES.QUOTE]: QUOTE_SUPERADMIN,
      [RESOURCES.PIPELINE]: CRUD,
      [RESOURCES.STAFF]: CRUD,
      [RESOURCES.PRODUCT]: PRODUCT_FULL,
      [RESOURCES.PRODUCT_OPTION]: [DELETE],
      [RESOURCES.PRICE_TIERS]: CRUD,
      [RESOURCES.UNIT_OF_MEASURE]: UNIT_FULL,
      [RESOURCES.PRODUCT_CATEGORY]: CATEGORY_FULL,
      [RESOURCES.PRODUCT_COST]: COST_FULL,
      [RESOURCES.CHARGE_TYPE]: CHARGE_TYPE_FULL,
      [RESOURCES.PAYMENT_METHOD]: PAYMENT_METHOD_FULL,
      [RESOURCES.INVOICE]: INVOICE_FULL,
      [RESOURCES.INVOICE_SETTINGS]: VIEW_UPDATE,
      [RESOURCES.EVENT_TYPE]: CRUD,
      [RESOURCES.RESCHEDULE_REASON]: [VIEW, ...CRUD],
      [RESOURCES.TAX_RATES]: VIEW_UPDATE,
      [RESOURCES.QUOTE_DEFAULTS]: VIEW_UPDATE,
      [RESOURCES.QUOTE_STAGES]: VIEW_UPDATE,
      [RESOURCES.CATALOG_PREFERENCES]: VIEW_UPDATE,
      [RESOURCES.QUOTE_PDF_TEMPLATE]: VIEW_UPDATE,
      [RESOURCES.ORGANIZATION_PROFILE]: VIEW_UPDATE,
      [RESOURCES.QUOTE_BUILDER_PREFERENCES]: VIEW_UPDATE,
      [RESOURCES.PIPELINE_PREFERENCES]: VIEW_UPDATE,
      [RESOURCES.LOCATION_SETTINGS]: VIEW_UPDATE,
    },
  },
  {
    role: ROLES.ADMIN,
    permissions: {
      // Needed to populate the user picker when reassigning a quote (QUOTE_FULL's
      // MANAGE_ASSIGNMENT) — admin still can't create/set-role/ban/delete users, that
      // stays superadmin-only.
      user: ['list'],
      [RESOURCES.DASHBOARD]: DASHBOARD_FULL,
      [RESOURCES.EVENT]: EVENT_FULL,
      [RESOURCES.PAYMENT]: PAYMENT_FULL,
      [RESOURCES.CLIENT]: CRUD,
      [RESOURCES.QUOTE]: QUOTE_FULL,
      [RESOURCES.PIPELINE]: CRUD,
      [RESOURCES.STAFF]: CRUD,
      [RESOURCES.PRODUCT]: PRODUCT_ADMIN,
      [RESOURCES.PRODUCT_OPTION]: [DELETE],
      [RESOURCES.PRICE_TIERS]: CRUD,
      [RESOURCES.UNIT_OF_MEASURE]: UNIT_ADMIN,
      [RESOURCES.PRODUCT_CATEGORY]: CATEGORY_ADMIN,
      [RESOURCES.PRODUCT_COST]: COST_FULL,
      [RESOURCES.CHARGE_TYPE]: CHARGE_TYPE_ADMIN,
      [RESOURCES.PAYMENT_METHOD]: PAYMENT_METHOD_ADMIN,
      [RESOURCES.INVOICE]: INVOICE_FULL,
      [RESOURCES.INVOICE_SETTINGS]: VIEW_UPDATE,
      [RESOURCES.EVENT_TYPE]: CRUD,
      // Only to populate the reason picker when rescheduling; the catalog page needs VIEW.
      [RESOURCES.RESCHEDULE_REASON]: READ_ONLY,
      [RESOURCES.TAX_RATES]: VIEW_UPDATE,
      [RESOURCES.QUOTE_DEFAULTS]: VIEW_UPDATE,
      // [RESOURCES.QUOTE_STAGES]: VIEW_ONLY,
      // [RESOURCES.CATALOG_PREFERENCES]: VIEW_ONLY,
      [RESOURCES.QUOTE_PDF_TEMPLATE]: VIEW_UPDATE,
      [RESOURCES.LOCATION_SETTINGS]: VIEW_UPDATE,
      // [RESOURCES.QUOTE_BUILDER_PREFERENCES]: VIEW_ONLY,
      // [RESOURCES.PIPELINE_PREFERENCES]: VIEW_ONLY,
    },
  },
  {
    role: ROLES.OPERATOR,
    permissions: {
      [RESOURCES.EVENT]: {
        actions: [READ, MANAGE_STAFF_ASSIGNMENTS, VIEW_RESCHEDULES],
        scope: 'own',
      },
      [RESOURCES.CLIENT]: CRUD,
      [RESOURCES.QUOTE]: { actions: CRUD, scope: 'own' },
      [RESOURCES.INVOICE]: { actions: [CREATE, READ], scope: 'own' },
      [RESOURCES.PIPELINE]: CRUD,
      [RESOURCES.PRODUCT]: READ_ONLY,
      [RESOURCES.UNIT_OF_MEASURE]: READ_ONLY,
      [RESOURCES.PRODUCT_CATEGORY]: READ_ONLY,
      [RESOURCES.CHARGE_TYPE]: READ_ONLY,
      [RESOURCES.PAYMENT_METHOD]: READ_ONLY,
      [RESOURCES.EVENT_TYPE]: READ_ONLY,
      [RESOURCES.STAFF]: READ_ONLY,
    },
  },
] satisfies readonly RolesPermissionsMatrixItem[];
