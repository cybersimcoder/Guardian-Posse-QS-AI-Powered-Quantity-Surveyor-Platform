
'use client';

import { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, Bell } from 'lucide-react';

interface NotificationBadgeProps {
  userRole: string;
  className?: string;
  refreshTrigger?: number; // Used to trigger external refreshes
}

export default function NotificationBadge({ userRole, className, refreshTrigger }: NotificationBadgeProps) {
  const [notificationCount, setNotificationCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Reset count first to avoid showing stale data
    setNotificationCount(0);
    
    fetchNotifications();
    
    // Refresh notifications every 30 seconds
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Refresh when external trigger changes
  useEffect(() => {
    if (refreshTrigger && refreshTrigger > 0) {
      // Reset count before fetching new data
      setNotificationCount(0);
      fetchNotifications();
    }
  }, [refreshTrigger]);

  const fetchNotifications = async () => {
    try {
      console.log('🔔 Fetching notification badge count for role:', userRole);
      
      // Add cache busting parameter to prevent stale data
      const response = await fetch(`/api/notifications?t=${Date.now()}`);
      const data = await response.json();
      
      console.log('🔔 Notification badge API response:', data);
      
      if (response.ok) {
        if (userRole === 'admin') {
          console.log('👑 Setting admin notification count to:', data.pendingReplies || 0);
          setNotificationCount(data.pendingReplies || 0);
        } else {
          // For employees: combine pending notes and unread messages
          const totalCount = data.totalNotifications || (data.pendingNotes || 0) + (data.unreadMessages || 0);
          console.log('👤 Setting employee notification count to:', totalCount);
          setNotificationCount(totalCount);
        }
      } else {
        console.error('❌ Notification badge API error:', data);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading || notificationCount === 0) {
    return null;
  }

  return (
    <Badge 
      variant="destructive" 
      className={`flex items-center gap-1 ${className}`}
    >
      <Bell className="h-3 w-3" />
      {notificationCount}
    </Badge>
  );
}
