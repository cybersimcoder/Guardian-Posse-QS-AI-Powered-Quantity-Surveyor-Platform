
# MPS Employee Time Tracker - Production Setup

## 🚀 Preparing for Production Deployment

Before deploying your app, follow these steps to clean up demo data and set up your real admin account.

### Step 1: Clean Up Demo Data

Remove all demo/test data from the database:

```bash
cd /home/ubuntu/mps_employee_timer/app
yarn tsx scripts/cleanup-demo-data.ts
```

This will delete:
- ❌ All demo time entries
- ❌ Demo projects (Website Redesign, Mobile App, etc.)
- ❌ Demo employees (Alice, Bob, Carol, etc.)
- ❌ Demo admin account (john@doe.com)
- ❌ All test user accounts

### Step 2: Create Your Real Admin Account

Create your production admin account:

```bash
cd /home/ubuntu/mps_employee_timer/app
yarn tsx scripts/create-admin.ts
```

You'll be prompted to enter:
- Admin full name
- Admin email address
- Admin password (minimum 8 characters)
- Password confirmation

### Step 3: Verify Clean Setup

After cleanup and admin creation:

1. **Login as your new admin**
2. **Add your real employees** via the Employee Management tab
3. **Create your real projects** via the Projects tab
4. **Test XML export functionality** to ensure everything works

### Step 4: Deploy

Once verified, you're ready to deploy your production app!

## 🔧 Optional: Add More Sample Projects

If you want some starter projects, you can manually add them via the admin dashboard, or create a custom seed script with your real project names.

## 🛡️ Security Notes

- Demo passwords were simple for testing
- Use strong passwords for production
- Consider enabling additional security features if needed
- Regular backups are recommended for production data

## 📊 Database Schema

Your clean database will have these empty tables ready for production:
- `User` (your admin only)
- `Employee` (empty, ready for your team)
- `Project` (empty, ready for your projects)
- `TimeEntry` (empty, ready for time tracking)

---

**Your MPS Employee Time Tracker is now ready for production! 🎉**
