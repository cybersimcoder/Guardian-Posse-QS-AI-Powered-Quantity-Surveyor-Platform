
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { 
  Play, 
  Square, 
  Pause,
  Clock, 
  Calendar, 
  Download, 
  Edit3, 
  Save, 
  X,
  Timer,
  FileText,
  BarChart3,
  MessageSquare,
  AlertCircle,
  Bell,
  CheckSquare,
  Minus,
  Trash2
} from 'lucide-react';
import { downloadCSV, buildCSVExportUrl, buildBulkCSVExportUrl, getDateRangeForFilter, generateCSVFilename } from '@/lib/csv-export';
import { useSmartToast } from '@/hooks/use-smart-toast';
import TimeEntryNotesDialog from '@/components/time-entry-notes-dialog';
import FlaggedEntriesCard from '@/components/flagged-entries-card';
import VersionUpdateBanner from '@/components/version-update-banner';
import EmployeeMessages from '@/components/employee-messages';

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  completed: boolean;
  completedAt?: string;
}

interface TimeEntry {
  id: string;
  employeeId: string;
  projectId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  notes?: string;
  isActive: boolean;
  hasAdminNotes?: boolean;
  pendingAdminNotes?: number;
  pendingEmployeeReplies?: number;
  date: string;
  employee: Employee;
  project: Project;
}

interface EmployeeViewProps {
  session?: any;
  onNotificationChange?: () => void;
}

export default function EmployeeView({ session, onNotificationChange }: EmployeeViewProps) {
  const { success, error } = useSmartToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [timerLoading, setTimerLoading] = useState(false);
  
  // Break functionality state
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [breakStartTime, setBreakStartTime] = useState<Date | null>(null);
  const [totalBreakTime, setTotalBreakTime] = useState(0); // in minutes
  
  // Timer form state
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [stopNotes, setStopNotes] = useState('');
  
  // Edit state
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    notes: string;
    duration: number;
    startTime: string;
    endTime: string;
  }>({
    notes: '',
    duration: 0,
    startTime: '',
    endTime: ''
  });

  // Filter state
  const [timeFilter, setTimeFilter] = useState<'today' | 'week' | 'month' | '6months' | 'specific' | 'range'>('today');
  const [projectNameFilter, setProjectNameFilter] = useState('');
  
  // Specific month/year state
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth()); // 0-11
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  
  // Date range state
  const [rangeStartMonth, setRangeStartMonth] = useState(new Date().getMonth());
  const [rangeStartYear, setRangeStartYear] = useState(new Date().getFullYear());
  const [rangeEndMonth, setRangeEndMonth] = useState(new Date().getMonth());
  const [rangeEndYear, setRangeEndYear] = useState(new Date().getFullYear());
  
  // Helper arrays for dropdowns
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i);
  
  // Multi-select state for bulk export
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  
  // Notes dialog state
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [selectedTimeEntryForNotes, setSelectedTimeEntryForNotes] = useState<string | null>(null);
  
  // Refresh notifications trigger
  const [notificationRefreshTrigger, setNotificationRefreshTrigger] = useState(0);

  // Delete confirmation state
  const [deleteConfirming, setDeleteConfirming] = useState<string | null>(null);

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load initial data
  useEffect(() => {
    loadData();
  }, []);

  // Refresh data when browser tab regains focus or visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        console.log('👁️ Tab became visible, refreshing data...');
        loadData();
      }
    };

    const handleFocus = () => {
      console.log('🔄 Window regained focus, refreshing data...');
      loadData();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Debug state changes
  useEffect(() => {
    console.log('🔍 State Update:', { 
      selectedEmployeeId, 
      projectName, 
      activeEntry: activeEntry?.id || null,
      userRole: session?.user?.role,
      userEmail: session?.user?.email 
    });
  }, [selectedEmployeeId, projectName, activeEntry, session]);

  // Clear selections when filters change to avoid confusion
  useEffect(() => {
    if (selectedEntryIds.size > 0) {
      clearAllSelections();
    }
  }, [timeFilter, projectNameFilter, selectedMonth, selectedYear, rangeStartMonth, rangeStartYear, rangeEndMonth, rangeEndYear]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [employeesRes, projectsRes, entriesRes] = await Promise.all([
        fetch('/api/employees'),
        fetch('/api/projects'),
        fetch('/api/time-entries')
      ]);

      let employeesData: Employee[] = [];
      let currentEmployee: Employee | undefined;

      if (employeesRes.ok) {
        employeesData = await employeesRes.json();
        setEmployees(employeesData);
        
        // Auto-select current user if they're an employee
        if (session?.user?.role === 'employee') {
          currentEmployee = employeesData.find((emp: Employee) => 
            emp.email === session.user.email
          );
          if (currentEmployee) {
            console.log('🔵 Auto-selecting employee for user:', currentEmployee.name, currentEmployee.id);
            setSelectedEmployeeId(currentEmployee.id);
          } else {
            console.log('❌ Could not find employee record for user:', session.user.email);
          }
        }
      }

      let projectsData: Project[] = [];
      if (projectsRes.ok) {
        const allProjectsData = await projectsRes.json();
        
        // For employees, only show active (non-completed) projects
        if (session?.user?.role === 'employee') {
          projectsData = allProjectsData.filter((project: Project) => !project.completed);
          console.log(`🔍 Employee view: Filtered ${allProjectsData.length - projectsData.length} completed projects`);
        } else {
          // Admins see all projects
          projectsData = allProjectsData;
        }
        
        setProjects(projectsData);
      }

      if (entriesRes.ok) {
        const entriesData = await entriesRes.json();
        
        // Filter entries by current user if employee role
        let filteredEntries = entriesData;
        if (session?.user?.role === 'employee' && currentEmployee) {
          filteredEntries = entriesData.filter((entry: TimeEntry) => 
            entry.employeeId === currentEmployee!.id
          );
          
          // Note: We don't filter out entries from completed projects for employees
          // because employees should be able to see their historical time entries
          // even if the project was later marked as completed by an admin.
          // The completion filter only applies to starting NEW timers, not viewing existing ones.
          
          console.log(`🔍 Employee view: Showing ${filteredEntries.length} entries for current user`);
        }
        
        setTimeEntries(filteredEntries);
        
        // Find active entry for current user only
        const active = filteredEntries.find((entry: TimeEntry) => entry.isActive);
        setActiveEntry(active || null);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const startTimer = async () => {
    console.log('🟢 Start Timer clicked:', { selectedEmployeeId, projectName: projectName.trim(), userRole: session?.user?.role });
    
    if (!selectedEmployeeId || !projectName.trim()) {
      console.log('❌ Missing required fields:', { selectedEmployeeId, projectName: projectName.trim() });
      error("Missing Information", `Please ${!selectedEmployeeId ? 'select an employee' : ''} ${!selectedEmployeeId && !projectName.trim() ? 'and ' : ''}${!projectName.trim() ? 'enter a project name' : ''}`);
      return;
    }

    try {
      setTimerLoading(true);
      
      // First, find or create the project
      let project = projects.find(p => p.name.toLowerCase() === projectName.toLowerCase());
      
      if (!project) {
        const projectRes = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: projectName }),
        });
        
        if (projectRes.ok) {
          project = await projectRes.json();
          setProjects(prev => [...prev, project!]);
        }
      }

      if (!project) {
        error("Error", "Failed to create project");
        return;
      }

      // Check if project is completed
      if (project.completed) {
        error("Project Completed", `Cannot start timer for completed project "${project.name}". Please contact your administrator.`);
        return;
      }

      // Start timer
      const now = new Date();
      const response = await fetch('/api/time-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: selectedEmployeeId,
          projectId: project.id,
          startTime: now.toISOString(),
          localDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
        }),
      });

      if (response.ok) {
        const newEntry = await response.json();
        setActiveEntry(newEntry);
        setTimeEntries(prev => [newEntry, ...prev]);
        setProjectName('');
        // Reset break state for new timer
        setIsOnBreak(false);
        setBreakStartTime(null);
        setTotalBreakTime(0);
      }
    } catch (error) {
      console.error('Error starting timer:', error);
    } finally {
      setTimerLoading(false);
    }
  };

  const stopTimer = async () => {
    if (!activeEntry) return;

    try {
      setTimerLoading(true);
      
      // If on break, add current break time to total
      if (isOnBreak && breakStartTime) {
        const breakEndTime = new Date();
        const breakDuration = Math.floor((breakEndTime.getTime() - breakStartTime.getTime()) / (1000 * 60));
        setTotalBreakTime(prev => prev + breakDuration);
      }
      
      const endTime = new Date();
      const totalElapsed = Math.floor((endTime.getTime() - new Date(activeEntry.startTime).getTime()) / (1000 * 60));
      
      // Calculate actual work duration (total elapsed - break time)
      const workDuration = Math.max(0, totalElapsed - totalBreakTime - (isOnBreak && breakStartTime ? Math.floor((endTime.getTime() - breakStartTime.getTime()) / (1000 * 60)) : 0));

      const response = await fetch(`/api/time-entries/${activeEntry.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endTime: endTime.toISOString(),
          duration: workDuration,
          notes: stopNotes,
          isActive: false,
        }),
      });

      if (response.ok) {
        const updatedEntry = await response.json();
        setActiveEntry(null);
        setTimeEntries(prev => prev.map(entry => 
          entry.id === activeEntry.id ? updatedEntry : entry
        ));
        setStopNotes('');
        // Reset break-related state
        setIsOnBreak(false);
        setBreakStartTime(null);
        setTotalBreakTime(0);
      }
    } catch (error) {
      console.error('Error stopping timer:', error);
    } finally {
      setTimerLoading(false);
    }
  };

  const takeBreak = () => {
    if (!activeEntry || isOnBreak) return;
    
    setIsOnBreak(true);
    setBreakStartTime(new Date());
    success("Break Started", "Timer paused. Click Resume Timer to continue.");
  };

  const resumeFromBreak = () => {
    if (!activeEntry || !isOnBreak || !breakStartTime) return;
    
    // Calculate break duration and add to total break time
    const breakEndTime = new Date();
    const breakDuration = Math.floor((breakEndTime.getTime() - breakStartTime.getTime()) / (1000 * 60));
    setTotalBreakTime(prev => prev + breakDuration);
    
    // Reset break state
    setIsOnBreak(false);
    setBreakStartTime(null);
    
    success("Break Ended", "Timer resumed. Time tracking continues.");
  };

  const resumeTimer = async (entry: TimeEntry) => {
    if (activeEntry) {
      error("Timer Already Running", "Please stop the current timer before starting a new one");
      return;
    }

    // Check if the project is completed
    const project = projects.find(p => p.id === entry.projectId);
    if (project?.completed) {
      error("Project Completed", `Cannot resume timer for completed project "${entry.project.name}". Please contact your administrator.`);
      return;
    }

    try {
      setTimerLoading(true);
      console.log(`🔄 Resuming timer for ${entry.project.name}...`);
      
      // Create a new time entry for the same project
      const now = new Date();
      const response = await fetch('/api/time-entries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: entry.employeeId,
          projectId: entry.projectId,
          startTime: now.toISOString(),
          localDate: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
          isActive: true,
        }),
      });

      if (response.ok) {
        const newEntry = await response.json();
        setActiveEntry(newEntry);
        setTimeEntries(prev => [newEntry, ...prev]);
        // Reset break state for resumed timer
        setIsOnBreak(false);
        setBreakStartTime(null);
        setTotalBreakTime(0);
        
        console.log('✅ Timer resumed successfully');
        success("Timer Resumed", `Timer resumed for ${entry.project.name}`);
      } else {
        const err = await response.json();
        console.error('❌ Resume timer failed:', err);
        error("Resume Failed", `Failed to resume timer: ${err.error}`);
      }
    } catch (err) {
      console.error('Error resuming timer:', err);
      error("Network Error", "Network error while resuming timer");
    } finally {
      setTimerLoading(false);
    }
  };

  const stopEntryTimer = async (entry: TimeEntry) => {
    if (!entry.isActive) return;

    try {
      setTimerLoading(true);
      console.log(`🛑 Stopping timer for ${entry.project.name}...`);
      
      const endTime = new Date();
      const duration = Math.floor((endTime.getTime() - new Date(entry.startTime).getTime()) / (1000 * 60));

      const response = await fetch(`/api/time-entries/${entry.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          endTime: endTime.toISOString(),
          duration,
          isActive: false,
        }),
      });

      if (response.ok) {
        const updatedEntry = await response.json();
        
        if (activeEntry?.id === entry.id) {
          setActiveEntry(null);
        }
        
        // Update the time entry in the list
        setTimeEntries(prev => prev.map(e => 
          e.id === entry.id ? updatedEntry : e
        ));

        console.log('✅ Entry timer stopped successfully');
        success("Timer Stopped", `Timer stopped for ${entry.project.name}`);
      } else {
        const err = await response.json();
        console.error('❌ Stop entry timer failed:', err);
        error("Stop Failed", `Failed to stop timer: ${err.error}`);
      }
    } catch (err) {
      console.error('Error stopping entry timer:', err);
      error("Network Error", "Network error while stopping timer");
    } finally {
      setTimerLoading(false);
    }
  };

  const formatDuration = (minutes: number | undefined) => {
    if (!minutes) return '0m';
    return `${minutes}m`;
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('en-US', { 
      timeZone: 'America/Chicago', // Use Central Time for Conway, Arkansas
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatEntryDate = (dateString: string) => {
    const entryDate = new Date(dateString);
    
    // Extract date components using UTC methods to avoid timezone conversion
    // The database stores the correct business date as midnight UTC
    const month = entryDate.toLocaleDateString('en-US', { 
      month: 'short',
      timeZone: 'UTC' // Force UTC to prevent timezone conversion
    });
    const day = entryDate.getUTCDate();
    const year = entryDate.getUTCFullYear();
    const currentYear = new Date().getFullYear();
    
    return year !== currentYear ? `${month} ${day}, ${year}` : `${month} ${day}`;
  };

  const getActiveTimerDuration = () => {
    if (!activeEntry) return 0;
    
    const startTime = new Date(activeEntry.startTime);
    let totalElapsed = Math.floor((currentTime.getTime() - startTime.getTime()) / (1000 * 60));
    
    // Subtract total break time from elapsed time
    totalElapsed -= totalBreakTime;
    
    // If currently on break, don't count the current break time
    if (isOnBreak && breakStartTime) {
      const currentBreakTime = Math.floor((currentTime.getTime() - breakStartTime.getTime()) / (1000 * 60));
      totalElapsed -= currentBreakTime;
    }
    
    return Math.max(0, totalElapsed); // Ensure we never return negative time
  };

  const simpleCSVTest = async () => {
    try {
      console.log('Testing simple CSV download');
      
      const response = await fetch('/api/export/csv');
      console.log('Response:', response.status);
      
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'simple-test.csv';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        success("Download Complete", "Simple CSV download completed!");
      } else {
        error("Download Failed", "Simple CSV download failed");
      }
    } catch (err) {
      console.error('Simple test error:', err);
      error("Test Error", `Simple test error: ${err}`);
    }
  };

  const exportEmployeeCSV = async () => {
    try {
      console.log('🚀 Employee CSV export started');
      console.log('Session:', session);
      console.log('Employees:', employees);
      console.log('Time filter:', timeFilter);
      
      const currentEmployeeId = session?.user?.role === 'employee' 
        ? employees.find(emp => emp.email === session?.user?.email)?.id
        : selectedEmployeeId;

      console.log('Current Employee ID:', currentEmployeeId);
      
      if (!currentEmployeeId) {
        error("Export Error", "No employee ID found");
        return;
      }

      const { startDate, endDate } = getDateRangeForFilter(
        timeFilter, 
        selectedMonth, 
        selectedYear,
        rangeStartMonth,
        rangeStartYear,
        rangeEndMonth,
        rangeEndYear
      );
      const url = buildCSVExportUrl(currentEmployeeId, startDate, endDate);
      
      console.log('Export URL:', url);
      
      const employeeName = currentEmployeeId 
        ? employees.find(e => e.id === currentEmployeeId)?.name
        : undefined;
      
      // Generate appropriate filename based on filter type
      let filterLabel: string = timeFilter;
      if (timeFilter === 'specific') {
        filterLabel = `${monthNames[selectedMonth]}-${selectedYear}`;
      } else if (timeFilter === 'range') {
        filterLabel = `${monthNames[rangeStartMonth]}-${rangeStartYear}-to-${monthNames[rangeEndMonth]}-${rangeEndYear}`;
      }
      
      const filename = generateCSVFilename(employeeName, filterLabel);
      
      console.log('Filename:', filename);
      
      await downloadCSV(
        url,
        filename,
        () => {
          console.log('Employee CSV export completed successfully');
          success("Export Complete", "CSV export completed successfully!");
        },
        (err) => {
          console.error('Employee CSV export failed:', err);
          error("Export Failed", `Export failed: ${err}`);
        }
      );
    } catch (err) {
      console.error('Error in exportEmployeeCSV:', err);
      error("Export Error", `Export error: ${err}`);
    }
  };

  // Bulk selection functions
  const toggleEntrySelection = (entryId: string) => {
    setSelectedEntryIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(entryId)) {
        newSet.delete(entryId);
      } else {
        newSet.add(entryId);
      }
      return newSet;
    });
  };

  const selectAllEntries = () => {
    const selectableEntries = filteredEntries.filter(entry => !entry.isActive);
    setSelectedEntryIds(new Set(selectableEntries.map(entry => entry.id)));
  };

  const clearAllSelections = () => {
    setSelectedEntryIds(new Set());
  };

  const toggleBulkSelectMode = () => {
    setBulkSelectMode(!bulkSelectMode);
    if (bulkSelectMode) {
      // Clear selections when exiting bulk select mode
      clearAllSelections();
    }
  };

  const exportSelectedEntries = async () => {
    if (selectedEntryIds.size === 0) {
      error("No Selection", "Please select at least one time entry to export");
      return;
    }

    try {
      console.log('🚀 Bulk CSV export started for', selectedEntryIds.size, 'entries');
      
      const selectedIdsArray = Array.from(selectedEntryIds);
      const url = buildBulkCSVExportUrl(selectedIdsArray);
      
      console.log('Bulk Export URL:', url);
      
      const currentEmployeeId = session?.user?.role === 'employee' 
        ? employees.find(emp => emp.email === session?.user?.email)?.id
        : selectedEmployeeId;
      
      const employeeName = currentEmployeeId 
        ? employees.find(e => e.id === currentEmployeeId)?.name
        : 'selected-entries';
      
      const filename = generateCSVFilename(employeeName, 'selected', 'selected-time-entries');
      
      console.log('Bulk Export Filename:', filename);
      
      await downloadCSV(
        url,
        filename,
        () => {
          console.log('Bulk CSV export completed successfully');
          success("Bulk Export Complete", `Successfully exported ${selectedEntryIds.size} time entries!`);
          // Clear selections after successful export
          clearAllSelections();
          setBulkSelectMode(false);
        },
        (err) => {
          console.error('Bulk CSV export failed:', err);
          error("Bulk Export Failed", `Export failed: ${err}`);
        }
      );
    } catch (err) {
      console.error('Error in exportSelectedEntries:', err);
      error("Bulk Export Error", `Export error: ${err}`);
    }
  };

  const saveTimeEntry = async (entryId: string) => {
    try {
      const startTime = new Date(editForm.startTime);
      const endTime = new Date(editForm.endTime);
      const duration = Math.floor((endTime.getTime() - startTime.getTime()) / (1000 * 60));

      const response = await fetch(`/api/time-entries/${entryId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          duration,
          notes: editForm.notes,
        }),
      });

      if (response.ok) {
        const updatedEntry = await response.json();
        setTimeEntries(prev => prev.map(entry => 
          entry.id === entryId ? updatedEntry : entry
        ));
        setEditingEntry(null);
        success("Changes Saved", "Time entry updated successfully");
      } else {
        error("Save Failed", "Failed to save changes");
      }
    } catch (err) {
      console.error('Error saving time entry:', err);
      error("Save Failed", "Failed to save changes");
    }
  };

  const deleteTimeEntry = async (entryId: string) => {
    try {
      console.log(`🗑️ Deleting time entry ${entryId}...`);
      
      const response = await fetch(`/api/time-entries/${entryId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        // Remove the entry from the state
        setTimeEntries(prev => prev.filter(entry => entry.id !== entryId));
        
        // If the deleted entry was the active timer, clear it
        if (activeEntry?.id === entryId) {
          setActiveEntry(null);
          // Reset break state
          setIsOnBreak(false);
          setBreakStartTime(null);
          setTotalBreakTime(0);
        }
        
        // Clear editing state if we were editing this entry
        if (editingEntry === entryId) {
          setEditingEntry(null);
        }
        
        // Remove from selections if it was selected
        if (selectedEntryIds.has(entryId)) {
          setSelectedEntryIds(prev => {
            const newSet = new Set(prev);
            newSet.delete(entryId);
            return newSet;
          });
        }

        console.log('✅ Time entry deleted successfully');
        success("Entry Deleted", "Time entry has been deleted successfully");
      } else {
        const err = await response.json();
        console.error('❌ Delete failed:', err);
        error("Delete Failed", `Failed to delete entry: ${err.error}`);
      }
    } catch (err) {
      console.error('Error deleting time entry:', err);
      error("Delete Failed", "Network error while deleting entry");
    } finally {
      setDeleteConfirming(null);
    }
  };

  const handleDeleteClick = (entryId: string) => {
    setDeleteConfirming(entryId);
  };

  const cancelDelete = () => {
    setDeleteConfirming(null);
  };

  const openNotesDialog = (timeEntryId: string) => {
    setSelectedTimeEntryForNotes(timeEntryId);
    setNotesDialogOpen(true);
  };

  const closeNotesDialog = () => {
    setNotesDialogOpen(false);
    setSelectedTimeEntryForNotes(null);
  };

  const onNoteAdded = () => {
    // Refresh time entries to update note counts
    loadData();
    // Trigger notification refresh
    setNotificationRefreshTrigger(Date.now());
    // Trigger parent notification refresh (header badge)
    onNotificationChange?.();
  };

  const filteredEntries = timeEntries.filter(entry => {
    if (!entry.endTime) return false; // Exclude active entries
    
    // For employees, only show their own entries (already filtered in loadData)
    // For admins, show entries based on selected employee filter
    if (session?.user?.role === 'admin' && selectedEmployeeId && selectedEmployeeId !== 'all') {
      if (entry.employeeId !== selectedEmployeeId) return false;
    }
    
    // Project name filter
    if (projectNameFilter.trim()) {
      const projectName = entry.project.name.toLowerCase();
      const filterText = projectNameFilter.toLowerCase().trim();
      if (!projectName.includes(filterText)) return false;
    }
    
    // Parse entry date - Use UTC methods to avoid timezone conversion
    const entryDate = new Date(entry.date);
    const today = new Date();
    
    // Date filtering based on selected filter type
    if (timeFilter === 'today') {
      // Compare using UTC date components to avoid timezone issues
      const entryDateUTC = new Date(entryDate.getUTCFullYear(), entryDate.getUTCMonth(), entryDate.getUTCDate());
      const todayUTC = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const isToday = entryDateUTC.getTime() === todayUTC.getTime();
      
      console.log(`📅 Date filtering - Entry: ${entry.project.name}`);
      console.log(`    Entry date UTC: ${entryDateUTC.toDateString()} (${entryDate.toISOString()})`);
      console.log(`    Today UTC: ${todayUTC.toDateString()} (${today.toISOString()})`);
      console.log(`    Is today: ${isToday}`);
      
      return isToday;
    } else if (timeFilter === 'week') {
      // For weekly filter, use a week ago
      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return entryDate >= weekAgo;
    } else if (timeFilter === 'month') {
      // Current month
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59);
      return entryDate >= startOfMonth && entryDate <= endOfMonth;
    } else if (timeFilter === '6months') {
      // Last 6 months
      const sixMonthsAgo = new Date(today);
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      return entryDate >= sixMonthsAgo;
    } else if (timeFilter === 'specific') {
      // Specific month/year
      const entryMonth = entryDate.getMonth();
      const entryYear = entryDate.getFullYear();
      return entryMonth === selectedMonth && entryYear === selectedYear;
    } else if (timeFilter === 'range') {
      // Custom date range
      const rangeStart = new Date(rangeStartYear, rangeStartMonth, 1);
      const rangeEnd = new Date(rangeEndYear, rangeEndMonth + 1, 0, 23, 59, 59);
      return entryDate >= rangeStart && entryDate <= rangeEnd;
    }
    
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Timer className="h-8 w-8 animate-spin text-white mx-auto mb-4" />
          <p className="text-white">Loading employee dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <VersionUpdateBanner />
      <div className="space-y-6">
        {/* Flagged Entries - Only show for employees with pending notes */}
        {session?.user?.role === 'employee' && (
        <FlaggedEntriesCard 
          userRole={session.user.role}
          onOpenNotes={openNotesDialog}
          refreshTrigger={notificationRefreshTrigger}
        />
      )}

        {/* Messages Section - For employee-to-employee communication */}
        {session?.user?.role === 'employee' && selectedEmployeeId && (
          <EmployeeMessages
            currentEmployeeId={selectedEmployeeId}
            onUnreadCountChange={onNotificationChange}
          />
        )}

      {/* Timer Section */}
      <Card className="charcoal-gradient">
        <CardHeader>
          <CardTitle className="text-white flex items-center">
            <Timer className="h-5 w-5 mr-2" />
            Time Tracker
          </CardTitle>
          <CardDescription className="text-purple-200">
            Start tracking your work time on projects
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Timer Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-white">Employee</Label>
              {session?.user?.role === 'employee' ? (
                <div className="bg-white/20 border border-white/30 rounded-md px-3 py-2 text-white">
                  {employees.find(emp => emp.id === selectedEmployeeId)?.name || 'Loading...'}
                </div>
              ) : (
                <Select 
                  value={selectedEmployeeId} 
                  onValueChange={setSelectedEmployeeId}
                  disabled={!!activeEntry}
                >
                  <SelectTrigger className="bg-white/20 border-white/30 text-white">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map(employee => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-white">Project Name</Label>
              <Input
                placeholder="Enter project name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                disabled={!!activeEntry}
                className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
              />
            </div>
          </div>

          {/* Active Timer Display */}
          {activeEntry && (
            <div className={`${
              isOnBreak 
                ? 'bg-yellow-500/20 border border-yellow-400/30' 
                : 'bg-green-500/20 border border-green-400/30'
            } rounded-lg p-4`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center">
                  <div className={`w-3 h-3 rounded-full mr-2 ${
                    isOnBreak 
                      ? 'bg-yellow-400 animate-pulse' 
                      : 'bg-green-400 animate-pulse'
                  }`}></div>
                  <span className="text-white font-medium">
                    {isOnBreak ? 'On Break' : 'Timer Running'}
                  </span>
                </div>
                <Badge variant="secondary" className={`${
                  isOnBreak 
                    ? 'bg-yellow-500/20 text-yellow-300' 
                    : 'bg-green-500/20 text-green-300'
                }`}>
                  {formatDuration(getActiveTimerDuration())}
                </Badge>
              </div>
              <p className={`text-sm ${isOnBreak ? 'text-yellow-100' : 'text-green-100'}`}>
                <strong>{activeEntry.employee.name}</strong> {isOnBreak ? 'on break from' : 'working on'}{' '}
                <strong>{activeEntry.project.name}</strong>
              </p>
              <p className={`text-xs mt-1 ${isOnBreak ? 'text-yellow-200' : 'text-green-200'}`}>
                Started at {formatTime(activeEntry.startTime)}
                {totalBreakTime > 0 && (
                  <span className="ml-2">• Break time: {formatDuration(totalBreakTime)}</span>
                )}
              </p>
            </div>
          )}

          {/* Stop Timer Notes */}
          {activeEntry && (
            <div className="space-y-2">
              <Label className="text-white">Notes (when stopping timer)</Label>
              <Textarea
                placeholder="Add notes about this work session..."
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
                rows={3}
              />
            </div>
          )}

          {/* Timer Buttons */}
          <div className="flex gap-2">
            {!activeEntry ? (
              <Button 
                onClick={startTimer} 
                disabled={timerLoading || !selectedEmployeeId || !projectName.trim()}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                <Play className="h-4 w-4 mr-2" />
                {timerLoading ? 'Starting...' : 'Start Timer'}
              </Button>
            ) : (
              <>
                <Button 
                  onClick={isOnBreak ? resumeFromBreak : takeBreak}
                  disabled={timerLoading}
                  className={`${
                    isOnBreak 
                      ? 'bg-blue-600 hover:bg-blue-700' 
                      : 'bg-yellow-600 hover:bg-yellow-700'
                  } text-white`}
                >
                  {isOnBreak ? (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      Resume Timer
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4 mr-2" />
                      Take Break
                    </>
                  )}
                </Button>
                <Button 
                  onClick={stopTimer} 
                  disabled={timerLoading}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  <Square className="h-4 w-4 mr-2" />
                  {timerLoading ? 'Stopping...' : 'Stop Timer'}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Time Entries Section */}
      <Card className="charcoal-gradient">
        <CardHeader>
          <CardTitle className="text-white flex items-center justify-between">
            <span className="flex items-center">
              <Clock className="h-5 w-5 mr-2" />
              Time Entries
            </span>
            <div className="flex items-center space-x-2 flex-wrap">
              {/* Time Period Filter */}
              <Select 
                value={timeFilter} 
                onValueChange={(value: 'today' | 'week' | 'month' | '6months' | 'specific' | 'range') => setTimeFilter(value)}
              >
                <SelectTrigger className="w-40 bg-white/20 border-white/30 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="6months">Last 6 Months</SelectItem>
                  <SelectItem value="specific">Specific Month</SelectItem>
                  <SelectItem value="range">Date Range</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Specific Month/Year Selectors */}
              {timeFilter === 'specific' && (
                <>
                  <Select 
                    value={selectedMonth.toString()} 
                    onValueChange={(value) => setSelectedMonth(parseInt(value))}
                  >
                    <SelectTrigger className="w-32 bg-white/20 border-white/30 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {monthNames.map((month, index) => (
                        <SelectItem key={index} value={index.toString()}>
                          {month}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  
                  <Select 
                    value={selectedYear.toString()} 
                    onValueChange={(value) => setSelectedYear(parseInt(value))}
                  >
                    <SelectTrigger className="w-24 bg-white/20 border-white/30 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map((year) => (
                        <SelectItem key={year} value={year.toString()}>
                          {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
              
              {/* Date Range Selectors */}
              {timeFilter === 'range' && (
                <>
                  <div className="flex items-center space-x-1">
                    <Select 
                      value={rangeStartMonth.toString()} 
                      onValueChange={(value) => setRangeStartMonth(parseInt(value))}
                    >
                      <SelectTrigger className="w-28 bg-white/20 border-white/30 text-white text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {monthNames.map((month, index) => (
                          <SelectItem key={index} value={index.toString()}>
                            {month.substring(0, 3)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    <Select 
                      value={rangeStartYear.toString()} 
                      onValueChange={(value) => setRangeStartYear(parseInt(value))}
                    >
                      <SelectTrigger className="w-20 bg-white/20 border-white/30 text-white text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {yearOptions.map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <span className="text-white text-sm">to</span>
                  
                  <div className="flex items-center space-x-1">
                    <Select 
                      value={rangeEndMonth.toString()} 
                      onValueChange={(value) => setRangeEndMonth(parseInt(value))}
                    >
                      <SelectTrigger className="w-28 bg-white/20 border-white/30 text-white text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {monthNames.map((month, index) => (
                          <SelectItem key={index} value={index.toString()}>
                            {month.substring(0, 3)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    <Select 
                      value={rangeEndYear.toString()} 
                      onValueChange={(value) => setRangeEndYear(parseInt(value))}
                    >
                      <SelectTrigger className="w-20 bg-white/20 border-white/30 text-white text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {yearOptions.map((year) => (
                          <SelectItem key={year} value={year.toString()}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
              
              {/* Project Name Filter */}
              <div className="relative">
                <Input
                  placeholder="Filter by project name..."
                  value={projectNameFilter}
                  onChange={(e) => setProjectNameFilter(e.target.value)}
                  className="w-48 bg-white/20 border-white/30 text-white placeholder:text-purple-200 pr-8"
                />
                {projectNameFilter && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setProjectNameFilter('')}
                    className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0 text-purple-200 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                )}
              </div>
              
              {/* Bulk Selection Toggle */}
              <Button
                variant={bulkSelectMode ? "default" : "outline"}
                size="sm"
                onClick={toggleBulkSelectMode}
                className={bulkSelectMode 
                  ? "bg-blue-600 text-white hover:bg-blue-700" 
                  : "bg-white/20 border-white/30 text-white hover:bg-white/30"
                }
              >
                <CheckSquare className="h-4 w-4 mr-2" />
                {bulkSelectMode ? 'Exit Select' : 'Multi-Select'}
              </Button>

              {/* Bulk Selection Controls */}
              {bulkSelectMode && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={selectAllEntries}
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                    disabled={filteredEntries.filter(e => !e.isActive).length === 0}
                  >
                    Select All
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearAllSelections}
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                    disabled={selectedEntryIds.size === 0}
                  >
                    Clear All
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportSelectedEntries}
                    className="bg-green-600/20 border-green-400 text-green-300 hover:bg-green-600 hover:text-white"
                    disabled={selectedEntryIds.size === 0}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export Selected ({selectedEntryIds.size})
                  </Button>
                </>
              )}

              {/* Regular Export Button */}
              {!bulkSelectMode && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => simpleCSVTest()}
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30 mr-2"
                  >
                    Test CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportEmployeeCSV}
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export All
                  </Button>
                </>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Filter Status Indicators */}
          <div className="flex items-center gap-2 mb-4">
            {projectNameFilter && (
              <Badge variant="secondary" className="bg-blue-500/20 text-blue-300 border-blue-400">
                Project: "{projectNameFilter}"
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setProjectNameFilter('')}
                  className="ml-1 h-4 w-4 p-0 text-blue-300 hover:text-blue-100"
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            )}
            {(projectNameFilter || bulkSelectMode) && (
              <span className="text-purple-200 text-sm">
                {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'} 
                {bulkSelectMode && selectedEntryIds.size > 0 && ` (${selectedEntryIds.size} selected)`}
              </span>
            )}
          </div>
          
          <div className="space-y-3">
            {filteredEntries.length === 0 ? (
              <div className="text-center py-8 text-purple-200">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>
                  No time entries found
                  {projectNameFilter ? ` matching "${projectNameFilter}"` : ''} 
                  {timeFilter === 'today' && ' for today'}
                  {timeFilter === 'week' && ' for this week'}
                  {timeFilter === 'month' && ' for this month'}
                  {timeFilter === '6months' && ' for the last 6 months'}
                  {timeFilter === 'specific' && ` for ${monthNames[selectedMonth]} ${selectedYear}`}
                  {timeFilter === 'range' && ` from ${monthNames[rangeStartMonth]} ${rangeStartYear} to ${monthNames[rangeEndMonth]} ${rangeEndYear}`}
                </p>
                {projectNameFilter && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProjectNameFilter('')}
                    className="mt-2 bg-white/20 border-white/30 text-white hover:bg-white/30"
                  >
                    Clear project filter
                  </Button>
                )}
              </div>
            ) : (
              filteredEntries.map(entry => (
                <div key={entry.id} className="bg-white/5 rounded-lg p-4 border border-white/10">
                  {editingEntry === entry.id ? (
                    <EditTimeEntryForm 
                      entry={entry}
                      editForm={editForm}
                      setEditForm={setEditForm}
                      onSave={async () => {
                        await saveTimeEntry(entry.id);
                      }}
                      onCancel={() => setEditingEntry(null)}
                    />
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center flex-1">
                        {/* Checkbox for bulk selection */}
                        {bulkSelectMode && !entry.isActive && (
                          <Checkbox
                            checked={selectedEntryIds.has(entry.id)}
                            onCheckedChange={() => toggleEntrySelection(entry.id)}
                            className="mr-3 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                          />
                        )}
                        
                        <div className="flex items-start space-x-4 flex-1">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center space-x-2 flex-wrap">
                              <h4 className="text-white font-medium">{entry.project.name}</h4>
                              {entry.isActive && (
                                <Badge className="bg-green-600 text-green-100 text-xs animate-pulse">
                                  Running
                                </Badge>
                              )}
                              {/* Employee view: Show red urgent badge for pending admin notes */}
                              {entry.pendingAdminNotes && entry.pendingAdminNotes > 0 && session?.user?.role === 'employee' && (
                                <Badge className="bg-red-500 text-white text-xs flex items-center gap-1 animate-pulse">
                                  <Bell className="h-3 w-3" />
                                  {entry.pendingAdminNotes} Admin Note{entry.pendingAdminNotes > 1 ? 's' : ''}
                                </Badge>
                              )}
                              {/* Employee view: Show blue info badge for entries with notes (but no pending action) */}
                              {entry.hasAdminNotes && (!entry.pendingAdminNotes || entry.pendingAdminNotes === 0) && session?.user?.role === 'employee' && (
                                <Badge variant="outline" className="text-blue-300 border-blue-300 text-xs">
                                  <MessageSquare className="h-3 w-3 mr-1" />
                                  Has Notes
                                </Badge>
                              )}
                              {/* Admin view: Show notification for pending replies */}
                              {entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 && session?.user?.role === 'admin' && (
                                <Badge className="bg-blue-500 text-white text-xs flex items-center gap-1 animate-pulse">
                                  <Bell className="h-3 w-3" />
                                  {entry.pendingEmployeeReplies} Reply{entry.pendingEmployeeReplies > 1 ? 'ies' : ''}
                                </Badge>
                              )}
                              {/* Admin view: Show info badge for entries with notes (but no pending replies) */}
                              {entry.hasAdminNotes && (!entry.pendingEmployeeReplies || entry.pendingEmployeeReplies === 0) && session?.user?.role === 'admin' && (
                                <Badge variant="outline" className="text-blue-300 border-blue-300 text-xs">
                                  <MessageSquare className="h-3 w-3 mr-1" />
                                  Has Notes
                                </Badge>
                              )}
                            </div>
                            <p className="text-purple-200 text-sm">{entry.employee.name}</p>
                            {entry.notes && (
                              <div className="mt-2 max-w-md">
                                <p className="text-purple-200 text-sm italic break-words">
                                  "{entry.notes.length > 100 ? `${entry.notes.substring(0, 100)}...` : entry.notes}"
                                </p>
                              </div>
                            )}
                          </div>
                          <div className="text-purple-200 text-sm flex-shrink-0">
                            <p className="font-medium text-white">{formatEntryDate(entry.date)}</p>
                            <p>{formatTime(entry.startTime)} - {entry.endTime ? formatTime(entry.endTime) : 'Running...'}</p>
                            <p>{entry.isActive ? `${formatDuration(getActiveTimerDuration())} (Running)` : formatDuration(entry.duration)}</p>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        {entry.isActive ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => stopEntryTimer(entry)}
                            disabled={timerLoading}
                            className="bg-red-600/20 border-red-400 text-red-300 hover:bg-red-600 hover:text-white"
                          >
                            <Square className="h-4 w-4 mr-1" />
                            Stop
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => resumeTimer(entry)}
                            disabled={timerLoading || !!activeEntry}
                            className="bg-green-600/20 border-green-400 text-green-300 hover:bg-green-600 hover:text-white"
                            title={activeEntry ? 'Stop current timer first' : `Resume timer for ${entry.project.name}`}
                          >
                            <Play className="h-4 w-4 mr-1" />
                            Resume
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingEntry(entry.id);
                            setEditForm({
                              notes: entry.notes || '',
                              duration: entry.duration || 0,
                              startTime: entry.startTime,
                              endTime: entry.endTime || '',
                            });
                          }}
                          className="text-purple-200 hover:text-white hover:bg-white/20"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openNotesDialog(entry.id)}
                          className="text-purple-200 hover:text-white hover:bg-white/20 relative"
                          title={
                            session?.user?.role === 'admin' 
                              ? (entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 
                                 ? 'Review employee replies' 
                                 : 'Add note or question')
                              : (entry.pendingAdminNotes && entry.pendingAdminNotes > 0 
                                 ? 'Reply to admin notes' 
                                 : 'View notes and replies')
                          }
                        >
                          <MessageSquare className="h-4 w-4" />
                          {/* Employee: Show red badge for pending admin notes */}
                          {entry.pendingAdminNotes && entry.pendingAdminNotes > 0 && session?.user?.role === 'employee' && (
                            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                              {entry.pendingAdminNotes}
                            </span>
                          )}
                          {/* Admin: Show blue badge for pending employee replies */}
                          {entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 && session?.user?.role === 'admin' && (
                            <span className="absolute -top-1 -right-1 bg-blue-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                              {entry.pendingEmployeeReplies}
                            </span>
                          )}
                        </Button>
                        
                        {/* Delete Button with Confirmation */}
                        {deleteConfirming === entry.id ? (
                          <div className="flex items-center space-x-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => deleteTimeEntry(entry.id)}
                              className="bg-red-600 hover:bg-red-700 text-white"
                            >
                              Confirm
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={cancelDelete}
                              className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteClick(entry.id)}
                            className="text-purple-200 hover:text-red-400 hover:bg-red-500/20"
                            title="Delete this time entry"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Summary Stats */}
          {filteredEntries.length > 0 && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white/5 rounded-lg p-4 text-center">
                <BarChart3 className="h-6 w-6 text-purple-300 mx-auto mb-2" />
                <p className="text-purple-200 text-sm">Total Entries</p>
                <p className="text-white text-xl font-bold">{filteredEntries.length}</p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 text-center">
                <Clock className="h-6 w-6 text-purple-300 mx-auto mb-2" />
                <p className="text-purple-200 text-sm">Total Time</p>
                <p className="text-white text-xl font-bold">
                  {formatDuration(filteredEntries.reduce((sum, entry) => sum + (entry.duration || 0), 0))}
                </p>
              </div>
              <div className="bg-white/5 rounded-lg p-4 text-center">
                <Calendar className="h-6 w-6 text-purple-300 mx-auto mb-2" />
                <p className="text-purple-200 text-sm">Average per Day</p>
                <p className="text-white text-xl font-bold">
                  {(() => {
                    let days = 1;
                    if (timeFilter === 'today') {
                      days = 1;
                    } else if (timeFilter === 'week') {
                      days = 7;
                    } else if (timeFilter === 'month') {
                      days = 30;
                    } else if (timeFilter === '6months') {
                      days = 180;
                    } else if (timeFilter === 'specific') {
                      // Calculate days in the selected month
                      const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
                      days = daysInMonth;
                    } else if (timeFilter === 'range') {
                      // Calculate days between start and end dates
                      const start = new Date(rangeStartYear, rangeStartMonth, 1);
                      const end = new Date(rangeEndYear, rangeEndMonth + 1, 0);
                      days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
                    }
                    const totalMinutes = filteredEntries.reduce((sum, entry) => sum + (entry.duration || 0), 0);
                    return formatDuration(Math.round(totalMinutes / days));
                  })()}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notes Dialog */}
      <TimeEntryNotesDialog
        open={notesDialogOpen}
        onOpenChange={setNotesDialogOpen}
        timeEntryId={selectedTimeEntryForNotes}
        userRole={session?.user?.role || 'employee'}
        onNoteAdded={onNoteAdded}
      />
      </div>
    </>
  );
}

// Utility function to convert UTC date to local datetime string for input
function formatDateForInput(dateString: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  // Get local date and time components
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

// Edit Time Entry Form Component
function EditTimeEntryForm({ 
  entry, 
  editForm, 
  setEditForm, 
  onSave, 
  onCancel 
}: {
  entry: TimeEntry;
  editForm: any;
  setEditForm: any;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="text-white">Start Time</Label>
          <Input
            type="datetime-local"
            value={formatDateForInput(editForm.startTime)}
            onChange={(e) => {
              // Convert local datetime back to ISO string for consistent storage
              const localDate = new Date(e.target.value);
              setEditForm((prev: any) => ({ ...prev, startTime: localDate.toISOString() }));
            }}
            className="bg-white/20 border-white/30 text-white"
          />
        </div>
        <div className="space-y-2">
          <Label className="text-white">End Time</Label>
          <Input
            type="datetime-local"
            value={formatDateForInput(editForm.endTime)}
            onChange={(e) => {
              // Convert local datetime back to ISO string for consistent storage
              const localDate = new Date(e.target.value);
              setEditForm((prev: any) => ({ ...prev, endTime: localDate.toISOString() }));
            }}
            className="bg-white/20 border-white/30 text-white"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-white">Notes</Label>
        <Textarea
          value={editForm.notes}
          onChange={(e) => setEditForm((prev: any) => ({ ...prev, notes: e.target.value }))}
          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
          rows={3}
        />
      </div>
      <div className="flex space-x-2">
        <Button onClick={onSave} size="sm" className="bg-green-600 hover:bg-green-700">
          <Save className="h-4 w-4 mr-2" />
          Save
        </Button>
        <Button onClick={onCancel} variant="outline" size="sm" className="bg-white/20 border-white/30 text-white">
          <X className="h-4 w-4 mr-2" />
          Cancel
        </Button>
      </div>
    </div>
  );
}
