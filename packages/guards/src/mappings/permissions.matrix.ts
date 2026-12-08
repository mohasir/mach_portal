import { ACTIONS, RESOURCES, type ActionType, type ResourceType } from '../constants/index';

export type PermissionsMatrixItem = {
  resource: ResourceType;
  actions: readonly ActionType[];
};

const {
  CREATE,
  READ,
  UPDATE,
  DELETE,
  DISABLE,
  ENABLE,
  DUPLICATE,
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
const CRUD = [CREATE, READ, UPDATE, DELETE] as const;
// Settings resources are singleton rows or fixed catalogs — no create/delete.
// `view` (not `read`) gates whether the section shows up in the FE — the
// underlying data is read unconditionally at the code level where the app
// needs it (see config.router.ts's `get`).
const VIEW_UPDATE = [VIEW, UPDATE] as const;
// `dashboard` is read-only (aggregation queries, no CRUD). `read` still gates
// page-level access (nav item + route-access); the other three gate one
// dashboard block each, independently of one another.
const DASHBOARD_VIEWS = [READ, VIEW_SUMMARY, VIEW_QUOTES_CHART, VIEW_TOP_PRODUCTS] as const;

export const permissionsMatrix = [
  { resource: RESOURCES.DASHBOARD, actions: DASHBOARD_VIEWS },
  {
    resource: RESOURCES.EVENT,
    actions: [...CRUD, MANAGE_SELECTIONS, MANAGE_STAFF_ASSIGNMENTS, RESCHEDULE, VIEW_RESCHEDULES],
  },
  { resource: RESOURCES.PAYMENT, actions: [CREATE, READ, DELETE, ACTIONS.UPLOAD_ATTACHMENT] },
  { resource: RESOURCES.CLIENT, actions: CRUD },
  {
    resource: RESOURCES.QUOTE,
    actions: [...CRUD, MANAGE_LINE_PRICING, MANAGE_ASSIGNMENT, REGENERATE_PDF, VIEW_ARCHIVED],
  },
  { resource: RESOURCES.PIPELINE, actions: CRUD },
  { resource: RESOURCES.STAFF, actions: CRUD },
  { resource: RESOURCES.PRODUCT, actions: [...CRUD, DISABLE, ENABLE, DUPLICATE] },
  { resource: RESOURCES.PRODUCT_OPTION, actions: [DELETE] },
  { resource: RESOURCES.PRICE_TIERS, actions: CRUD },
  // No delete: system units cannot be deleted and own units are deactivated instead.
  { resource: RESOURCES.UNIT_OF_MEASURE, actions: [CREATE, READ, UPDATE, DISABLE, ENABLE] },
  // Delete only succeeds for a category without products; one in use is deactivated instead.
  { resource: RESOURCES.PRODUCT_CATEGORY, actions: [...CRUD, DISABLE, ENABLE] },
  // Internal cost of a product: hidden from API responses and rejected on write without it.
  { resource: RESOURCES.PRODUCT_COST, actions: [READ, UPDATE] },
  // No delete: a quote keeps a copy of each charge, and a type no longer offered is deactivated.
  { resource: RESOURCES.CHARGE_TYPE, actions: [CREATE, READ, UPDATE, DISABLE, ENABLE] },
  // No delete: payments keep pointing at a method that is no longer offered.
  { resource: RESOURCES.PAYMENT_METHOD, actions: [CREATE, READ, UPDATE, DISABLE, ENABLE] },
  // No update or delete: an issued invoice is a frozen copy and is voided instead.
  { resource: RESOURCES.INVOICE, actions: [CREATE, READ, VOID, REGENERATE_PDF] },
  { resource: RESOURCES.INVOICE_SETTINGS, actions: VIEW_UPDATE },
  { resource: RESOURCES.EVENT_TYPE, actions: CRUD },
  { resource: RESOURCES.RESCHEDULE_REASON, actions: [VIEW, ...CRUD] },
  { resource: RESOURCES.TAX_RATES, actions: VIEW_UPDATE },
  { resource: RESOURCES.QUOTE_DEFAULTS, actions: VIEW_UPDATE },
  { resource: RESOURCES.QUOTE_STAGES, actions: VIEW_UPDATE },
  { resource: RESOURCES.CATALOG_PREFERENCES, actions: VIEW_UPDATE },
  { resource: RESOURCES.QUOTE_PDF_TEMPLATE, actions: VIEW_UPDATE },
  { resource: RESOURCES.ORGANIZATION_PROFILE, actions: VIEW_UPDATE },
  { resource: RESOURCES.QUOTE_BUILDER_PREFERENCES, actions: VIEW_UPDATE },
  { resource: RESOURCES.PIPELINE_PREFERENCES, actions: VIEW_UPDATE },
  { resource: RESOURCES.LOCATION_SETTINGS, actions: VIEW_UPDATE },
  { resource: RESOURCES.ROLE, actions: CRUD },
] as const satisfies readonly PermissionsMatrixItem[];
