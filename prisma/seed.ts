import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedRbacCatalog } from '../apps/api/src/modules/roles-permissions/rbac.seed.js';

const prisma = new PrismaClient();

async function main() {
  await seedRbacCatalog(prisma);
  console.log('[seed] RBAC permissions and system role templates seeded.');
}

main()
  .catch((error) => {
    console.error('[seed] Failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
