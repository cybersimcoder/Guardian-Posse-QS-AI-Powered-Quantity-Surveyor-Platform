
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Create admin user (test account)
  const hashedAdminPassword = await bcrypt.hash('johndoe123', 12);
  const adminUser = await prisma.user.upsert({
    where: { email: 'john@doe.com' },
    update: {},
    create: {
      email: 'john@doe.com',
      password: hashedAdminPassword,
      name: 'John Doe',
      role: 'admin',
    },
  });

  console.log('✅ Admin user created');

  // Create sample employees
  const employees = [
    { name: 'Alice Johnson', email: 'alice@mps.com' },
    { name: 'Bob Smith', email: 'bob@mps.com' },
    { name: 'Carol Davis', email: 'carol@mps.com' },
    { name: 'David Wilson', email: 'david@mps.com' },
    { name: 'Emma Brown', email: 'emma@mps.com' },
  ];

  const hashedEmployeePassword = await bcrypt.hash('employee123', 12);

  for (const emp of employees) {
    // Create user account for employee
    const user = await prisma.user.upsert({
      where: { email: emp.email },
      update: {},
      create: {
        email: emp.email,
        password: hashedEmployeePassword,
        name: emp.name,
        role: 'employee',
      },
    });

    // Create employee record
    await prisma.employee.upsert({
      where: { email: emp.email },
      update: {},
      create: {
        name: emp.name,
        email: emp.email,
        userId: user.id,
      },
    });
  }

  console.log('✅ Sample employees created');

  // Create sample projects
  const projects = [
    { name: 'Website Redesign', description: 'Complete overhaul of company website' },
    { name: 'Mobile App Development', description: 'iOS and Android app development' },
    { name: 'Database Migration', description: 'Migrate legacy database to PostgreSQL' },
    { name: 'Marketing Campaign', description: 'Q4 marketing campaign development' },
    { name: 'Client Consultation', description: 'Client meetings and consultations' },
    { name: 'Documentation', description: 'Technical documentation and user guides' },
    { name: 'Testing & QA', description: 'Quality assurance and testing activities' },
    { name: 'Training & Development', description: 'Employee training and skill development' },
  ];

  for (const project of projects) {
    await prisma.project.upsert({
      where: { name: project.name },
      update: {},
      create: {
        name: project.name,
        description: project.description,
      },
    });
  }

  console.log('✅ Sample projects created');

  // Create some sample time entries
  const allEmployees = await prisma.employee.findMany();
  const allProjects = await prisma.project.findMany();

  // Generate time entries for the last 7 days
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    
    // Create 2-3 entries per day for random employees
    const entriesPerDay = Math.floor(Math.random() * 2) + 2;
    
    for (let j = 0; j < entriesPerDay; j++) {
      const randomEmployee = allEmployees[Math.floor(Math.random() * allEmployees.length)];
      const randomProject = allProjects[Math.floor(Math.random() * allProjects.length)];
      
      const startHour = Math.floor(Math.random() * 8) + 9; // 9 AM to 5 PM
      const startTime = new Date(date);
      startTime.setHours(startHour, Math.floor(Math.random() * 60), 0, 0);
      
      const duration = Math.floor(Math.random() * 240) + 60; // 1-4 hours
      const endTime = new Date(startTime);
      endTime.setMinutes(startTime.getMinutes() + duration);
      
      const notes = [
        'Fixed several bugs in the user interface',
        'Attended team meeting and planning session',
        'Worked on database optimization',
        'Client presentation and feedback session',
        'Code review and testing',
        'Documentation updates',
        'Research and development activities',
        'UI/UX improvements and testing',
      ];
      
      await prisma.timeEntry.create({
        data: {
          employeeId: randomEmployee.id,
          projectId: randomProject.id,
          startTime: startTime,
          endTime: endTime,
          duration: duration,
          notes: notes[Math.floor(Math.random() * notes.length)],
          date: date,
          isActive: false,
        },
      });
    }
  }

  console.log('✅ Sample time entries created');
  console.log('🎉 Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
