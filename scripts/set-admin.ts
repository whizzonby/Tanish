/**
 * Create an admin user, or reset an existing admin's password.
 *
 * Usage:
 *   npx tsx scripts/set-admin.ts <email> <password>
 *   npx tsx scripts/set-admin.ts <new-email> <password> --from <old-email>   (change the email too)
 *   npx tsx scripts/set-admin.ts --list                                       (show existing admins)
 */
import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(__dirname, "../.env.local") });

import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg(process.env.DATABASE_URL!);
const prisma = new PrismaClient({ adapter });

async function main() {
  const args = process.argv.slice(2);

  if (args[0] === "--list") {
    const admins = await prisma.adminUser.findMany({ select: { email: true, role: true, lastLoginAt: true } });
    if (admins.length === 0) console.log("No admin users found.");
    for (const a of admins) console.log(`${a.email}  (${a.role}, last login: ${a.lastLoginAt?.toISOString() ?? "never"})`);
    return;
  }

  const fromIdx = args.indexOf("--from");
  const fromEmail = fromIdx !== -1 ? args[fromIdx + 1]?.toLowerCase().trim() : undefined;
  const [emailArg, password] = args.filter((_, i) => fromIdx === -1 || (i !== fromIdx && i !== fromIdx + 1));
  const email = emailArg?.toLowerCase().trim();

  if (!email || !password) {
    console.error("Usage: npx tsx scripts/set-admin.ts <email> <password> [--from <old-email>]");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  if (fromEmail) {
    const existing = await prisma.adminUser.findUnique({ where: { email: fromEmail } });
    if (!existing) {
      console.error(`No admin found with email ${fromEmail}. Run with --list to see admins.`);
      process.exit(1);
    }
    await prisma.adminUser.update({ where: { email: fromEmail }, data: { email, passwordHash } });
    console.log(`Updated admin ${fromEmail} -> ${email} with new password.`);
    return;
  }

  const result = await prisma.adminUser.upsert({
    where: { email },
    update: { passwordHash },
    create: { email, passwordHash },
  });
  console.log(`Admin ready: ${result.email} (password set).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
