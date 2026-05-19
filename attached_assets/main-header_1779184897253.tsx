
'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Clock, Users, LayoutDashboard, LogOut, User, Settings, KeyRound, AlertCircle, CheckCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import NotificationSettings from '@/components/notification-settings';
import NotificationBadge from '@/components/notification-badge';

interface MainHeaderProps {
  currentView: 'employee' | 'admin';
  onViewChange: (view: 'employee' | 'admin') => void;
  session: any;
  notificationRefreshTrigger?: number;
}

export default function MainHeader({ currentView, onViewChange, session, notificationRefreshTrigger }: MainHeaderProps) {
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const handleSignOut = () => {
    signOut({ callbackUrl: '/auth/signin' });
  };

  const handleChangePassword = async () => {
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }

    setPasswordLoading(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      const data = await response.json();

      if (response.ok) {
        setPasswordSuccess('Password changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setPasswordDialogOpen(false);
          setPasswordSuccess('');
        }, 2000);
      } else {
        setPasswordError(data.error || 'Failed to change password');
      }
    } catch (err) {
      setPasswordError('An error occurred. Please try again.');
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <header className="bg-white/10 backdrop-blur-sm border-b border-white/20 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          {/* Logo and Title */}
          <div className="flex items-center space-x-3">
            <div className="bg-white/20 p-2 rounded-lg">
              <Clock className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">MPS Time Tracker</h1>
              <p className="text-purple-100 text-sm">
                {currentView === 'employee' ? 'Employee View' : 'Admin Dashboard'}
              </p>
            </div>
          </div>

          {/* View Switcher and User Menu */}
          <div className="flex items-center space-x-4">
            {/* Notifications Badge */}
            <NotificationBadge 
              userRole={session?.user?.role || 'employee'}
              className="animate-bounce"
              refreshTrigger={notificationRefreshTrigger}
            />
            
            {/* View Switcher - Only show if user has admin role */}
            {session?.user?.role === 'admin' && (
              <div className="flex bg-white/20 rounded-lg p-1">
                <Button
                  variant={currentView === 'employee' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => onViewChange('employee')}
                  className={currentView === 'employee' 
                    ? 'bg-white text-purple-700 hover:bg-purple-50' 
                    : 'text-white hover:bg-white/20'
                  }
                >
                  <Clock className="h-4 w-4 mr-2" />
                  Employee View
                </Button>
                <Button
                  variant={currentView === 'admin' ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => onViewChange('admin')}
                  className={currentView === 'admin' 
                    ? 'bg-white text-purple-700 hover:bg-purple-50' 
                    : 'text-white hover:bg-white/20'
                  }
                >
                  <LayoutDashboard className="h-4 w-4 mr-2" />
                  Admin Dashboard
                </Button>
              </div>
            )}

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center space-x-2 text-white hover:bg-white/20">
                  <Avatar className="h-8 w-8 bg-white/20">
                    <AvatarFallback className="bg-white/20 text-white text-sm">
                      {session?.user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:block">{session?.user?.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-white/95 backdrop-blur-sm">
                <DropdownMenuItem className="focus:bg-purple-50">
                  <User className="h-4 w-4 mr-2" />
                  <div className="flex flex-col">
                    <span className="font-medium">{session?.user?.name}</span>
                    <span className="text-xs text-gray-500 capitalize">{session?.user?.role}</span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem 
                  onSelect={(e) => {
                    e.preventDefault();
                    setPasswordDialogOpen(true);
                  }} 
                  className="focus:bg-purple-50"
                >
                  <KeyRound className="h-4 w-4 mr-2" />
                  Change Password
                </DropdownMenuItem>
                <Dialog>
                  <DialogTrigger asChild>
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="focus:bg-purple-50">
                      <Settings className="h-4 w-4 mr-2" />
                      Notification Settings
                    </DropdownMenuItem>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl">
                    <NotificationSettings />
                  </DialogContent>
                </Dialog>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="focus:bg-red-50 text-red-600">
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Change Password Dialog */}
      <Dialog open={passwordDialogOpen} onOpenChange={(open) => {
        setPasswordDialogOpen(open);
        if (!open) {
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
          setPasswordError('');
          setPasswordSuccess('');
        }
      }}>
        <DialogContent className="charcoal-gradient">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-purple-300" />
              Change Password
            </DialogTitle>
            <DialogDescription className="text-purple-200">
              Enter your current password and choose a new one
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="current-password" className="text-white">Current Password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-password" className="text-white">New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 6 characters)"
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-new-password" className="text-white">Confirm New Password</Label>
              <Input
                id="confirm-new-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            {passwordError && (
              <div className="flex items-center space-x-2 text-red-300 text-sm bg-red-900/20 p-3 rounded-lg">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div className="flex items-center space-x-2 text-green-300 text-sm bg-green-900/20 p-3 rounded-lg">
                <CheckCircle className="h-4 w-4 flex-shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <div className="flex space-x-2">
              <Button
                onClick={handleChangePassword}
                disabled={passwordLoading || !currentPassword || !newPassword || !confirmPassword}
                className="bg-purple-600 hover:bg-purple-700 flex-1"
              >
                {passwordLoading ? 'Changing...' : 'Change Password'}
              </Button>
              <Button
                onClick={() => setPasswordDialogOpen(false)}
                variant="outline"
                className="bg-white/20 border-white/30 text-white hover:bg-white/30"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
