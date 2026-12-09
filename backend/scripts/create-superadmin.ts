import * as bcrypt from 'bcryptjs';
import { PrismaClient, Role, UserStatus } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();

  const args = process.argv.slice(2);
  const username = args[0] ?? 'admin';
  const password = args[1] ?? 'Admin@123';
  const phone = args[2] ?? '+22360000001';
  const name = args[3] ?? 'Super Admin Suguba';

  const passwordHash = await bcrypt.hash(password, 10);
  const existingUsername = await prisma.user.findUnique({ where: { username } });
  if (existingUsername?.phone && existingUsername.phone !== phone) {
    throw new Error('Ce pseudo appartient à un compte avec un autre téléphone.');
  }

  const user = await prisma.user.upsert({
    where: existingUsername ? { id: existingUsername.id } : { phone },
    update: {
      phone,
      username,
      passwordHash,
      name,
      role: Role.ADMIN,
      isSuperAdmin: true,
      status: UserStatus.ACTIVE,
      isMock: false,
    },
    create: {
      phone,
      username,
      passwordHash,
      name,
      role: Role.ADMIN,
      isSuperAdmin: true,
      status: UserStatus.ACTIVE,
      isMock: false,
    },
  });

  console.log('Super admin ready:');
  console.log(JSON.stringify({
    id: user.id,
    username: user.username,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
  }, null, 2));
  console.log('\nUse this payload for admin login:');
  console.log(JSON.stringify({
    username,
    password,
  }, null, 2));

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error('Failed to create super admin:', error);
  process.exit(1);
});
