
'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { 
  MessageSquare, 
  Send, 
  Clock, 
  Calendar, 
  User, 
  Shield,
  CheckCircle,
  AlertCircle,
  Eye,
  EyeOff,
  X
} from 'lucide-react';
import { format } from 'date-fns';
import { useSmartToast } from '@/hooks/use-smart-toast';

interface TimeEntry {
  id: string;
  projectName: string;
  employeeName: string;
  startTime: string;
  endTime?: string;
  duration?: number;
}

interface Note {
  id: string;
  content: string;
  type: 'ADMIN_NOTE' | 'EMPLOYEE_REPLY' | 'ADMIN_FOLLOWUP';
  status: 'PENDING' | 'REPLIED' | 'RESOLVED' | 'DISMISSED';
  isInternal: boolean;
  createdAt: string;
  author: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

interface TimeEntryNotesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeEntryId: string | null;
  userRole: string;
  onNoteAdded?: () => void;
}

export default function TimeEntryNotesDialog({
  open,
  onOpenChange,
  timeEntryId,
  userRole,
  onNoteAdded
}: TimeEntryNotesDialogProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [timeEntry, setTimeEntry] = useState<TimeEntry | null>(null);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const { success, error } = useSmartToast();

  const isAdmin = userRole === 'admin';

  useEffect(() => {
    if (open && timeEntryId) {
      fetchNotes();
    }
  }, [open, timeEntryId]);

  const fetchNotes = async () => {
    if (!timeEntryId) return;
    
    setIsLoading(true);
    try {
      const response = await fetch(`/api/time-entries/${timeEntryId}/notes`);
      const data = await response.json();
      
      if (response.ok) {
        setNotes(data.notes);
        setTimeEntry(data.timeEntry);
      } else {
        error("Load Failed", `Failed to load notes: ${data.error}`);
      }
    } catch (err) {
      error("Load Failed", "Failed to load notes");
      console.error('Error fetching notes:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const sendNote = async () => {
    if (!newNoteContent.trim() || !timeEntryId) return;
    
    setIsSending(true);
    try {
      const response = await fetch(`/api/time-entries/${timeEntryId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newNoteContent.trim(),
          isInternal: isAdmin ? isInternal : false
        })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setNotes(prev => [...prev, data.note]);
        setNewNoteContent('');
        setIsInternal(false);
        
        if (isAdmin) {
          success("Note Added", "Note added successfully");
        } else {
          success("Reply Sent", "Reply sent successfully");
        }
        
        onNoteAdded?.();
      } else {
        error("Send Failed", `Failed to send note: ${data.error}`);
      }
    } catch (err) {
      error("Send Failed", "Failed to send note");
      console.error('Error sending note:', err);
    } finally {
      setIsSending(false);
    }
  };

  const updateNoteStatus = async (noteId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/time-entries/${timeEntryId}/notes/${noteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      
      if (response.ok) {
        setNotes(prev => prev.map(note => 
          note.id === noteId ? { ...note, status: newStatus as any } : note
        ));
        
        const statusMessage = newStatus === 'RESOLVED' ? 'Note resolved successfully' : 'Status updated successfully';
        success("Status Updated", statusMessage);
        
        // Trigger parent refresh to update notification counts
        onNoteAdded?.();
      } else {
        const data = await response.json();
        error("Update Failed", `Failed to update status: ${data.error}`);
      }
    } catch (err) {
      error("Update Failed", "Failed to update status");
      console.error('Error updating status:', err);
    }
  };

  const formatDuration = (minutes?: number) => {
    if (!minutes) return 'N/A';
    return `${minutes}m`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING': return 'bg-yellow-500';
      case 'REPLIED': return 'bg-blue-500';
      case 'RESOLVED': return 'bg-green-500';
      case 'DISMISSED': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'ADMIN_NOTE':
      case 'ADMIN_FOLLOWUP':
        return <Shield className="h-4 w-4" />;
      case 'EMPLOYEE_REPLY':
        return <User className="h-4 w-4" />;
      default:
        return <MessageSquare className="h-4 w-4" />;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Time Entry Discussion
          </DialogTitle>
          {timeEntry && (
            <DialogDescription className="space-y-1">
              <div className="flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {timeEntry.employeeName}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {format(new Date(timeEntry.startTime), 'MMM dd, yyyy')}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {formatDuration(timeEntry.duration)}
                </span>
              </div>
              <div className="font-medium">Project: {timeEntry.projectName}</div>
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="flex flex-col h-[60vh]">
          {/* Notes List */}
          <ScrollArea className="flex-1 pr-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="text-gray-500">Loading notes...</div>
              </div>
            ) : notes.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <div className="text-gray-500">No notes yet</div>
              </div>
            ) : (
              <div className="space-y-4">
                {notes.map((note) => (
                  <div key={note.id} className="border rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {getTypeIcon(note.type)}
                        <span className="font-medium">{note.author.name}</span>
                        <Badge variant="outline" className="text-xs">
                          {note.author.role}
                        </Badge>
                        {note.isInternal && (
                          <Badge variant="secondary" className="text-xs flex items-center gap-1">
                            <EyeOff className="h-3 w-3" />
                            Internal
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Badge className={`text-white ${getStatusColor(note.status)}`}>
                          {note.status.toLowerCase()}
                        </Badge>
                        <span>{format(new Date(note.createdAt), 'MMM dd, HH:mm')}</span>
                      </div>
                    </div>
                    
                    <div className="text-gray-700 whitespace-pre-wrap">
                      {note.content}
                    </div>

                    {/* Admin controls for note status */}
                    {isAdmin && note.status !== 'RESOLVED' && (
                      <div className="flex items-center gap-2 pt-2 border-t">
                        <Label className="text-xs text-gray-500">Quick Actions:</Label>
                        {note.status === 'REPLIED' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => updateNoteStatus(note.id, 'RESOLVED')}
                            >
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Resolve
                            </Button>
                          </>
                        )}
                        {note.status === 'PENDING' && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => updateNoteStatus(note.id, 'DISMISSED')}
                          >
                            <X className="h-3 w-3 mr-1" />
                            Dismiss
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <Separator className="my-4" />

          {/* New Note Input */}
          <div className="space-y-3">
            <Label htmlFor="newNote">
              {isAdmin ? 'Add Note or Question' : 'Reply to Admin'}
            </Label>
            <Textarea
              id="newNote"
              value={newNoteContent}
              onChange={(e) => setNewNoteContent(e.target.value)}
              placeholder={isAdmin ? 'Enter your note or question for the employee...' : 'Enter your reply...'}
              className="min-h-[80px]"
            />
            
            {isAdmin && (
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="internal"
                  checked={isInternal}
                  onCheckedChange={(checked) => setIsInternal(!!checked)}
                />
                <Label htmlFor="internal" className="text-sm flex items-center gap-1">
                  <EyeOff className="h-3 w-3" />
                  Internal note (not visible to employee)
                </Label>
              </div>
            )}
            
            <div className="flex justify-between items-center">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={sendNote}
                disabled={!newNoteContent.trim() || isSending}
                className="flex items-center gap-2"
              >
                <Send className="h-4 w-4" />
                {isSending ? 'Sending...' : (isAdmin ? 'Send Note' : 'Send Reply')}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
