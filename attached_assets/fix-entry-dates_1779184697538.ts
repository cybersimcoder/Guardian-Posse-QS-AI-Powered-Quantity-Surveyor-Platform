
// Script to fix existing time entry dates
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

// Load environment variables
dotenv.config();

const prisma = new PrismaClient();

async function fixEntryDates() {
  console.log('🔧 Starting to fix time entry dates...');
  
  try {
    // Get all time entries
    const entries = await prisma.timeEntry.findMany({
      select: {
        id: true,
        startTime: true,
        date: true,
      }
    });

    console.log(`📊 Found ${entries.length} time entries to check`);

    let updatedCount = 0;

    for (const entry of entries) {
      // Calculate what the date should be based on startTime using proper date extraction
      const startTime = entry.startTime;
      const correctDate = new Date(startTime.getFullYear(), startTime.getMonth(), startTime.getDate());
      
      // Log all entries for debugging
      console.log(`🔍 Entry ${entry.id}: current date=${entry.date.toDateString()}, startTime=${startTime.toISOString()}, calculated date=${correctDate.toDateString()}`);
      
      // Check if the current date is different from the correct date
      if (entry.date.toDateString() !== correctDate.toDateString()) {
        await prisma.timeEntry.update({
          where: { id: entry.id },
          data: { date: correctDate }
        });
        
        updatedCount++;
        console.log(`✅ Updated entry ${entry.id}: ${entry.date.toDateString()} → ${correctDate.toDateString()}`);
      } else {
        console.log(`ℹ️ Entry ${entry.id} already has correct date`);
      }
    }

    console.log(`🎉 Fixed ${updatedCount} time entries`);
  } catch (error) {
    console.error('❌ Error fixing dates:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
fixEntryDates().catch(console.error);
