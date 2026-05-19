
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  AlertCircle, 
  MessageSquare, 
  Clock, 
  User,
  Calendar,
  RefreshCw,
  CheckCircle
} from 'lucide-react';
import { format } from 'date-fns';
import { useSmartToast } from '@/hooks/use-smart-toast';

interface FlaggedEntry {
  id: string;
  employeeName?: string;
  projectName: string;
  date: string;
  duration?: number;
  lastReplyAt?: string;
  lastNoteAt?: string;
}

interface FlaggedEntriesCardProps {
  userRole: string;
  onOpenNotes: (timeEntryId: string) => void;
  refreshTrigger?: number; // Used to trigger external refreshes
}

export default function FlaggedEntriesCard({ userRole, onOpenNotes, refreshTrigger }: FlaggedEntriesCardProps) {
  const [flaggedEntries, setFlaggedEntries] = useState<FlaggedEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const { success, error } = useSmartToast();

  const isAdmin = userRole === 'admin';

  useEffect(() => {
    // Reset state first to avoid showing stale data
    setFlaggedEntries([]);
    setPendingCount(0);
    
    fetchFlaggedEntries();
    
    // Refresh every 30 seconds
    const interval = setInterval(fetchFlaggedEntries, 30000);
    return () => clearInterval(interval);
  }, []);

  // Refresh when external trigger changes
  useEffect(() => {
    if (refreshTrigger && refreshTrigger > 0) {
      // Reset state before fetching new data
      setFlaggedEntries([]);
      setPendingCount(0);
      fetchFlaggedEntries();
    }
  }, [refreshTrigger]);

  const fetchFlaggedEntries = async (showToast = false) => {
    try {
      setLoading(true);
      console.log('🔄 Fetching flagged entries...');
      
      // Add cache busting parameter to prevent stale data
      const response = await fetch(`/api/notifications?t=${Date.now()}`);
      const data = await response.json();
      
      console.log('📊 Notifications API response:', data);
      
      if (response.ok) {
        setFlaggedEntries(data.flaggedEntries || []);
        if (isAdmin) {
          console.log('👑 Admin pending replies count:', data.pendingReplies);
          setPendingCount(data.pendingReplies || 0);
        } else {
          console.log('👤 Employee pending notes count:', data.pendingNotes);
          setPendingCount(data.pendingNotes || 0);
        }
        
        if (showToast) {
          success("Refreshed", "Notifications updated successfully");
        }
      } else {
        console.error('❌ Notifications API error:', data);
        if (showToast) {
          error("Refresh Failed", "Failed to refresh notifications");
        }
      }
    } catch (err) {
      console.error('Error fetching flagged entries:', err);
      if (showToast) {
        error("Refresh Failed", "Failed to refresh notifications");
      }
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return 'N/A';
    return `${minutes}m`;
  };

  if (loading) {
    return (
      <Card className="charcoal-gradient">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <RefreshCw className="h-4 w-4 animate-spin text-white" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="charcoal-gradient">
      <CardHeader>
        <CardTitle className="text-white flex items-center justify-between">
          <span className="flex items-center">
            <AlertCircle className="h-5 w-5 mr-2" />
            {isAdmin ? 'Employee Replies' : 'Admin Notes'}
          </span>
          {pendingCount > 0 && (
            <Badge className="bg-red-500 text-white">
              {pendingCount} pending
            </Badge>
          )}
        </CardTitle>
        <CardDescription className="text-purple-200">
          {isAdmin 
            ? 'Time entries with employee replies awaiting your review' 
            : 'Time entries with admin notes requiring your attention'
          }
        </CardDescription>
      </CardHeader>
      <CardContent>
        {flaggedEntries.length === 0 ? (
          <div className="text-center py-8">
            <CheckCircle className="h-12 w-12 text-green-400 mx-auto mb-3 opacity-60" />
            <p className="text-purple-200">
              {isAdmin ? 'No pending employee replies' : 'No pending admin notes'}
            </p>
            <p className="text-purple-300 text-sm mt-1">All caught up!</p>
          </div>
        ) : (
          <ScrollArea className="max-h-64">
            <div className="space-y-3">
              {flaggedEntries.map((entry) => (
                <div 
                  key={entry.id} 
                  className="bg-white/5 rounded-lg p-3 border border-white/10 hover:bg-white/10 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center space-x-2">
                        <h4 className="text-white font-medium text-sm">{entry.projectName}</h4>
                        <Badge variant="outline" className="text-xs">
                          {formatDuration(entry.duration)}
                        </Badge>
                      </div>
                      
                      {entry.employeeName && (
                        <p className="text-purple-200 text-xs flex items-center">
                          <User className="h-3 w-3 mr-1" />
                          {entry.employeeName}
                        </p>
                      )}
                      
                      <p className="text-purple-300 text-xs flex items-center">
                        <Calendar className="h-3 w-3 mr-1" />
                        {format(new Date(entry.date), 'MMM dd, yyyy')}
                        {(entry.lastReplyAt || entry.lastNoteAt) && (
                          <span className="ml-2">
                            • Last activity {format(new Date(entry.lastReplyAt || entry.lastNoteAt!), 'HH:mm')}
                          </span>
                        )}
                      </p>
                    </div>
                    
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenNotes(entry.id)}
                      className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                    >
                      <MessageSquare className="h-3 w-3 mr-1" />
                      {isAdmin ? 'Review' : 'Reply'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
        
        <div className="mt-4 pt-4 border-t border-white/10">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchFlaggedEntries(true)}
            disabled={loading}
            className="w-full bg-white/20 border-white/30 text-white hover:bg-white/30 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 mr-2 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
