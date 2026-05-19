import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanup() {
  console.log('🧹 Starting demo data cleanup...');

  try {
    // Delete time entries first (due to foreign key constraints)
    console.log('📋 Deleting demo time entries...');
    await prisma.timeEntry.deleteMany({});
    console.log('✅ Demo time entries deleted');

    // Delete demo projects
    console.log('📁 Deleting demo projects...');
    await prisma.project.deleteMany({});
    console.log('✅ Demo projects deleted');

    // Delete demo employees
    console.log('👥 Deleting demo employees...');
    await prisma.employee.deleteMany({});
    console.log('✅ Demo employees deleted');

    // Delete demo users (including admin and test accounts)
    console.log('🔑 Deleting demo users...');
    await prisma.user.deleteMany({});
    console.log('✅ Demo users deleted');

    // Note: Sequence reset skipped (not critical for functionality)
    console.log('ℹ️ Database sequences will auto-adjust');

    console.log('🎉 Demo data cleanup completed successfully!');
    console.log('📝 Next steps:');
    console.log('   1. Run "yarn create-admin" to create your real admin account');
    console.log('   2. Login as admin to add your real employees');
    console.log('   3. Your app is ready for production!');

  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    throw error;
  }
}

cleanup()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

