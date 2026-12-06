import { randomUUID } from 'node:crypto';
import { FEATURE_KEYS, isToggleable } from '@repo/guards';
import {
  QUOTE_STAGE,
  type CatalogKind,
  type UpdateLocationSettingsInput,
  type UserPreferences,
} from '@repo/schemas';
import { db as defaultDb, type Executor } from '../index';
import { organization } from '../schema';
import { listFeatures, setFeature } from '../../lib/features/admin';
import { setCatalogKind } from '../../lib/tenancy/profile';
import { TenancyRepository } from '../../lib/tenancy/tenancy.repository';
import { seedEventActivity, seedQuoteStageSettings, type SeedStageOverride } from './activity';
import { SEED_CATALOG, type SeedProduct } from './catalog';
import { seedChargeTypes } from './chargeTypes';
import { SEED_CLIENTS, seedClients, type SeedClient } from './clients';
import type { SeedAppSettings } from './config';
import { seedTenantDefaults } from './defaults';
import { seedEventPayments } from './eventPayments';
import { seedEvents } from './events';
import { seedInvoices } from './invoices';
import { seedLocationSettings } from './location';
import { SEED_PAYMENT_METHODS, seedPaymentMethods, type SeedPaymentMethod } from './paymentMethods';
import { seedQuoteStages } from './quoteStages';
import { SEED_QUOTES, seedQuotes, type SeedQuote } from './quotes';
import { SEED_STAFF, seedStaff, type SeedStaff } from './staff';
import { ensureAccount, ensureMembership, seedUsers, type SeedUser } from './users';

export const DEMO_PLATFORM_ADMIN_EMAIL = 'platform@demo.test';
export const DEMO_SHARED_USER_EMAIL = 'shared@demo.test';

export interface DemoProfile {
  slug: string;
  name: string;
  users: SeedUser[];
  sharedUserRole: SeedUser['role'];
  clients: SeedClient[];
  staff: SeedStaff[];
  catalogKind: CatalogKind;
  catalog: SeedProduct[];
  quotes: SeedQuote[];
  paymentMethods: SeedPaymentMethod[];
  appSettings: SeedAppSettings;
  stageOverrides: SeedStageOverride[];
  preferences: Partial<UserPreferences>;
}

// The demo clients' events happen in these three states, so the demo covers only them.
const DEMO_LOCATION: UpdateLocationSettingsInput = {
  enabled: true,
  country: 'US',
  depth: 2,
  scope: 'areas',
  areas: [
    { region: 'CT', locality: null },
    { region: 'NJ', locality: null },
    { region: 'NY', locality: null },
  ],
  askAddress: true,
};

const demoUsers = (domain: string, label: string): SeedUser[] => [
  { name: `Super ${label}`, email: `superadmin@${domain}`, role: 'superadmin' },
  { name: `Admin ${label}`, email: `admin@${domain}`, role: 'admin' },
  { name: `Operador ${label}`, email: `operator@${domain}`, role: 'operator' },
  { name: `Operador Dos ${label}`, email: `operator2@${domain}`, role: 'operator' },
  { name: `Operador Tres ${label}`, email: `operator3@${domain}`, role: 'operator' },
];

const SUR_CLIENTS: SeedClient[] = [
  {
    name: 'Valentina',
    lastName: 'Ortiz',
    documentType: 'national_id',
    documentNumber: '52983104',
    birthDate: '1988-09-02',
    gender: 'female',
    phoneType: 'mobile',
    email: 'valentina.ortiz@example.org',
    phone: '+12125550301',
    region: 'NY',
    locality: 'Yonkers',
    notes: 'Boda en jardín, 2026.',
  },
  {
    name: 'Gabriel',
    lastName: 'Moreno',
    documentType: 'passport',
    documentNumber: 'P7310462',
    email: 'gabriel.moreno@example.org',
    phone: '+12015550302',
    region: 'NJ',
    locality: 'Newark',
    address: '12 Ferry St',
  },
  {
    name: 'Isabella Cruz',
    email: 'isabella.cruz@example.org',
    phone: '+12035550303',
    region: 'CT',
    locality: 'Hartford',
    notes: 'Evento de empresa, ~80 personas.',
  },
  {
    name: 'Mateo Rojas',
    email: 'mateo.rojas@example.org',
    phone: '+13475550304',
    region: 'NY',
    locality: 'Albany',
    address: '500 Grand Concourse',
  },
  {
    name: 'Lucía Vargas',
    email: 'lucia.vargas@example.org',
    phone: '+19085550305',
    region: 'NJ',
    locality: 'Edison',
    notes: 'Baby shower en salón.',
  },
  {
    name: 'Martín Castillo',
    email: 'martin.castillo@example.org',
    phone: '+12035550306',
    region: 'CT',
    locality: 'Waterbury',
    address: '77 Bank St',
  },
  {
    name: 'Renata Silva',
    email: 'renata.silva@example.org',
    phone: '+16465550307',
    region: 'NY',
    locality: 'Syracuse',
  },
  {
    name: 'Joaquín Medina',
    email: 'joaquin.medina@example.org',
    phone: '+15515550308',
    region: 'NJ',
    locality: 'Paterson',
    address: '9 Market St',
    notes: 'Aniversario familiar.',
  },
  {
    name: 'Emilia Navarro',
    email: 'emilia.navarro@example.org',
    phone: '+14755550309',
    region: 'CT',
    locality: 'Norwalk',
  },
  {
    name: 'Santiago Peña',
    email: 'santiago.pena@example.org',
    phone: '+19175550310',
    region: 'NY',
    locality: 'White Plains',
    notes: 'Corporativo mensual.',
  },
  {
    name: 'Austral Producciones S.A.',
    clientType: 'legal',
    documentType: 'tax_id',
    documentNumber: '30-71548290-6',
    email: 'administracion@austral.example.org',
    phone: '+12125550390',
    phoneType: 'work',
    region: 'NY',
    locality: 'Albany',
  },
];

const SUR_STAFF: SeedStaff[] = [
  { name: 'Catalina Ríos', email: 'catalina.rios@sur.demo', phone: '+12125550410', isActive: true },
  {
    name: 'Tobías Fuentes',
    email: 'tobias.fuentes@sur.demo',
    phone: '+12015550421',
    isActive: true,
  },
  { name: 'Ximena Ibarra', email: 'ximena.ibarra@sur.demo', phone: '+12035550432', isActive: true },
  { name: 'Bruno Acosta', email: 'bruno.acosta@sur.demo', phone: '+16465550443', isActive: true },
  {
    name: 'Olivia Paredes',
    email: 'olivia.paredes@sur.demo',
    phone: '+15515550454',
    isActive: false,
  },
];

const SUR_PRODUCT_NAMES: Record<string, string> = {
  'Paquete Esencial': 'Paquete Inicial',
  'Paquete Plus': 'Paquete Avanzado',
  'Paquete Compacto': 'Paquete Mini',
  'Kit Básico': 'Kit Inicial',
  'Kit Completo': 'Kit Integral',
  'Colección Natural': 'Línea Natural',
  'Colección Urbana': 'Línea Urbana',
  'Colección Clásica': 'Línea Clásica',
  'Servicio Estándar': 'Servicio Regular',
  'Servicio Premium': 'Servicio Exclusivo',
};

const surProduct = (name: string) => SUR_PRODUCT_NAMES[name] ?? `${name} Sur`;
// Psychological pricing (…$.99) keeps every Sur amount off the Norte grid of whole dollars.
const surPrice = (cents: number) => Math.round((cents * 1.15) / 100) * 100 - 1;

function shiftDate(iso: string | undefined, days: number) {
  if (!iso) return iso;
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const SUR_CATALOG: SeedProduct[] = SEED_CATALOG.map((p) => ({
  ...p,
  name: surProduct(p.name),
  shortDescription: `${p.shortDescription} (Edición Sur)`,
  tiers: p.tiers.map((t) => ({ ...t, price: surPrice(t.price) })),
}));

const surClientEmail = (email: string) =>
  SUR_CLIENTS[SEED_CLIENTS.findIndex((c) => c.email === email)]!.email;

const SUR_QUOTES: SeedQuote[] = SEED_QUOTES.map((q) => ({
  ...q,
  clientEmail: surClientEmail(q.clientEmail),
  eventDate: shiftDate(q.eventDate, 17),
  createdAt: shiftDate(q.createdAt, 9),
  lines: q.lines.map((l) => ({ ...l, productName: surProduct(l.productName) })),
}));

export const DEMO_TENANTS: DemoProfile[] = [
  {
    slug: 'demo-norte',
    name: 'Demo Norte',
    users: demoUsers('norte.demo', 'Norte'),
    sharedUserRole: 'operator',
    clients: SEED_CLIENTS,
    staff: SEED_STAFF,
    catalogKind: 'products',
    catalog: SEED_CATALOG,
    quotes: SEED_QUOTES,
    paymentMethods: SEED_PAYMENT_METHODS,
    appSettings: { defaultTaxRate: 0.08875 },
    stageOverrides: [{ stageId: QUOTE_STAGE.QUOTED, label: 'Enviada al cliente' }],
    preferences: { timeFormat: '12h' },
  },
  {
    slug: 'demo-sur',
    name: 'Demo Sur',
    users: demoUsers('sur.demo', 'Sur'),
    sharedUserRole: 'operator',
    clients: SUR_CLIENTS,
    staff: SUR_STAFF,
    catalogKind: 'services',
    catalog: SUR_CATALOG,
    quotes: SUR_QUOTES,
    paymentMethods: SEED_PAYMENT_METHODS,
    appSettings: { depositRate: 0.4, quoteSeqStart: 1001, defaultTaxRate: 0.16 },
    stageOverrides: [
      { stageId: QUOTE_STAGE.PENDING, label: 'Borrador', color: '#13c2c2' },
      { stageId: QUOTE_STAGE.CANCELLED, label: 'Perdida' },
    ],
    preferences: { timeFormat: '24h' },
  },
];

export async function ensureOrganization(
  slug: string,
  name: string,
  db: Executor = defaultDb,
): Promise<string> {
  const existing = await new TenancyRepository(db).findBySlug(slug);
  if (existing) return existing.id;
  const id = randomUUID();
  await db.insert(organization).values({ id, slug, name, createdAt: new Date() });
  return id;
}

// Full demo data set for one tenant. Idempotent: every step skips what already exists.
export async function seedDemoTenant(
  tenantId: string,
  profile: DemoProfile,
  db: Executor = defaultDb,
) {
  console.log(`🏢 Demo para ${profile.slug}...`);
  const admin = profile.users.find((u) => u.role === 'admin')!.email;
  await seedTenantDefaults(tenantId, db, {
    catalog: profile.catalog,
    appSettings: profile.appSettings,
  });
  await seedQuoteStageSettings(tenantId, profile.stageOverrides, db);
  await seedUsers(tenantId, profile.users, db);
  await seedClients(tenantId, profile.clients, db);
  await seedStaff(tenantId, profile.staff, db);
  await seedChargeTypes(tenantId, db);
  await seedPaymentMethods(tenantId, profile.paymentMethods, db);
  await seedLocationSettings(tenantId, DEMO_LOCATION, db);
  await seedQuotes(
    tenantId,
    {
      quotes: profile.quotes,
      creatorEmail: admin,
      assigneeEmails: profile.users.filter((u) => u.role !== 'superadmin').map((u) => u.email),
      clients: profile.clients,
    },
    db,
  );
  await seedEvents(tenantId, db);
  await seedEventPayments(tenantId, admin, db);
  await seedInvoices(tenantId, admin, db);
  await seedEventActivity(
    tenantId,
    {
      actorEmail: admin,
      readerEmails: profile.users.map((u) => u.email),
      preferences: profile.preferences,
      reschedules: 2,
    },
    db,
  );
}

// Every toggleable feature, permanent and unpriced. Rows already enabled are left alone so a
// re-run adds no history. FEATURE_KEYS lists a feature after the ones it requires.
export async function seedDemoFeatures(slug: string, db: Executor = defaultDb) {
  const enabled = new Set(
    (await listFeatures(db, slug)).filter((r) => r.enabled).map((r) => r.featureKey),
  );
  for (const key of FEATURE_KEYS.filter(isToggleable)) {
    if (!enabled.has(key)) await setFeature(db, { tenantSlug: slug, key, actor: 'seed' });
  }
}

// `--demo=local`: the two demo tenants, a platform admin without membership and one account
// that belongs to both tenants. The shared account's legacy global role is the one of the first
// tenant; authorization reads the membership role of the active tenant.
export async function seedDemoLocal(db: Executor = defaultDb) {
  await seedQuoteStages(db);
  for (const profile of DEMO_TENANTS) {
    const tenantId = await ensureOrganization(profile.slug, profile.name, db);
    await seedDemoTenant(tenantId, profile, db);
    await seedDemoFeatures(profile.slug, db);
    await setCatalogKind(db, { tenantSlug: profile.slug, kind: profile.catalogKind });
  }

  await ensureAccount(
    { name: 'Plataforma Demo', email: DEMO_PLATFORM_ADMIN_EMAIL, role: 'superadmin' },
    { isPlatformAdmin: true },
    db,
  );

  const first = DEMO_TENANTS[0]!;
  const shared = await ensureAccount(
    {
      name: 'Usuario Compartido',
      email: DEMO_SHARED_USER_EMAIL,
      role: first.sharedUserRole,
    },
    {},
    db,
  );
  for (const profile of DEMO_TENANTS) {
    const tenantId = await ensureOrganization(profile.slug, profile.name, db);
    await ensureMembership(shared.id, tenantId, profile.sharedUserRole, undefined, db);
  }
}

// `--demo=local --tenant=<slug>`: the demo of the first profile into an existing tenant.
export async function seedDemoIntoTenant(slug: string, db: Executor = defaultDb) {
  const org = await new TenancyRepository(db).findBySlug(slug);
  if (!org) throw new Error(`Tenant "${slug}" does not exist`);
  await seedQuoteStages(db);
  const profile = DEMO_TENANTS.find((p) => p.slug === org.slug) ?? DEMO_TENANTS[0]!;
  const domain = `${org.slug}.demo`;
  await seedDemoTenant(
    org.id,
    {
      ...profile,
      users: profile.users.map((u) => ({ ...u, email: `${u.email.split('@')[0]}@${domain}` })),
    },
    db,
  );
  await seedDemoFeatures(org.slug, db);
  await setCatalogKind(db, { tenantSlug: org.slug, kind: profile.catalogKind });
}
