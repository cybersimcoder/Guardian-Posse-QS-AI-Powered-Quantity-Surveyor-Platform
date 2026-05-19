
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import * as readline from 'readline';

const prisma = new PrismaClient();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

async function createAdmin() {
  console.log('🔑 Creating your production admin account...\n');

  try {
    // Get admin details
    const name = await askQuestion('Enter admin full name: ');
    const email = await askQuestion('Enter admin email address: ');
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new Error('Invalid email format');
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      throw new Error(`User with email ${email} already exists`);
    }

    let password = '';
    let confirmPassword = '';
    
    while (password !== confirmPassword || password.length < 8) {
      password = await askQuestion('Enter admin password (min 8 characters): ');
      
      if (password.length < 8) {
        console.log('❌ Password must be at least 8 characters long');
        continue;
      }
      
      confirmPassword = await askQuestion('Confirm admin password: ');
      
      if (password !== confirmPassword) {
        console.log('❌ Passwords do not match. Please try again.');
      }
    }

    // Hash password
    console.log('🔒 Hashing password...');
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create admin user
    console.log('👤 Creating admin user...');
    const adminUser = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role: 'admin',
      },
    });

    console.log('✅ Admin user created successfully!');
    console.log(`📧 Email: ${email}`);
    console.log(`👤 Name: ${name}`);
    console.log(`🔑 Role: admin`);
    console.log('\n🎉 You can now login to your MPS Time Tracker with these credentials!');

  } catch (error) {
    console.error('❌ Error creating admin:', error);
    throw error;
  } finally {
    rl.close();
  }
}

createAdmin()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
