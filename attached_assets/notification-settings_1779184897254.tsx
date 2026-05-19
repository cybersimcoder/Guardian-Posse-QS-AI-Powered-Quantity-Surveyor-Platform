
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Settings, Bell, BellOff } from 'lucide-react';
import { getNotificationSettings, updateNotificationSettings } from '@/lib/notification-settings';
import { useSmartToast } from '@/hooks/use-smart-toast';

export default function NotificationSettings() {
  const { success } = useSmartToast();
  const [settings, setSettings] = useState({
    showToasts: true,
    showSuccessMessages: true,
    showErrorMessages: true,
    autoHideToasts: true,
  });
  
  useEffect(() => {
    setSettings(getNotificationSettings());
  }, []);
  
  const handleSettingChange = (key: string, value: boolean) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    updateNotificationSettings(newSettings);
  };
  
  const disableAllNotifications = () => {
    const newSettings = {
      ...settings,
      showToasts: false,
      showSuccessMessages: false,
    };
    setSettings(newSettings);
    updateNotificationSettings(newSettings);
    
    // This will only show if notifications are still enabled
    success("Settings Updated", "All success notifications have been disabled. Actions will execute silently.");
  };
  
  const enableAllNotifications = () => {
    const newSettings = {
      ...settings,
      showToasts: true,
      showSuccessMessages: true,
      showErrorMessages: true,
    };
    setSettings(newSettings);
    updateNotificationSettings(newSettings);
    
    success("Settings Updated", "All notifications have been enabled.");
  };
  
  return (
    <Card className="charcoal-gradient">
      <CardHeader>
        <CardTitle className="text-white flex items-center">
          <Settings className="h-5 w-5 mr-2" />
          Notification Settings
        </CardTitle>
        <CardDescription className="text-purple-200">
          Control how and when you receive notifications from the time tracker
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Quick Actions */}
        <div className="flex gap-3">
          <Button
            onClick={disableAllNotifications}
            variant="outline"
            size="sm"
            className="bg-red-600/20 border-red-400 text-red-300 hover:bg-red-600 hover:text-white"
          >
            <BellOff className="h-4 w-4 mr-2" />
            Disable All Popups
          </Button>
          <Button
            onClick={enableAllNotifications}
            variant="outline"
            size="sm"
            className="bg-green-600/20 border-green-400 text-green-300 hover:bg-green-600 hover:text-white"
          >
            <Bell className="h-4 w-4 mr-2" />
            Enable All Notifications
          </Button>
        </div>
        
        {/* Individual Settings */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-white font-medium">Show Toast Notifications</Label>
              <p className="text-purple-200 text-sm">Display toast notifications for actions</p>
            </div>
            <Switch
              checked={settings.showToasts}
              onCheckedChange={(checked) => handleSettingChange('showToasts', checked)}
            />
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-white font-medium">Success Messages</Label>
              <p className="text-purple-200 text-sm">Show confirmations for successful actions</p>
            </div>
            <Switch
              checked={settings.showSuccessMessages}
              onCheckedChange={(checked) => handleSettingChange('showSuccessMessages', checked)}
            />
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-white font-medium">Error Messages</Label>
              <p className="text-purple-200 text-sm">Show notifications for errors (recommended)</p>
            </div>
            <Switch
              checked={settings.showErrorMessages}
              onCheckedChange={(checked) => handleSettingChange('showErrorMessages', checked)}
            />
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-white font-medium">Auto-Hide Notifications</Label>
              <p className="text-purple-200 text-sm">Automatically dismiss notifications after a few seconds</p>
            </div>
            <Switch
              checked={settings.autoHideToasts}
              onCheckedChange={(checked) => handleSettingChange('autoHideToasts', checked)}
            />
          </div>
        </div>
        
        <div className="bg-purple-900/30 rounded-lg p-4">
          <p className="text-purple-200 text-sm">
            💡 <strong>Tip:</strong> Disabling success notifications will make actions execute silently. 
            All operations will still work normally, but without popup confirmations.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
