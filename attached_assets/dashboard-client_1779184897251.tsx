
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Session } from 'next-auth';
import MainHeader from '@/components/main-header';
import EmployeeView from '@/components/employee-view';
import AdminDashboard from '@/components/admin-dashboard';

interface DashboardClientProps {
  session: Session;
}

export default function DashboardClient({ session }: DashboardClientProps) {
  const [currentView, setCurrentView] = useState<'employee' | 'admin'>('employee');
  const [notificationRefreshTrigger, setNotificationRefreshTrigger] = useState(0);
  
  useEffect(() => {
    // Set default view based on user role
    if (session?.user?.role === 'admin') {
      setCurrentView('admin');
    } else {
      setCurrentView('employee');
    }
  }, [session?.user?.role]);

  const triggerNotificationRefresh = useCallback(() => {
    setNotificationRefreshTrigger(Date.now());
  }, []);

  return (
    <div className="min-h-screen">
      <MainHeader 
        currentView={currentView} 
        onViewChange={setCurrentView}
        session={session}
        notificationRefreshTrigger={notificationRefreshTrigger}
      />
      
      <main className="max-w-7xl mx-auto px-4 py-6">
        {currentView === 'employee' ? (
          <EmployeeView session={session} onNotificationChange={triggerNotificationRefresh} />
        ) : (
          <AdminDashboard onNotificationChange={triggerNotificationRefresh} />
        )}
      </main>
    </div>
  );
}
