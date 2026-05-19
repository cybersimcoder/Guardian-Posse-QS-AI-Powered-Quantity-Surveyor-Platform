'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageSquare, Send, Check, CheckCheck, Trash2, Reply, Mail, MailOpen, RefreshCw, X } from 'lucide-react';
import { format } from 'date-fns';

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  isCompleted: boolean;
  parentId: string | null;
  createdAt: string;
  sender: Employee;
  receiver: Employee;
  replies?: Message[];
}

interface EmployeeMessagesProps {
  currentEmployeeId: string;
  onUnreadCountChange?: (count: number) => void;
}

export default function EmployeeMessages({ currentEmployeeId, onUnreadCountChange }: EmployeeMessagesProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'inbox' | 'sent'>('inbox');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [newMessage, setNewMessage] = useState({ receiverId: '', content: '' });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    fetchMessages();
    fetchEmployees();
  }, [filter]);

  // Notify parent of unread count changes - use ref to avoid dependency issues
  useEffect(() => {
    if (onUnreadCountChange) {
      onUnreadCountChange(unreadCount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadCount]);

  const fetchMessages = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/messages?filter=${filter}&t=${Date.now()}`);
      const data = await response.json();
      if (response.ok) {
        setMessages(data.messages || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const response = await fetch('/api/employees');
      const data = await response.json();
      if (response.ok) {
        // Filter out current employee
        setEmployees((data.employees || data).filter((e: Employee) => e.id !== currentEmployeeId));
      }
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.receiverId || !newMessage.content.trim()) return;
    
    setSending(true);
    try {
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMessage)
      });
      
      if (response.ok) {
        setNewMessage({ receiverId: '', content: '' });
        setIsComposeOpen(false);
        fetchMessages();
      }
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const sendReply = async (parentId: string, receiverId: string) => {
    if (!replyContent.trim()) return;
    
    setSending(true);
    try {
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverId,
          content: replyContent,
          parentId
        })
      });
      
      if (response.ok) {
        setReplyContent('');
        fetchMessages();
        // Refresh selected message to show the reply
        if (selectedMessage) {
          const msgResponse = await fetch(`/api/messages/${selectedMessage.id}`);
          if (msgResponse.ok) {
            const updatedMsg = await msgResponse.json();
            setSelectedMessage(updatedMsg);
          }
        }
      }
    } catch (error) {
      console.error('Error sending reply:', error);
    } finally {
      setSending(false);
    }
  };

  const markAsRead = async (messageId: string) => {
    try {
      await fetch(`/api/messages/${messageId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: true })
      });
      fetchMessages();
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const markAsComplete = async (messageId: string) => {
    try {
      await fetch(`/api/messages/${messageId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted: true })
      });
      setSelectedMessage(null);
      fetchMessages();
    } catch (error) {
      console.error('Error marking as complete:', error);
    }
  };

  const deleteMessage = async (messageId: string) => {
    try {
      const response = await fetch(`/api/messages/${messageId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        setSelectedMessage(null);
        fetchMessages();
      }
    } catch (error) {
      console.error('Error deleting message:', error);
    }
  };

  const openMessage = async (message: Message) => {
    setSelectedMessage(message);
    
    // Mark the main message as read if we're the receiver
    if (!message.isRead && message.receiverId === currentEmployeeId) {
      await markAsRead(message.id);
    }
    
    // Mark any unread replies as read
    if (message.replies) {
      for (const reply of message.replies) {
        if (!reply.isRead && reply.receiverId === currentEmployeeId) {
          await markAsRead(reply.id);
        }
      }
    }
  };

  const getOtherPartyName = (message: Message) => {
    if (filter === 'sent') {
      return message.receiver.name;
    }
    return message.sender.name;
  };

  return (
    <Card className="bg-gray-800/50 border-gray-700">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-blue-400" />
            <CardTitle className="text-white">Messages</CardTitle>
            {unreadCount > 0 && (
              <Badge variant="destructive" className="text-xs">
                {unreadCount} unread
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => fetchMessages()}
              className="text-gray-400 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Dialog open={isComposeOpen} onOpenChange={setIsComposeOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-blue-600 hover:bg-blue-700">
                  <Send className="h-4 w-4 mr-1" />
                  New Message
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-gray-800 border-gray-700">
                <DialogHeader>
                  <DialogTitle className="text-white">Send Message</DialogTitle>
                  <DialogDescription className="text-gray-400">
                    Send a message to another employee
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div>
                    <label className="text-sm text-gray-400 mb-1 block">To:</label>
                    <Select
                      value={newMessage.receiverId}
                      onValueChange={(value) => setNewMessage({ ...newMessage, receiverId: value })}
                    >
                      <SelectTrigger className="bg-gray-700 border-gray-600 text-white">
                        <SelectValue placeholder="Select employee" />
                      </SelectTrigger>
                      <SelectContent className="bg-gray-700 border-gray-600">
                        {employees.map((emp) => (
                          <SelectItem key={emp.id} value={emp.id} className="text-white hover:bg-gray-600">
                            {emp.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm text-gray-400 mb-1 block">Message:</label>
                    <Textarea
                      value={newMessage.content}
                      onChange={(e) => setNewMessage({ ...newMessage, content: e.target.value })}
                      placeholder="Type your message..."
                      className="bg-gray-700 border-gray-600 text-white min-h-[100px]"
                    />
                  </div>
                  <Button
                    onClick={sendMessage}
                    disabled={!newMessage.receiverId || !newMessage.content.trim() || sending}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {sending ? 'Sending...' : 'Send Message'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <CardDescription className="text-gray-400">Communicate with other employees</CardDescription>
      </CardHeader>
      <CardContent>
        {/* Filter tabs */}
        <div className="flex gap-2 mb-4">
          <Button
            variant={filter === 'inbox' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('inbox')}
            className={filter === 'inbox' ? 'bg-blue-600' : 'border-gray-600 text-gray-400'}
          >
            Inbox
            {unreadCount > 0 && filter !== 'inbox' && (
              <Badge variant="destructive" className="ml-1 text-xs">{unreadCount}</Badge>
            )}
          </Button>
          <Button
            variant={filter === 'sent' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('sent')}
            className={filter === 'sent' ? 'bg-blue-600' : 'border-gray-600 text-gray-400'}
          >
            Sent
          </Button>
        </div>

        {/* Messages list */}
        {loading ? (
          <div className="text-center text-gray-400 py-8">Loading messages...</div>
        ) : messages.length === 0 ? (
          <div className="text-center text-gray-400 py-8">
            {filter === 'inbox' ? 'No messages in your inbox' : 'No sent messages'}
          </div>
        ) : (
          <ScrollArea className="h-[300px]">
            <div className="space-y-2">
              {messages.map((message) => {
                // Check if this message has unread content for the current user
                const isDirectlyUnread = !message.isRead && message.receiverId === currentEmployeeId;
                const hasUnreadReplies = message.replies?.some(
                  (reply) => !reply.isRead && reply.receiverId === currentEmployeeId
                );
                const hasUnreadContent = isDirectlyUnread || hasUnreadReplies;
                
                // Determine who the conversation is with
                const isMyMessage = message.senderId === currentEmployeeId;
                const otherPerson = isMyMessage ? message.receiver.name : message.sender.name;
                
                return (
                  <div
                    key={message.id}
                    onClick={() => openMessage(message)}
                    className={`p-3 rounded-lg cursor-pointer transition-colors ${
                      hasUnreadContent
                        ? 'bg-blue-900/30 border border-blue-700'
                        : 'bg-gray-700/50 hover:bg-gray-700'
                    } ${message.isCompleted ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {hasUnreadContent ? (
                            <Mail className="h-4 w-4 text-blue-400 flex-shrink-0" />
                          ) : (
                            <MailOpen className="h-4 w-4 text-gray-500 flex-shrink-0" />
                          )}
                          <span className="font-medium text-white truncate">
                            {isMyMessage ? `To: ${otherPerson}` : `From: ${otherPerson}`}
                          </span>
                          {hasUnreadReplies && (
                            <Badge variant="destructive" className="text-xs">
                              New Reply
                            </Badge>
                          )}
                          {message.isCompleted && (
                            <Badge variant="secondary" className="text-xs bg-green-800 text-green-200">
                              <CheckCheck className="h-3 w-3 mr-1" />
                              Complete
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-300 mt-1 line-clamp-2">{message.content}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-gray-500">
                            {format(new Date(message.createdAt), 'MMM d, yyyy h:mm a')}
                          </span>
                          {message.replies && message.replies.length > 0 && (
                            <Badge variant="outline" className="text-xs border-gray-600 text-gray-400">
                              <Reply className="h-3 w-3 mr-1" />
                              {message.replies.length} {message.replies.length === 1 ? 'reply' : 'replies'}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}

        {/* Message detail dialog */}
        <Dialog open={!!selectedMessage} onOpenChange={(open) => !open && setSelectedMessage(null)}>
          <DialogContent className="bg-gray-800 border-gray-700 max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-white flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-blue-400" />
                Message
              </DialogTitle>
              <DialogDescription className="text-gray-400">
                {selectedMessage && (
                  <>
                    {filter === 'inbox' || selectedMessage.receiverId === currentEmployeeId
                      ? `From: ${selectedMessage.sender.name}`
                      : `To: ${selectedMessage.receiver.name}`}
                    {' • '}
                    {format(new Date(selectedMessage.createdAt), 'MMM d, yyyy h:mm a')}
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            
            {selectedMessage && (
              <div className="flex-1 overflow-hidden flex flex-col">
                <ScrollArea className="flex-1 pr-4">
                  {/* Original message */}
                  <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
                    <p className="text-white whitespace-pre-wrap">{selectedMessage.content}</p>
                  </div>

                  {/* Replies */}
                  {selectedMessage.replies && selectedMessage.replies.length > 0 && (
                    <div className="space-y-3 mb-4">
                      <h4 className="text-sm font-medium text-gray-400">Replies</h4>
                      {selectedMessage.replies.map((reply) => (
                        <div
                          key={reply.id}
                          className={`p-3 rounded-lg ${
                            reply.senderId === currentEmployeeId
                              ? 'bg-blue-900/30 ml-4'
                              : 'bg-gray-700/50 mr-4'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-medium text-white">{reply.sender.name}</span>
                            <span className="text-xs text-gray-500">
                              {format(new Date(reply.createdAt), 'MMM d, h:mm a')}
                            </span>
                          </div>
                          <p className="text-sm text-gray-300 whitespace-pre-wrap">{reply.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>

                {/* Reply input and actions */}
                <div className="pt-4 border-t border-gray-700">
                  {!selectedMessage.isCompleted && (
                    <>
                      <Textarea
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        placeholder="Type your reply..."
                        className="bg-gray-700 border-gray-600 text-white min-h-[80px] mb-2"
                      />
                      <div className="flex justify-between mb-2">
                        <Button
                          onClick={() => {
                            // Reply goes to the other person in the conversation
                            const replyTo = selectedMessage.senderId === currentEmployeeId 
                              ? selectedMessage.receiverId 
                              : selectedMessage.senderId;
                            sendReply(selectedMessage.id, replyTo);
                          }}
                          disabled={!replyContent.trim() || sending}
                          size="sm"
                          className="bg-blue-600 hover:bg-blue-700"
                        >
                          <Reply className="h-4 w-4 mr-1" />
                          {sending ? 'Sending...' : 'Reply'}
                        </Button>
                        {/* Mark complete - only original receiver can mark complete */}
                        {selectedMessage.receiverId === currentEmployeeId && (
                          <Button
                            onClick={() => markAsComplete(selectedMessage.id)}
                            size="sm"
                            variant="outline"
                            className="border-green-600 text-green-400 hover:bg-green-900/30"
                          >
                            <Check className="h-4 w-4 mr-1" />
                            Mark Complete
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                  
                  {/* Delete button - both sender and receiver can delete */}
                  <Button
                    onClick={() => deleteMessage(selectedMessage.id)}
                    size="sm"
                    variant="destructive"
                    className="w-full"
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    Delete Conversation
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
