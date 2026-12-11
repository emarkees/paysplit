import * as argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { adminUsers } from './schema';

async function seedAdmin(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const firstName = process.env.SEED_ADMIN_FIRST_NAME?.trim() || 'PaySplit';
  const lastName = process.env.SEED_ADMIN_LAST_NAME?.trim() || 'Admin';

  if (!databaseUrl || !email || !password) {
    throw new Error(
      'DATABASE_URL, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD environment variables are required.',
    );
  }

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const db = drizzle(pool);
    const [existing] = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.email, email))
      .limit(1);

    if (existing) {
      console.log(`Admin account already exists for ${email}`);
      return;
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const [created] = await db
      .insert(adminUsers)
      .values({
        firstName,
        lastName,
        email,
        passwordHash,
        role: 'super_admin',
        isActive: true,
      })
      .returning({ id: adminUsers.id, email: adminUsers.email });

    console.log(`Seeded super_admin ${created?.email} (${created?.id})`);
  } finally {
    await pool.end();
  }
}

void seedAdmin();
