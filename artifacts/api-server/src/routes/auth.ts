import { Router } from 'express';
import { db, leadsTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { stripeStorage } from '../stripeStorage';
import { sendWelcomeEmail } from '../emailService';

const router = Router();

const ADMIN_EMAILS = ['racollins@gmail.com', 'kojie@kojie.works', 'cpweaeo@gmail.com'];

router.post('/auth/signup', async (req, res) => {
  const { name, email } = req.body as { name?: string; email?: string };

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name?.trim() ?? '';

  if (ADMIN_EMAILS.includes(normalizedEmail)) {
    return res.json({ active: true, isAdmin: true, firstTime: false });
  }

  const existingLeads = await db
    .select()
    .from(leadsTable)
    .where(eq(leadsTable.email, normalizedEmail))
    .limit(1);

  const isFirstTime = existingLeads.length === 0;

  if (isFirstTime) {
    await db.insert(leadsTable).values({
      email: normalizedEmail,
      name: trimmedName || null,
      source: 'platform-signup',
    });

    try {
      await sendWelcomeEmail(normalizedEmail, trimmedName || 'there');
    } catch (err) {
      console.error('Welcome email failed (non-fatal):', err);
    }
  }

  const status = await stripeStorage.getSubscriptionStatus(normalizedEmail);
  return res.json({ ...status, isAdmin: false, firstTime: isFirstTime });
});

export default router;
