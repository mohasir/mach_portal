import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db as defaultDb, type Executor } from '../index';
import { lockUserEmail } from '../locks';
import { member, user } from '../schema';
import { auth } from '../../lib/auth';
import { issuePasswordSetupLink } from '../../lib/tenancy/passwordSetup';
import { seedQuoteStages } from './quoteStages';

export type ProdSeedInput = { adminEmail: string; adminName?: string };

const DEFAULT_ADMIN_NAME = 'Platform Admin';

async function findAccount(email: string, x: Executor) {
  const [row] = await x
    .select({
      id: user.id,
      isPlatformAdmin: user.isPlatformAdmin,
      mustChangePassword: user.mustChangePassword,
    })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  return row;
}

// A member is not audited when it accesses a tenant, so a member is never promoted.
async function assertPromotable(email: string, x: Executor) {
  const account = await findAccount(email, x);
  if (!account || account.isPlatformAdmin) return account;
  const [membership] = await x
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, account.id))
    .limit(1);
  if (membership) {
    throw new Error(
      `${email} is a member of an organization and cannot be a platform admin. Use another email.`,
    );
  }
  return account;
}

// `--demo=prod`: what an empty production database needs before the console can be used, namely
// the global quote stages and one platform admin. Organizations are created from the console.
export async function seedProdPlatform(
  { adminEmail, adminName = DEFAULT_ADMIN_NAME }: ProdSeedInput,
  db: Executor = defaultDb,
): Promise<{ setupUrl: string | null }> {
  const email = adminEmail.trim().toLowerCase();
  const existing = await assertPromotable(email, db);

  await seedQuoteStages(db);

  // Sign-up takes its own pool connection, so it stays outside the transaction. The random
  // password is thrown away: the admin sets the real one through the setup link.
  if (!existing) {
    await auth.api.signUpEmail({
      body: { name: adminName, email, password: randomBytes(32).toString('hex') },
    });
  }

  const setupUrl = await db.transaction(async (tx) => {
    await lockUserEmail(tx, email);
    const account = await assertPromotable(email, tx);
    if (!account) throw new Error(`Account ${email} was not created`);
    await tx.update(user).set({ isPlatformAdmin: true }).where(eq(user.id, account.id));
    if (existing && !account.mustChangePassword) return null;
    return issuePasswordSetupLink(account.id, tx);
  });

  console.log(`  ✅ ${email} es admin de plataforma`);
  console.log(
    setupUrl
      ? `  🔑 Enlace para definir la contraseña (24 h): ${setupUrl}`
      : '  ⏭️  La cuenta ya existía: conserva su contraseña',
  );
  return { setupUrl };
}
