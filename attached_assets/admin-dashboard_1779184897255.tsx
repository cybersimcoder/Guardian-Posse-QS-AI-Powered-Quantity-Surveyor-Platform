
'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { 
  Users, 
  Plus, 
  Trash2, 
  Edit3, 
  Download, 
  Calendar,
  Clock,
  BarChart3,
  FileText,
  UserPlus,
  Search,
  Filter,
  X,
  MessageSquare,
  AlertCircle,
  Bell,
  CheckSquare,
  Minus,
  KeyRound,
  DollarSign,
  Hash
} from 'lucide-react';
import { downloadCSV, buildCSVExportUrl, buildBulkCSVExportUrl, getDateRangeForFilter, generateCSVFilename } from '@/lib/csv-export';
import { useSmartToast } from '@/hooks/use-smart-toast';
import TimeEntryNotesDialog from '@/components/time-entry-notes-dialog';
import FlaggedEntriesCard from '@/components/flagged-entries-card';
import VersionUpdateBanner from '@/components/version-update-banner';

interface Employee {
  id: string;
  name: string;
  email: string;
  userId?: string;
  role?: string;
  timeEntries?: TimeEntry[];
}

interface AdminDashboardProps {
  onNotificationChange?: () => void;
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
  date: string;
  employee: Employee;
  project: Project;
  hasAdminNotes?: boolean;
  pendingAdminNotes?: number;
  pendingEmployeeReplies?: number;
}

export default function AdminDashboard({ onNotificationChange }: AdminDashboardProps = {}) {
  const { success, error } = useSmartToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Month and year options for specific date filtering
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i); // Current year + 4 previous years

  // Toggle active timers display
  const toggleActiveTimersDisplay = () => {
    setShowActiveTimersOnly(!showActiveTimersOnly);
  };
  
  // Employee management state
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [newEmployeeEmail, setNewEmployeeEmail] = useState('');
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);

  // Edit employee state
  const [editEmployeeOpen, setEditEmployeeOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [editEmployeeName, setEditEmployeeName] = useState('');
  const [editEmployeeEmail, setEditEmployeeEmail] = useState('');
  const [editEmployeeRole, setEditEmployeeRole] = useState<'employee' | 'admin'>('employee');
  
  // Password reset state
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [passwordResetEmployee, setPasswordResetEmployee] = useState<Employee | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordResetLoading, setPasswordResetLoading] = useState(false);
  
  // Filters
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'today' | 'week' | 'month' | '6months' | 'specific'>('week');
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth()); // 0-11
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [searchTerm, setSearchTerm] = useState('');
  const [projectNameFilter, setProjectNameFilter] = useState('');
  const [showActiveTimersOnly, setShowActiveTimersOnly] = useState(false);
  
  // Multi-select state for bulk export
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  
  // Project filtering and batch operations
  const [projectFilter, setProjectFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [batchOperationLoading, setBatchOperationLoading] = useState(false);
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(new Set());
  const [projectBulkSelectMode, setProjectBulkSelectMode] = useState(false);
  
  // Notes dialog state
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [selectedTimeEntryForNotes, setSelectedTimeEntryForNotes] = useState<string | null>(null);
  
  // Refresh notifications trigger
  const [notificationRefreshTrigger, setNotificationRefreshTrigger] = useState(0);
  
  // Payroll state
  const [payrollEntries, setPayrollEntries] = useState<any[]>([]);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [payrollDialogOpen, setPayrollDialogOpen] = useState(false);
  const [payrollEmployeeFilter, setPayrollEmployeeFilter] = useState<string>('all');
  const [payrollFormData, setPayrollFormData] = useState({
    employeeId: '',
    payrollPeriodStart: '',
    payrollPeriodEnd: '',
    paymentDate: '',
    amount: '',
    checkNumber: '',
    notes: ''
  });
  const [editingPayrollId, setEditingPayrollId] = useState<string | null>(null);
  const [payrollSubmitting, setPayrollSubmitting] = useState(false);
  const [lastCheckDate, setLastCheckDate] = useState<string | null>(null);

  // Debug state
  const [debugInfo, setDebugInfo] = useState<any>(null);

  useEffect(() => {
    loadData();
  }, []);

  // Refresh data when browser tab regains focus or visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        console.log('👁️ Admin tab became visible, refreshing data...');
        loadData();
      }
    };

    const handleFocus = () => {
      console.log('🔄 Admin window regained focus, refreshing data...');
      loadData();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Update current time every minute for active timer calculation
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // Update every minute

    return () => clearInterval(timer);
  }, []);

  // Clear selections when filters change to avoid confusion
  useEffect(() => {
    if (selectedEntryIds.size > 0) {
      clearAllSelections();
    }
  }, [selectedEmployeeFilter, dateFilter, selectedMonth, selectedYear, searchTerm, projectNameFilter, showActiveTimersOnly]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [employeesRes, projectsRes, entriesRes] = await Promise.all([
        fetch('/api/employees'),
        fetch('/api/projects'),
        fetch('/api/time-entries')
      ]);

      if (employeesRes.ok) {
        const employeesData = await employeesRes.json();
        // Map employee data to include role from user
        const employeesWithRole = employeesData.map((emp: any) => ({
          ...emp,
          role: emp.user?.role || 'employee'
        }));
        setEmployees(employeesWithRole);
      }

      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setProjects(projectsData);
      }

      if (entriesRes.ok) {
        const entriesData = await entriesRes.json();
        setTimeEntries(entriesData);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const addEmployee = async () => {
    if (!newEmployeeName.trim() || !newEmployeeEmail.trim()) {
      error("Missing Information", "Please enter both name and email");
      return;
    }

    try {
      // First create the user account
      const userResponse = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newEmployeeName,
          email: newEmployeeEmail,
          password: 'employee123', // Default password
          role: 'employee',
        }),
      });

      if (userResponse.ok) {
        await loadData(); // Reload data to get the new employee
        setNewEmployeeName('');
        setNewEmployeeEmail('');
        setAddEmployeeOpen(false);
        success("Employee Added", `${newEmployeeName} has been added successfully`);
      } else {
        const err = await userResponse.json();
        error("Add Failed", err.error || 'Failed to add employee');
      }
    } catch (err) {
      console.error('Error adding employee:', err);
      error("Add Failed", "Failed to add employee");
    }
  };

  const deleteEmployee = async (employeeId: string) => {
    try {
      const response = await fetch(`/api/employees/${employeeId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setEmployees(prev => prev.filter(emp => emp.id !== employeeId));
        setTimeEntries(prev => prev.filter(entry => entry.employeeId !== employeeId));
      }
    } catch (error) {
      console.error('Error deleting employee:', error);
    }
  };

  const toggleProjectCompletion = async (projectId: string, markCompleted: boolean) => {
    try {
      const url = `/api/projects/${projectId}/complete`;
      const method = markCompleted ? 'POST' : 'DELETE';
      
      const response = await fetch(url, { method });
      const result = await response.json();

      if (response.ok) {
        // Update local state
        setProjects(prev => prev.map(project => 
          project.id === projectId 
            ? { 
                ...project, 
                completed: markCompleted,
                completedAt: markCompleted ? new Date().toISOString() : undefined
              }
            : project
        ));

        // Show success message
        if (markCompleted) {
          success("Project Completed", `"${result.project.name}" marked as completed. ${result.affectedEntries} time entries will be hidden from employees.`);
        } else {
          success("Project Reopened", `"${result.project.name}" has been reopened and is now available to employees.`);
        }

        // Trigger notifications refresh in case this affects any notifications
        setNotificationRefreshTrigger(Date.now());
        onNotificationChange?.();
        
      } else {
        error("Action Failed", result.error || 'Failed to update project status');
      }
    } catch (err) {
      console.error('Error toggling project completion:', err);
      error("Action Failed", "Failed to update project status");
    }
  };

  const batchCompleteProjects = async (markCompleted: boolean) => {
    try {
      setBatchOperationLoading(true);
      const url = '/api/projects/batch-complete';
      const method = markCompleted ? 'POST' : 'DELETE';
      
      // Get filtered project IDs based on current filters
      const filteredProjects = getFilteredProjects().filter(p => 
        markCompleted ? !p.completed : p.completed
      );
      const projectIds = filteredProjects.map(p => p.id);
      
      if (projectIds.length === 0) {
        error("No Projects", "No projects match your filters");
        return;
      }
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectIds })
      });
      
      const result = await response.json();

      if (response.ok) {
        // Reload all data to get the updated states
        await loadData();

        // Show success message
        if (markCompleted) {
          success(
            "Batch Completion Successful", 
            `${result.completedCount} project(s) marked as completed. ${result.affectedEntries} time entries hidden from employees.`
          );
        } else {
          success(
            "Batch Reopen Successful", 
            `${result.reopenedCount} project(s) have been reopened.`
          );
        }

        // Clear the filters after successful batch operation
        setProjectFilter('');
        setEmployeeFilter('all');

        // Trigger notifications refresh
        setNotificationRefreshTrigger(Date.now());
        onNotificationChange?.();
        
      } else {
        error("Batch Operation Failed", result.error || 'Failed to update project status');
      }
    } catch (err) {
      console.error('Error in batch project operation:', err);
      error("Batch Operation Failed", "Failed to update project status");
    } finally {
      setBatchOperationLoading(false);
    }
  };

  // Project multi-select functions
  const toggleProjectSelection = (projectId: string) => {
    const newSelection = new Set(selectedProjectIds);
    if (newSelection.has(projectId)) {
      newSelection.delete(projectId);
    } else {
      newSelection.add(projectId);
    }
    setSelectedProjectIds(newSelection);
  };

  const selectAllVisibleProjects = () => {
    const visibleProjects = projects.filter(p => 
      projectFilter 
        ? p.name.toLowerCase().includes(projectFilter.toLowerCase())
        : true
    );
    setSelectedProjectIds(new Set(visibleProjects.map(p => p.id)));
  };

  const clearProjectSelection = () => {
    setSelectedProjectIds(new Set());
  };

  const bulkCompleteSelectedProjects = async (markCompleted: boolean) => {
    try {
      setBatchOperationLoading(true);
      
      const projectIds = Array.from(selectedProjectIds);
      let successCount = 0;
      let failCount = 0;

      // Process each project
      for (const projectId of projectIds) {
        try {
          const response = await fetch(`/api/projects/${projectId}/complete`, {
            method: markCompleted ? 'POST' : 'DELETE',
            headers: { 'Content-Type': 'application/json' }
          });

          if (response.ok) {
            successCount++;
          } else {
            failCount++;
          }
        } catch (err) {
          failCount++;
        }
      }

      // Reload all data
      await loadData();

      // Show result
      if (successCount > 0) {
        const action = markCompleted ? 'completed' : 'reopened';
        success(
          `Bulk ${markCompleted ? 'Completion' : 'Reopen'} Successful`,
          `${successCount} project(s) ${action}${failCount > 0 ? `. ${failCount} failed.` : '.'}`
        );
      } else {
        error("Bulk Operation Failed", "Failed to update any projects");
      }

      // Clear selection and exit bulk mode
      clearProjectSelection();
      setProjectBulkSelectMode(false);

      // Trigger notifications refresh
      setNotificationRefreshTrigger(Date.now());
      onNotificationChange?.();

    } catch (err) {
      console.error('Error in bulk project operation:', err);
      error("Bulk Operation Failed", "Failed to update project status");
    } finally {
      setBatchOperationLoading(false);
    }
  };

  const openEditEmployee = (employee: Employee) => {
    setEditingEmployee(employee);
    setEditEmployeeName(employee.name);
    setEditEmployeeEmail(employee.email);
    setEditEmployeeRole((employee.role || 'employee') as 'employee' | 'admin');
    setEditEmployeeOpen(true);
  };

  const updateEmployeeRole = async () => {
    if (!editingEmployee) return;

    try {
      console.log(`🔄 Updating role for ${editingEmployee.name} to: ${editEmployeeRole}`);

      const response = await fetch(`/api/employees/${editingEmployee.id}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: editEmployeeRole
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log('✅ Role update result:', result);
        
        // Update local state
        setEmployees(prev => prev.map(emp => 
          emp.id === editingEmployee.id 
            ? { ...emp, role: editEmployeeRole }
            : emp
        ));

        setEditEmployeeOpen(false);
        setEditingEmployee(null);
        success("Role Updated", `Successfully updated ${editingEmployee.name} role to ${editEmployeeRole}`);
      } else {
        const err = await response.json();
        console.error('❌ Role update failed:', err);
        error("Update Failed", `Failed to update role: ${err.error}`);
      }
    } catch (err) {
      console.error('Error updating employee role:', err);
      error("Network Error", "Network error while updating role");
    }
  };

  // Password reset functions
  const openPasswordReset = (employee: Employee) => {
    setPasswordResetEmployee(employee);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordResetOpen(true);
  };

  const resetPassword = async () => {
    if (!passwordResetEmployee) return;
    
    if (newPassword.length < 6) {
      error("Invalid Password", "Password must be at least 6 characters");
      return;
    }
    
    if (newPassword !== confirmPassword) {
      error("Passwords Don't Match", "Please make sure both passwords match");
      return;
    }

    setPasswordResetLoading(true);
    try {
      const response = await fetch(`/api/employees/${passwordResetEmployee.id}/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword })
      });

      const data = await response.json();

      if (response.ok) {
        success("Password Reset", `Password has been reset for ${passwordResetEmployee.name}`);
        setPasswordResetOpen(false);
        setPasswordResetEmployee(null);
        setNewPassword('');
        setConfirmPassword('');
      } else {
        error("Reset Failed", data.error || "Failed to reset password");
      }
    } catch (err) {
      console.error('Error resetting password:', err);
      error("Network Error", "Network error while resetting password");
    } finally {
      setPasswordResetLoading(false);
    }
  };

  // Payroll functions
  const loadPayrollEntries = async (empFilter?: string) => {
    setPayrollLoading(true);
    try {
      const filterParam = empFilter || payrollEmployeeFilter;
      const url = filterParam && filterParam !== 'all'
        ? `/api/payroll?employeeId=${filterParam}`
        : '/api/payroll';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setPayrollEntries(data);
      }
    } catch (err) {
      console.error('Error loading payroll:', err);
    } finally {
      setPayrollLoading(false);
    }
  };

  const fetchLastCheckDate = async (employeeId: string) => {
    try {
      const response = await fetch(`/api/payroll?employeeId=${employeeId}`);
      if (response.ok) {
        const data = await response.json();
        if (data.length > 0) {
          const lastEntry = data[0];
          // Parse as UTC date parts to avoid timezone shift
          const date = new Date(lastEntry.paymentDate);
          const month = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
          const day = date.getUTCDate();
          const year = date.getUTCFullYear();
          setLastCheckDate(`${month} ${day}, ${year}`);
        } else {
          setLastCheckDate(null);
        }
      }
    } catch (error) {
      console.error('Error fetching last check date:', error);
      setLastCheckDate(null);
    }
  };

  const openPayrollForm = (entry?: any) => {
    if (entry) {
      setEditingPayrollId(entry.id);
      setPayrollFormData({
        employeeId: entry.employeeId,
        payrollPeriodStart: new Date(entry.payrollPeriodStart).toISOString().split('T')[0],
        payrollPeriodEnd: new Date(entry.payrollPeriodEnd).toISOString().split('T')[0],
        paymentDate: new Date(entry.paymentDate).toISOString().split('T')[0],
        amount: entry.amount.toString(),
        checkNumber: entry.checkNumber,
        notes: entry.notes || ''
      });
      fetchLastCheckDate(entry.employeeId);
    } else {
      setEditingPayrollId(null);
      const preselectedEmployee = payrollEmployeeFilter !== 'all' ? payrollEmployeeFilter : '';
      setPayrollFormData({
        employeeId: preselectedEmployee,
        payrollPeriodStart: '',
        payrollPeriodEnd: '',
        paymentDate: '',
        amount: '',
        checkNumber: '',
        notes: ''
      });
      if (preselectedEmployee) {
        fetchLastCheckDate(preselectedEmployee);
      } else {
        setLastCheckDate(null);
      }
    }
    setPayrollDialogOpen(true);
  };

  const submitPayrollEntry = async () => {
    if (!payrollFormData.employeeId || !payrollFormData.payrollPeriodStart || !payrollFormData.payrollPeriodEnd || !payrollFormData.paymentDate || !payrollFormData.amount || !payrollFormData.checkNumber) {
      error("Missing Fields", "Please fill in all required fields");
      return;
    }

    const amountNum = parseFloat(payrollFormData.amount);
    if (isNaN(amountNum) || amountNum < 0) {
      error("Invalid Amount", "Please enter a valid positive amount");
      return;
    }

    setPayrollSubmitting(true);
    try {
      const payload = {
        employeeId: payrollFormData.employeeId,
        payrollPeriodStart: payrollFormData.payrollPeriodStart,
        payrollPeriodEnd: payrollFormData.payrollPeriodEnd,
        paymentDate: payrollFormData.paymentDate,
        amount: amountNum,
        checkNumber: payrollFormData.checkNumber.trim(),
        notes: payrollFormData.notes.trim() || null
      };

      let response;
      if (editingPayrollId) {
        response = await fetch(`/api/payroll/${editingPayrollId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        response = await fetch('/api/payroll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      if (response.ok) {
        success(editingPayrollId ? "Entry Updated" : "Entry Added", 
          editingPayrollId ? "Payroll entry updated successfully" : "Payroll entry added successfully");
        setPayrollDialogOpen(false);
        loadPayrollEntries();
      } else {
        const data = await response.json();
        error("Error", data.error || "Failed to save payroll entry");
      }
    } catch (err) {
      console.error('Error saving payroll:', err);
      error("Network Error", "Failed to save payroll entry");
    } finally {
      setPayrollSubmitting(false);
    }
  };

  const deletePayrollEntry = async (id: string) => {
    try {
      const response = await fetch(`/api/payroll/${id}`, { method: 'DELETE' });
      if (response.ok) {
        success("Deleted", "Payroll entry deleted");
        setPayrollEntries(prev => prev.filter(e => e.id !== id));
      } else {
        error("Error", "Failed to delete payroll entry");
      }
    } catch (err) {
      error("Network Error", "Failed to delete payroll entry");
    }
  };

  const exportPayrollCSV = (employeeId?: string) => {
    const filterParam = employeeId || payrollEmployeeFilter;
    const url = filterParam && filterParam !== 'all'
      ? `/api/payroll/export?employeeId=${filterParam}`
      : '/api/payroll/export';
    
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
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

  const debugNotifications = async () => {
    try {
      const [notificationsRes, debugRes] = await Promise.all([
        fetch(`/api/notifications?t=${Date.now()}`),
        fetch(`/api/debug-notes?t=${Date.now()}`)
      ]);
      
      const notificationsData = await notificationsRes.json();
      const debugData = await debugRes.json();
      
      setDebugInfo({
        notifications: notificationsData,
        debug: debugData,
        timestamp: new Date().toISOString()
      });
      
      console.log('🔍 Debug - Notifications API:', notificationsData);
      console.log('🔍 Debug - Database state:', debugData);
      
      success("Debug Complete", `Pending: ${notificationsData.pendingReplies || 0}, DB REPLIED: ${debugData.statusCounts?.REPLIED || 0}`);
    } catch (err) {
      console.error('Debug error:', err);
      error("Debug Failed", "Failed to fetch debug info");
    }
  };

  const clearAllNotifications = async () => {
    try {
      // Mark all REPLIED employee replies as RESOLVED
      const response = await fetch('/api/admin/clear-notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (response.ok) {
        const result = await response.json();
        success("Notifications Cleared", `Cleared ${result.cleared} notifications`);
        
        // Trigger full refresh
        setNotificationRefreshTrigger(Date.now());
        onNotificationChange?.();
        loadData();
      } else {
        error("Clear Failed", "Failed to clear notifications");
      }
    } catch (err) {
      console.error('Clear notifications error:', err);
      error("Clear Failed", "Failed to clear notifications");
    }
  };

  const deleteTimeEntry = async (entryId: string) => {
    try {
      const response = await fetch(`/api/time-entries/${entryId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setTimeEntries(prev => prev.filter(entry => entry.id !== entryId));
      }
    } catch (error) {
      console.error('Error deleting time entry:', error);
    }
  };

  const exportCSV = async (employeeId?: string, dateRange?: string) => {
    try {
      console.log('🚀 ADMIN CSV export started');
      console.log('Employee ID:', employeeId);
      console.log('Date Range:', dateRange);
      console.log('Current Date Filter:', dateFilter);
      

      
      const effectiveDateFilter = (dateRange || dateFilter) as 'today' | 'week' | 'month' | '6months' | 'specific';
      console.log('Effective Date Filter:', effectiveDateFilter);
      
      // Get the date range based on filter and optional month/year
      const { startDate, endDate } = effectiveDateFilter === 'specific' 
        ? getDateRangeForFilter(effectiveDateFilter, selectedMonth, selectedYear)
        : getDateRangeForFilter(effectiveDateFilter);
      
      const url = buildCSVExportUrl(employeeId, startDate, endDate);
      
      console.log('Export URL:', url);
      
      const employeeName = employeeId 
        ? employees.find(e => e.id === employeeId)?.name
        : undefined;
      
      // Generate filename with month/year info if specific month selected
      const filterLabel = effectiveDateFilter === 'specific' 
        ? `${monthNames[selectedMonth]}-${selectedYear}` 
        : effectiveDateFilter;
      const filename = generateCSVFilename(employeeName, filterLabel);
      
      console.log('Filename:', filename);

      await downloadCSV(
        url,
        filename,
        () => {
          console.log('Admin CSV export completed successfully');
          success("Export Complete", "Admin CSV export completed successfully!");
        },
        (err) => {
          console.error('Admin CSV export failed:', err);
          error("Export Failed", `Admin export failed: ${err}`);
        }
      );
    } catch (err) {
      console.error('Error in admin exportCSV:', err);
      error("Export Error", `Admin export error: ${err}`);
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
    const selectableEntries = filteredTimeEntries.filter(entry => !entry.isActive);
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
      console.log('🚀 Admin bulk CSV export started for', selectedEntryIds.size, 'entries');
      
      const selectedIdsArray = Array.from(selectedEntryIds);
      const url = buildBulkCSVExportUrl(selectedIdsArray);
      
      console.log('Admin Bulk Export URL:', url);
      
      const filename = generateCSVFilename('admin-selected', 'selected', 'admin-selected-time-entries');
      
      console.log('Admin Bulk Export Filename:', filename);
      
      await downloadCSV(
        url,
        filename,
        () => {
          console.log('Admin bulk CSV export completed successfully');
          success("Bulk Export Complete", `Successfully exported ${selectedEntryIds.size} time entries!`);
          // Clear selections after successful export
          clearAllSelections();
          setBulkSelectMode(false);
        },
        (err) => {
          console.error('Admin bulk CSV export failed:', err);
          error("Bulk Export Failed", `Export failed: ${err}`);
        }
      );
    } catch (err) {
      console.error('Error in admin exportSelectedEntries:', err);
      error("Bulk Export Error", `Export error: ${err}`);
    }
  };

  const formatDuration = (minutes: number | undefined) => {
    if (!minutes) return '0m';
    return `${minutes}m`;
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // Filter projects based on project name and employee
  const getFilteredProjects = () => {
    return projects.filter(p => {
      // Filter by project name
      const matchesProjectFilter = projectFilter 
        ? p.name.toLowerCase().includes(projectFilter.toLowerCase())
        : true;
      
      // Filter by employee - check if the employee has any time entries for this project
      const matchesEmployeeFilter = employeeFilter === 'all'
        ? true
        : timeEntries.some(e => e.projectId === p.id && e.employeeId === employeeFilter);
      
      return matchesProjectFilter && matchesEmployeeFilter;
    });
  };

  const formatDate = (dateString: string) => {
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

  // Calculate duration for active timers
  const calculateActiveTimerDuration = (entry: TimeEntry): number => {
    if (!entry.isActive || !entry.startTime) {
      return entry.duration || 0;
    }
    
    const startTime = new Date(entry.startTime);
    const duration = Math.floor((currentTime.getTime() - startTime.getTime()) / (1000 * 60));
    return Math.max(0, duration); // Ensure we never return negative time
  };

  // Filter time entries based on selected filters
  const filteredTimeEntries = timeEntries.filter(entry => {
    // Active timers only filter
    if (showActiveTimersOnly) {
      if (!entry.isActive) return false;
    }
    
    // Employee filter
    if (selectedEmployeeFilter !== 'all' && entry.employeeId !== selectedEmployeeFilter) {
      return false;
    }
    
    // Date filter - Use UTC methods to avoid timezone conversion
    const entryDate = new Date(entry.date);
    const today = new Date();
    
    if (dateFilter === 'today') {
      // Compare using UTC date components to avoid timezone issues
      const entryDateUTC = new Date(entryDate.getUTCFullYear(), entryDate.getUTCMonth(), entryDate.getUTCDate());
      const todayUTC = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (entryDateUTC.getTime() !== todayUTC.getTime()) return false;
    } else if (dateFilter === 'week') {
      const weekAgo = new Date();
      weekAgo.setDate(today.getDate() - 7);
      if (entryDate < weekAgo) return false;
    } else if (dateFilter === 'month') {
      const monthAgo = new Date();
      monthAgo.setMonth(today.getMonth() - 1);
      if (entryDate < monthAgo) return false;
    } else if (dateFilter === '6months') {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(today.getMonth() - 6);
      if (entryDate < sixMonthsAgo) return false;
    } else if (dateFilter === 'specific') {
      // Filter by specific month and year
      const entryMonth = entryDate.getMonth();
      const entryYear = entryDate.getFullYear();
      if (entryMonth !== selectedMonth || entryYear !== selectedYear) return false;
    }
    
    // Project name filter
    if (projectNameFilter.trim()) {
      const projectName = entry.project.name.toLowerCase();
      const filterText = projectNameFilter.toLowerCase().trim();
      if (!projectName.includes(filterText)) return false;
    }
    
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      if (!entry.project.name.toLowerCase().includes(searchLower) &&
          !entry.employee.name.toLowerCase().includes(searchLower) &&
          !(entry.notes && entry.notes.toLowerCase().includes(searchLower))) {
        return false;
      }
    }
    
    return true;
  });

  // Calculate stats
  const totalEntries = filteredTimeEntries.filter(e => !e.isActive).length;
  const totalTime = filteredTimeEntries.reduce((sum, entry) => sum + (entry.duration || 0), 0);
  const activeTimers = timeEntries.filter(e => e.isActive).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <BarChart3 className="h-8 w-8 animate-spin text-white mx-auto mb-4" />
          <p className="text-white">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <VersionUpdateBanner />
      <div className="space-y-6">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="charcoal-gradient">
          <CardContent className="p-4 text-center">
            <Users className="h-6 w-6 text-purple-300 mx-auto mb-2" />
            <p className="text-purple-200 text-sm">Total Employees</p>
            <p className="text-white text-2xl font-bold">{employees.length}</p>
          </CardContent>
        </Card>
        
        <Card className="charcoal-gradient">
          <CardContent className="p-4 text-center">
            <FileText className="h-6 w-6 text-purple-300 mx-auto mb-2" />
            <p className="text-purple-200 text-sm">Total Entries</p>
            <p className="text-white text-2xl font-bold">{totalEntries}</p>
          </CardContent>
        </Card>
        
        <Card className="charcoal-gradient">
          <CardContent className="p-4 text-center">
            <Clock className="h-6 w-6 text-purple-300 mx-auto mb-2" />
            <p className="text-purple-200 text-sm">Total Time</p>
            <p className="text-white text-2xl font-bold">{formatDuration(totalTime)}</p>
          </CardContent>
        </Card>
        
        <Card 
          className={`charcoal-gradient cursor-pointer transition-all duration-200 ${
            showActiveTimersOnly 
              ? 'ring-2 ring-green-400 bg-green-500/20 border-green-400/30' 
              : 'hover:bg-white/10 hover:border-green-400/20'
          }`}
          onClick={toggleActiveTimersDisplay}
        >
          <CardContent className="p-4 text-center">
            <div className="flex justify-center mb-2">
              <div className="w-6 h-6 relative">
                <div className={`absolute inset-0 rounded-full ${
                  showActiveTimersOnly 
                    ? 'bg-green-400 animate-pulse' 
                    : 'bg-green-400 animate-pulse'
                }`}></div>
              </div>
            </div>
            <p className={`text-sm ${
              showActiveTimersOnly 
                ? 'text-green-200' 
                : 'text-purple-200'
            }`}>
              Active Timers {showActiveTimersOnly ? '(Filtered)' : ''}
            </p>
            <p className="text-white text-2xl font-bold">{activeTimers}</p>
            <p className={`text-xs mt-2 ${
              showActiveTimersOnly 
                ? 'text-green-300' 
                : 'text-purple-300'
            }`}>
              {showActiveTimersOnly ? 'Click to show all entries' : 'Click to show only active timers'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Flagged Entries for Admin Review */}
      <FlaggedEntriesCard 
        userRole="admin"
        onOpenNotes={openNotesDialog}
        refreshTrigger={notificationRefreshTrigger}
      />

      {/* Debug Info Panel */}
      {debugInfo && (
        <Card className="charcoal-gradient border-blue-400/30">
          <CardHeader>
            <CardTitle className="text-blue-300 text-sm">Debug Information</CardTitle>
            <Button
              onClick={() => setDebugInfo(null)}
              variant="ghost"
              size="sm"
              className="absolute top-2 right-2 text-blue-300 hover:text-blue-100"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-xs">
              <div className="bg-white/5 p-2 rounded">
                <strong className="text-blue-200">Notifications API Response:</strong>
                <pre className="text-blue-100 mt-1 overflow-auto">{JSON.stringify(debugInfo.notifications, null, 2)}</pre>
              </div>
              <div className="bg-white/5 p-2 rounded">
                <strong className="text-blue-200">Database State:</strong>
                <pre className="text-blue-100 mt-1 overflow-auto">{JSON.stringify(debugInfo.debug?.statusCounts, null, 2)}</pre>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Admin Panel */}
      <Tabs defaultValue="entries" className="space-y-4">
        <TabsList className="bg-white/20 border-white/30">
          <TabsTrigger value="entries" className="text-purple-100 data-[state=active]:bg-white data-[state=active]:text-purple-700 hover:text-white">
            Time Entries
          </TabsTrigger>
          <TabsTrigger value="employees" className="text-purple-100 data-[state=active]:bg-white data-[state=active]:text-purple-700 hover:text-white">
            Employee Management
          </TabsTrigger>
          <TabsTrigger value="projects" className="text-purple-100 data-[state=active]:bg-white data-[state=active]:text-purple-700 hover:text-white">
            Project Management
          </TabsTrigger>
          <TabsTrigger value="reports" className="text-purple-100 data-[state=active]:bg-white data-[state=active]:text-purple-700 hover:text-white">
            Reports & Export
          </TabsTrigger>
          <TabsTrigger 
            value="payroll" 
            className="text-purple-100 data-[state=active]:bg-white data-[state=active]:text-purple-700 hover:text-white"
            onClick={() => { if (payrollEntries.length === 0) loadPayrollEntries(); }}
          >
            Payroll
          </TabsTrigger>
        </TabsList>

        {/* Time Entries Tab */}
        <TabsContent value="entries">
          <Card className="charcoal-gradient">
            <CardHeader>
              <CardTitle className="text-white flex items-center justify-between">
                <span className="flex items-center">
                  <Clock className="h-5 w-5 mr-2" />
                  Time Entries Management
                </span>
                <div className="flex items-center space-x-2">
                  <Button
                    onClick={debugNotifications}
                    variant="outline"
                    size="sm"
                    className="bg-blue-500/20 border-blue-400/30 text-blue-200 hover:bg-blue-400/30 mr-2"
                  >
                    Debug
                  </Button>
                  <Button
                    onClick={() => {
                      setNotificationRefreshTrigger(Date.now());
                      onNotificationChange?.();
                      success("Force Refresh", "Notifications force refreshed!");
                    }}
                    variant="outline"
                    size="sm"
                    className="bg-green-500/20 border-green-400/30 text-green-200 hover:bg-green-400/30 mr-2"
                  >
                    Force Refresh
                  </Button>
                  <Button
                    onClick={clearAllNotifications}
                    variant="outline"
                    size="sm"
                    className="bg-red-500/20 border-red-400/30 text-red-200 hover:bg-red-400/30 mr-2"
                  >
                    Clear All
                  </Button>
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
                        disabled={filteredTimeEntries.filter(e => !e.isActive).length === 0}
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
                    <Button
                      onClick={() => {
                        console.log('🔴 ADMIN EXPORT BUTTON CLICKED!');
                        exportCSV();
                      }}
                      variant="outline"
                      size="sm"
                      className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Export All
                    </Button>
                  )}
                </div>
              </CardTitle>
              <CardDescription className="text-purple-200">
                View, edit, and manage all employee time entries
              </CardDescription>
              
              {/* Active Timers Filter Status */}
              {showActiveTimersOnly && (
                <div className="mt-4 bg-green-500/20 border border-green-400/30 rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-3 h-3 bg-green-400 rounded-full mr-2 animate-pulse"></div>
                      <span className="text-green-200 font-medium">Showing Active Timers Only</span>
                    </div>
                    <Button
                      onClick={() => setShowActiveTimersOnly(false)}
                      variant="ghost"
                      size="sm"
                      className="text-green-300 hover:text-green-100 hover:bg-green-500/20 h-auto p-1"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-green-300 text-sm mt-1">
                    Displaying {filteredTimeEntries.length} active timer(s). Click the Active Timers card above to show all entries.
                  </p>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filters */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-white/5 rounded-lg">
                <div className="space-y-2">
                  <Label className="text-white">Employee</Label>
                  <Select value={selectedEmployeeFilter} onValueChange={setSelectedEmployeeFilter}>
                    <SelectTrigger className="bg-white/20 border-white/30 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Employees</SelectItem>
                      {employees.map(employee => (
                        <SelectItem key={employee.id} value={employee.id}>
                          {employee.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-white">Time Period</Label>
                  <Select value={dateFilter} onValueChange={(value: 'today' | 'week' | 'month' | '6months' | 'specific') => setDateFilter(value)}>
                    <SelectTrigger className="bg-white/20 border-white/30 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="today">Today</SelectItem>
                      <SelectItem value="week">This Week</SelectItem>
                      <SelectItem value="month">This Month</SelectItem>
                      <SelectItem value="6months">Last 6 Months</SelectItem>
                      <SelectItem value="specific">Specific Month</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {dateFilter === 'specific' && (
                  <>
                    <div className="space-y-2">
                      <Label className="text-white">Month</Label>
                      <Select value={selectedMonth.toString()} onValueChange={(value) => setSelectedMonth(parseInt(value))}>
                        <SelectTrigger className="bg-white/20 border-white/30 text-white">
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
                    </div>
                    
                    <div className="space-y-2">
                      <Label className="text-white">Year</Label>
                      <Select value={selectedYear.toString()} onValueChange={(value) => setSelectedYear(parseInt(value))}>
                        <SelectTrigger className="bg-white/20 border-white/30 text-white">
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
                
                <div className="space-y-2">
                  <Label className="text-white">Search</Label>
                  <Input
                    placeholder="Search projects, employees, notes..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label className="text-white">Project Filter</Label>
                  <div className="relative">
                    <Input
                      placeholder="Filter by project name..."
                      value={projectNameFilter}
                      onChange={(e) => setProjectNameFilter(e.target.value)}
                      className="bg-white/20 border-white/30 text-white placeholder:text-purple-200 pr-8"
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
                </div>
                
                <div className="flex items-end">
                  <Button
                    onClick={() => {
                      setSelectedEmployeeFilter('all');
                      setDateFilter('week');
                      setSelectedMonth(new Date().getMonth());
                      setSelectedYear(new Date().getFullYear());
                      setSearchTerm('');
                      setProjectNameFilter('');
                    }}
                    variant="outline"
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                  >
                    <Filter className="h-4 w-4 mr-2" />
                    Clear
                  </Button>
                </div>
              </div>

              {/* Time Entries List */}
              <div className="space-y-3">
                {filteredTimeEntries.length === 0 ? (
                  <div className="text-center py-8 text-purple-200">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No time entries found matching your filters</p>
                  </div>
                ) : (
                  filteredTimeEntries.map(entry => (
                    <div 
                      key={entry.id} 
                      className={`bg-white/5 rounded-lg p-4 border ${
                        entry.isActive ? 'border-green-400/30 bg-green-500/10' : 'border-white/10'
                      }`}
                    >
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
                          
                          <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center space-x-2 flex-wrap">
                              <h4 className="text-white font-medium">{entry.project.name}</h4>
                              {entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 && (
                                <Badge className="bg-blue-500 text-white text-xs flex items-center gap-1 animate-pulse">
                                  <Bell className="h-3 w-3" />
                                  {entry.pendingEmployeeReplies} Reply{entry.pendingEmployeeReplies > 1 ? 'ies' : ''}
                                </Badge>
                              )}
                              {entry.hasAdminNotes && entry.pendingEmployeeReplies === 0 && (
                                <Badge variant="outline" className="text-blue-300 border-blue-300 text-xs">
                                  <MessageSquare className="h-3 w-3 mr-1" />
                                  Has Notes
                                </Badge>
                              )}
                            </div>
                            <p className="text-purple-200 text-sm">{entry.employee.name}</p>
                          </div>
                          <div className="text-purple-200 text-sm">
                            <p>{formatDate(entry.date)}</p>
                            <p>{formatTime(entry.startTime)} - {entry.endTime ? formatTime(entry.endTime) : 'Running...'}</p>
                          </div>
                          <div className="text-purple-200 text-sm">
                            <p>Duration: {formatDuration(calculateActiveTimerDuration(entry))}</p>
                            {entry.isActive && (
                              <Badge variant="secondary" className="bg-green-500/20 text-green-300 mt-1">
                                Active
                              </Badge>
                            )}
                          </div>
                          <div className="text-purple-200 text-sm min-w-0">
                            {entry.notes && (
                              <div className="max-w-xs">
                                <p className="italic break-words text-xs">
                                  "{entry.notes.length > 80 ? `${entry.notes.substring(0, 80)}...` : entry.notes}"
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openNotesDialog(entry.id)}
                            className="text-purple-200 hover:text-white hover:bg-white/20 relative"
                            title={entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 ? "Review employee replies" : "Add note or question"}
                          >
                            <MessageSquare className="h-4 w-4" />
                            {entry.pendingEmployeeReplies && entry.pendingEmployeeReplies > 0 && (
                              <span className="absolute -top-1 -right-1 bg-blue-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                                {entry.pendingEmployeeReplies}
                              </span>
                            )}
                            {entry.hasAdminNotes && (!entry.pendingEmployeeReplies || entry.pendingEmployeeReplies === 0) && (
                              <span className="absolute -top-1 -right-1 bg-gray-500 text-white text-xs rounded-full h-4 w-4 flex items-center justify-center">
                                •
                              </span>
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-purple-200 hover:text-white hover:bg-white/20"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-300 hover:text-red-100 hover:bg-red-500/20"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="charcoal-gradient">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Delete Time Entry</AlertDialogTitle>
                                <AlertDialogDescription className="text-purple-200">
                                  Are you sure you want to delete this time entry? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => deleteTimeEntry(entry.id)}
                                  className="bg-red-600 hover:bg-red-700"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Employee Management Tab */}
        <TabsContent value="employees">
          <Card className="charcoal-gradient">
            <CardHeader>
              <CardTitle className="text-white flex items-center justify-between">
                <span className="flex items-center">
                  <Users className="h-5 w-5 mr-2" />
                  Employee Management
                </span>
                <Dialog open={addEmployeeOpen} onOpenChange={setAddEmployeeOpen}>
                  <DialogTrigger asChild>
                    <Button className="bg-green-600 hover:bg-green-700">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Add Employee
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="charcoal-gradient">
                    <DialogHeader>
                      <DialogTitle className="text-white">Add New Employee</DialogTitle>
                      <DialogDescription className="text-purple-200">
                        Add a new employee to the time tracking system
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label className="text-white">Full Name</Label>
                        <Input
                          placeholder="Enter employee name"
                          value={newEmployeeName}
                          onChange={(e) => setNewEmployeeName(e.target.value)}
                          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-white">Email Address</Label>
                        <Input
                          type="email"
                          placeholder="Enter employee email"
                          value={newEmployeeEmail}
                          onChange={(e) => setNewEmployeeEmail(e.target.value)}
                          className="bg-white/20 border-white/30 text-white placeholder:text-purple-200"
                        />
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button 
                          variant="outline"
                          onClick={() => setAddEmployeeOpen(false)}
                          className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                        >
                          Cancel
                        </Button>
                        <Button onClick={addEmployee} className="bg-green-600 hover:bg-green-700">
                          Add Employee
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardTitle>
              <CardDescription className="text-purple-200">
                Manage employees and their access to the system
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {employees.map(employee => (
                  <div key={employee.id} className="bg-white/5 rounded-lg p-4 border border-white/10">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2">
                          <h4 className="text-white font-medium">{employee.name}</h4>
                          <Badge 
                            className={`${
                              employee.role === 'admin' 
                                ? 'bg-yellow-600 text-yellow-100' 
                                : 'bg-blue-600 text-blue-100'
                            } text-xs`}
                          >
                            {employee.role === 'admin' ? 'Admin' : 'Employee'}
                          </Badge>
                        </div>
                        <p className="text-purple-200 text-sm">{employee.email}</p>
                        <div className="flex items-center space-x-4 mt-2">
                          <span className="text-purple-200 text-xs">
                            Total Entries: {timeEntries.filter(e => e.employeeId === employee.id && !e.isActive).length}
                          </span>
                          <span className="text-purple-200 text-xs">
                            Total Time: {formatDuration(
                              timeEntries
                                .filter(e => e.employeeId === employee.id)
                                .reduce((sum, e) => sum + (e.duration || 0), 0)
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Button
                          onClick={() => {
                            console.log('🔴 ADMIN EMPLOYEE EXPORT CLICKED!', employee.id);
                            exportCSV(employee.id);
                          }}
                          variant="outline"
                          size="sm"
                          className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Export
                        </Button>
                        <Button
                          onClick={() => openEditEmployee(employee)}
                          variant="outline"
                          size="sm"
                          className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                          title="Edit Employee"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button
                          onClick={() => openPasswordReset(employee)}
                          variant="outline"
                          size="sm"
                          className="bg-yellow-600/20 border-yellow-500/30 text-yellow-300 hover:bg-yellow-600/30"
                          title="Reset Password"
                        >
                          <KeyRound className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-red-300 text-red-300 hover:bg-red-500/20"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="charcoal-gradient">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-white">Delete Employee</AlertDialogTitle>
                              <AlertDialogDescription className="text-purple-200">
                                Are you sure you want to delete {employee.name}? This will also delete all their time entries.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                Cancel
                              </AlertDialogCancel>
                              <AlertDialogAction 
                                onClick={() => deleteEmployee(employee.id)}
                                className="bg-red-600 hover:bg-red-700"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Projects Management Tab */}
        <TabsContent value="projects">
          <Card className="charcoal-gradient">
            <CardHeader>
              <CardTitle className="text-white flex items-center justify-between">
                <span className="flex items-center">
                  <FileText className="h-5 w-5 mr-2" />
                  Project Management
                </span>
                <div className="flex items-center space-x-3">
                  {projectBulkSelectMode && selectedProjectIds.size > 0 && (
                    <span className="text-sm text-purple-200">
                      {selectedProjectIds.size} selected
                    </span>
                  )}
                  <Button
                    onClick={() => {
                      setProjectBulkSelectMode(!projectBulkSelectMode);
                      if (projectBulkSelectMode) {
                        clearProjectSelection();
                      }
                    }}
                    variant="outline"
                    size="sm"
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                  >
                    {projectBulkSelectMode ? 'Exit Multi-Select' : 'Multi-Select'}
                  </Button>
                  <div className="text-sm text-purple-200">
                    {projects.filter(p => 
                      projectFilter 
                        ? p.name.toLowerCase().includes(projectFilter.toLowerCase())
                        : true
                    ).length} of {projects.length} projects shown
                  </div>
                </div>
              </CardTitle>
              <CardDescription className="text-purple-200">
                Manage project status and completion. Completed projects are hidden from employee time tracking.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              
              {/* Multi-Select Bulk Actions */}
              {projectBulkSelectMode && (
                <div className="border border-purple-400/30 rounded-lg p-4 bg-purple-500/10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Button
                        onClick={selectAllVisibleProjects}
                        variant="outline"
                        size="sm"
                        className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                      >
                        Select All Visible
                      </Button>
                      {selectedProjectIds.size > 0 && (
                        <Button
                          onClick={clearProjectSelection}
                          variant="outline"
                          size="sm"
                          className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                        >
                          <X className="h-4 w-4 mr-1" />
                          Clear Selection
                        </Button>
                      )}
                    </div>
                    
                    {selectedProjectIds.size > 0 && (
                      <div className="flex space-x-2">
                        {/* Show Mark Complete if any selected projects are active */}
                        {projects.filter(p => selectedProjectIds.has(p.id) && !p.completed).length > 0 && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={batchOperationLoading}
                                variant="outline"
                                size="sm"
                                className="border-orange-300 text-orange-300 hover:bg-orange-500/20"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Mark Selected Complete ({projects.filter(p => selectedProjectIds.has(p.id) && !p.completed).length})
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="charcoal-gradient">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Mark Selected Projects as Completed</AlertDialogTitle>
                                <AlertDialogDescription className="text-purple-200">
                                  Are you sure you want to mark {projects.filter(p => selectedProjectIds.has(p.id) && !p.completed).length} selected project(s) as completed?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => bulkCompleteSelectedProjects(true)}
                                  className="bg-orange-600 hover:bg-orange-700"
                                  disabled={batchOperationLoading}
                                >
                                  {batchOperationLoading ? 'Processing...' : 'Mark Complete'}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                        
                        {/* Show Reopen if any selected projects are completed */}
                        {projects.filter(p => selectedProjectIds.has(p.id) && p.completed).length > 0 && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={batchOperationLoading}
                                variant="outline"
                                size="sm"
                                className="border-green-300 text-green-300 hover:bg-green-500/20"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Reopen Selected ({projects.filter(p => selectedProjectIds.has(p.id) && p.completed).length})
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="charcoal-gradient">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Reopen Selected Projects</AlertDialogTitle>
                                <AlertDialogDescription className="text-purple-200">
                                  Are you sure you want to reopen {projects.filter(p => selectedProjectIds.has(p.id) && p.completed).length} selected project(s)?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => bulkCompleteSelectedProjects(false)}
                                  className="bg-green-600 hover:bg-green-700"
                                  disabled={batchOperationLoading}
                                >
                                  {batchOperationLoading ? 'Processing...' : 'Reopen Projects'}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
              
              {/* Project Filter and Batch Actions */}
              <div className="space-y-4 border border-white/20 rounded-lg p-4 bg-white/5">
                {/* Filter Headers */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Project Name Filter */}
                  <div>
                    <div className="flex items-center space-x-2 mb-2">
                      <Search className="h-4 w-4 text-purple-300" />
                      <Label className="text-white text-sm font-medium">Filter by Project Name/ID:</Label>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Enter project name to filter..."
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        className="bg-white/20 border-white/30 text-white placeholder:text-purple-300 flex-1"
                      />
                      {projectFilter && (
                        <Button
                          onClick={() => setProjectFilter('')}
                          variant="outline"
                          size="sm"
                          className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Employee Filter */}
                  <div>
                    <div className="flex items-center space-x-2 mb-2">
                      <Users className="h-4 w-4 text-purple-300" />
                      <Label className="text-white text-sm font-medium">Filter by Employee:</Label>
                    </div>
                    <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
                      <SelectTrigger className="bg-white/20 border-white/30 text-white">
                        <SelectValue placeholder="All Employees" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Employees</SelectItem>
                        {employees.map(emp => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Batch Operations */}
                {(projectFilter || employeeFilter !== 'all') && getFilteredProjects().length > 0 && (
                  <div className="border-t border-white/20 pt-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-white text-sm font-medium">Batch Operations</p>
                        <p className="text-purple-300 text-xs">
                          {getFilteredProjects().filter(p => !p.completed).length} active and {getFilteredProjects().filter(p => p.completed).length} completed projects match your filters
                        </p>
                      </div>
                      
                      <div className="flex space-x-2">
                        {getFilteredProjects().filter(p => !p.completed).length > 0 && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={batchOperationLoading}
                                variant="outline"
                                size="sm"
                                className="border-orange-300 text-orange-300 hover:bg-orange-500/20"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Complete All Matching
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="charcoal-gradient">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Batch Mark Projects as Completed</AlertDialogTitle>
                                <AlertDialogDescription className="text-purple-200 space-y-3">
                                  <p>Are you sure you want to mark ALL projects matching your filters as completed?</p>
                                  
                                  <div className="bg-yellow-500/20 border border-yellow-500/30 rounded p-3 text-yellow-200">
                                    <div className="flex items-start space-x-2">
                                      <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                                      <div className="space-y-2 text-sm">
                                        <p className="font-medium">This will affect:</p>
                                        <ul className="list-disc list-inside space-y-1 ml-2">
                                          <li>
                                            {getFilteredProjects().filter(p => !p.completed).length} project(s) will be marked as completed
                                          </li>
                                          <li>
                                            {getFilteredProjects().filter(p => !p.completed).reduce((total, p) => {
                                              return total + timeEntries.filter(e => e.projectId === p.id).length;
                                            }, 0)} time entries will be hidden from employees
                                          </li>
                                          <li>Projects will be removed from employee project selection</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => batchCompleteProjects(true)}
                                  className="bg-orange-600 hover:bg-orange-700"
                                  disabled={batchOperationLoading}
                                >
                                  {batchOperationLoading ? 'Processing...' : 'Complete All Matching'}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                        
                        {getFilteredProjects().filter(p => p.completed).length > 0 && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={batchOperationLoading}
                                variant="outline"
                                size="sm"
                                className="border-green-300 text-green-300 hover:bg-green-500/20"
                              >
                                <FileText className="h-4 w-4 mr-2" />
                                Reopen All Matching
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="charcoal-gradient">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Batch Reopen Projects</AlertDialogTitle>
                                <AlertDialogDescription className="text-purple-200 space-y-3">
                                  <p>Are you sure you want to reopen ALL completed projects matching your filters?</p>
                                  
                                  <div className="bg-blue-500/20 border border-blue-500/30 rounded p-3 text-blue-200">
                                    <div className="flex items-start space-x-2">
                                      <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                                      <div className="space-y-1 text-sm">
                                        <p className="font-medium">This will reopen:</p>
                                        <p className="ml-2">
                                          {getFilteredProjects().filter(p => p.completed).length} completed project(s) matching your filters
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction 
                                  onClick={() => batchCompleteProjects(false)}
                                  className="bg-green-600 hover:bg-green-700"
                                  disabled={batchOperationLoading}
                                >
                                  {batchOperationLoading ? 'Processing...' : 'Reopen All Matching'}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Projects List */}
              <div className="space-y-3">
                {getFilteredProjects().length === 0 ? (
                  <div className="text-center py-8 text-purple-200">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    {projectFilter || employeeFilter !== 'all' ? (
                      <p>No projects found matching your filters</p>
                    ) : (
                      <p>No projects found</p>
                    )}
                  </div>
                ) : (
                  getFilteredProjects()
                    .map(project => {
                      const projectEntries = timeEntries.filter(e => e.projectId === project.id);
                      const totalProjectTime = projectEntries.reduce((sum, e) => sum + (e.duration || 0), 0);
                      const activeEmployees = [...new Set(projectEntries.map(e => e.employee.name))];
                      
                      return (
                        <div 
                          key={project.id} 
                          className={`bg-white/5 rounded-lg p-4 border ${
                            project.completed ? 'border-gray-500/30 bg-gray-500/10' : 'border-white/10'
                          } ${projectBulkSelectMode && selectedProjectIds.has(project.id) ? 'ring-2 ring-purple-400' : ''}`}
                        >
                          <div className="flex items-center justify-between">
                            {/* Checkbox for multi-select mode */}
                            {projectBulkSelectMode && (
                              <div className="mr-3">
                                <Checkbox
                                  checked={selectedProjectIds.has(project.id)}
                                  onCheckedChange={() => toggleProjectSelection(project.id)}
                                  className="border-white/30 data-[state=checked]:bg-purple-500 data-[state=checked]:border-purple-500"
                                />
                              </div>
                            )}
                            
                            <div className="flex-1">
                              <div className="flex items-center space-x-3">
                                <div>
                                  <div className="flex items-center space-x-2">
                                    <h3 className={`font-medium ${project.completed ? 'text-gray-400 line-through' : 'text-white'}`}>
                                      {project.name}
                                    </h3>
                                    {project.completed ? (
                                      <Badge className="bg-gray-500 text-white text-xs">
                                        Completed
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-green-300 border-green-300 text-xs">
                                        Active
                                      </Badge>
                                    )}
                                  </div>
                                  {project.description && (
                                    <p className="text-purple-200 text-sm mt-1">{project.description}</p>
                                  )}
                                  {project.completed && project.completedAt && (
                                    <p className="text-gray-400 text-xs mt-1">
                                      Completed on {formatDate(project.completedAt)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              
                              {/* Project Statistics */}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 text-sm text-purple-200">
                                <div>
                                  <span className="font-medium">Total Time:</span> {formatDuration(totalProjectTime)}
                                </div>
                                <div>
                                  <span className="font-medium">Time Entries:</span> {projectEntries.length}
                                </div>
                                <div>
                                  <span className="font-medium">Active Employees:</span> {activeEmployees.length}
                                  {activeEmployees.length > 0 && (
                                    <div className="text-xs text-purple-300 mt-1">
                                      {activeEmployees.slice(0, 3).join(', ')}
                                      {activeEmployees.length > 3 && ` +${activeEmployees.length - 3} more`}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            {/* Project Actions - Hide in multi-select mode */}
                            {!projectBulkSelectMode && (
                              <div className="flex space-x-2 ml-4">
                                {project.completed ? (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="border-green-300 text-green-300 hover:bg-green-500/20"
                                    >
                                      Reopen
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent className="charcoal-gradient">
                                    <AlertDialogHeader>
                                      <AlertDialogTitle className="text-white">Reopen Project</AlertDialogTitle>
                                      <AlertDialogDescription className="text-purple-200">
                                        Are you sure you want to reopen "{project.name}"? This will make it visible to employees again and they can start tracking time on it.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                        Cancel
                                      </AlertDialogCancel>
                                      <AlertDialogAction 
                                        onClick={() => toggleProjectCompletion(project.id, false)}
                                        className="bg-green-600 hover:bg-green-700"
                                      >
                                        Reopen Project
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              ) : (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="border-orange-300 text-orange-300 hover:bg-orange-500/20"
                                    >
                                      Mark Complete
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent className="charcoal-gradient">
                                    <AlertDialogHeader>
                                      <AlertDialogTitle className="text-white">Mark Project as Completed</AlertDialogTitle>
                                      <AlertDialogDescription className="text-purple-200 space-y-2">
                                        <p>Are you sure you want to mark "{project.name}" as completed?</p>
                                        <div className="bg-yellow-500/20 border border-yellow-500/30 rounded p-3 text-yellow-200">
                                          <div className="flex items-start space-x-2">
                                            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                                            <div className="space-y-1 text-sm">
                                              <p className="font-medium">This action will:</p>
                                              <ul className="list-disc list-inside space-y-1 ml-2">
                                                <li>Hide all {projectEntries.length} time entries from employee dashboards</li>
                                                <li>Remove this project from employee project selection</li>
                                                <li>Preserve all data for admin reports and analytics</li>
                                              </ul>
                                            </div>
                                          </div>
                                        </div>
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                        Cancel
                                      </AlertDialogCancel>
                                      <AlertDialogAction 
                                        onClick={() => toggleProjectCompletion(project.id, true)}
                                        className="bg-orange-600 hover:bg-orange-700"
                                      >
                                        Mark as Completed
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Reports Tab */}
        <TabsContent value="reports">
          <Card className="charcoal-gradient">
            <CardHeader>
              <CardTitle className="text-white flex items-center">
                <BarChart3 className="h-5 w-5 mr-2" />
                Reports & Analytics
              </CardTitle>
              <CardDescription className="text-purple-200">
                Generate reports and export data for analysis
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Export Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h3 className="text-white font-medium">Quick Exports</h3>
                  <div className="space-y-2">
                    <Button 
                      onClick={() => {
                        console.log('🔴 ADMIN EXPORT ALL CLICKED!');
                        exportCSV();
                      }}
                      className="w-full bg-blue-600 hover:bg-blue-700 justify-start"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Export All Time Entries
                    </Button>
                    <Button 
                      onClick={() => {
                        console.log('🔴 ADMIN MONTH EXPORT CLICKED!');
                        exportCSV(undefined, 'month');
                      }}
                      variant="outline"
                      className="w-full bg-white/20 border-white/30 text-white hover:bg-white/30 justify-start"
                    >
                      <Calendar className="h-4 w-4 mr-2" />
                      Export This Month
                    </Button>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-white font-medium">Employee Reports</h3>
                  <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                    {employees.map(employee => (
                      <Button
                        key={employee.id}
                        onClick={() => {
                          console.log('🔴 EMPLOYEE REPORT EXPORT CLICKED!', employee.name);
                          exportCSV(employee.id);
                        }}
                        variant="outline"
                        className="w-full bg-white/20 border-white/30 text-white hover:bg-white/30 justify-start"
                      >
                        <Users className="h-4 w-4 mr-2" />
                        Export {employee.name}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Summary Statistics */}
              <div className="space-y-4">
                <h3 className="text-white font-medium">Summary Statistics</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white/5 rounded-lg p-4">
                    <h4 className="text-purple-200 text-sm font-medium">Most Active Employee</h4>
                    {(() => {
                      const employeeStats = employees.map(emp => ({
                        ...emp,
                        totalTime: timeEntries
                          .filter(e => e.employeeId === emp.id)
                          .reduce((sum, e) => sum + (e.duration || 0), 0)
                      }));
                      const topEmployee = employeeStats.sort((a, b) => b.totalTime - a.totalTime)[0];
                      return (
                        <div className="mt-2">
                          <p className="text-white font-bold">{topEmployee?.name || 'N/A'}</p>
                          <p className="text-purple-300 text-sm">{formatDuration(topEmployee?.totalTime || 0)}</p>
                        </div>
                      );
                    })()}
                  </div>
                  
                  <div className="bg-white/5 rounded-lg p-4">
                    <h4 className="text-purple-200 text-sm font-medium">Most Used Project</h4>
                    {(() => {
                      const projectStats = projects.map(proj => ({
                        ...proj,
                        totalTime: timeEntries
                          .filter(e => e.projectId === proj.id)
                          .reduce((sum, e) => sum + (e.duration || 0), 0)
                      }));
                      const topProject = projectStats.sort((a, b) => b.totalTime - a.totalTime)[0];
                      return (
                        <div className="mt-2">
                          <p className="text-white font-bold">{topProject?.name || 'N/A'}</p>
                          <p className="text-purple-300 text-sm">{formatDuration(topProject?.totalTime || 0)}</p>
                        </div>
                      );
                    })()}
                  </div>
                  
                  <div className="bg-white/5 rounded-lg p-4">
                    <h4 className="text-purple-200 text-sm font-medium">Average Session</h4>
                    <div className="mt-2">
                      <p className="text-white font-bold">
                        {formatDuration(
                          totalEntries > 0 ? Math.round(totalTime / totalEntries) : 0
                        )}
                      </p>
                      <p className="text-purple-300 text-sm">{totalEntries} sessions</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payroll Tab */}
        <TabsContent value="payroll">
          <Card className="charcoal-gradient">
            <CardHeader>
              <CardTitle className="text-white flex items-center justify-between">
                <span className="flex items-center">
                  <DollarSign className="h-5 w-5 mr-2" />
                  Payroll Management
                </span>
                <div className="flex items-center space-x-2">
                  <Button
                    onClick={() => exportPayrollCSV()}
                    variant="outline"
                    size="sm"
                    className="bg-white/20 border-white/30 text-white hover:bg-white/30"
                    disabled={payrollEntries.length === 0}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export CSV
                  </Button>
                  <Button
                    onClick={() => openPayrollForm()}
                    size="sm"
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Entry
                  </Button>
                </div>
              </CardTitle>
              <CardDescription className="text-purple-200">
                Track payment records for each employee
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Employee Filter */}
              <div className="mb-4">
                <Select 
                  value={payrollEmployeeFilter} 
                  onValueChange={(value) => {
                    setPayrollEmployeeFilter(value);
                    loadPayrollEntries(value);
                  }}
                >
                  <SelectTrigger className="w-64 bg-white/20 border-white/30 text-white">
                    <SelectValue placeholder="Filter by Employee" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Employees</SelectItem>
                    {employees.map(emp => (
                      <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {payrollLoading ? (
                <div className="text-center py-8">
                  <p className="text-purple-200">Loading payroll data...</p>
                </div>
              ) : payrollEntries.length === 0 ? (
                <div className="text-center py-8">
                  <DollarSign className="h-12 w-12 text-purple-300/50 mx-auto mb-3" />
                  <p className="text-purple-200">No payroll entries found</p>
                  <p className="text-purple-300 text-sm mt-1">Click &quot;Add Entry&quot; to record a payment</p>
                </div>
              ) : (
                <>
                  {/* Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                    <div className="bg-white/5 rounded-lg p-4">
                      <p className="text-purple-200 text-sm">Total Entries</p>
                      <p className="text-white text-2xl font-bold">{payrollEntries.length}</p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-4">
                      <p className="text-purple-200 text-sm">Total Paid</p>
                      <p className="text-white text-2xl font-bold">
                        {formatCurrency(payrollEntries.reduce((sum: number, e: any) => sum + e.amount, 0))}
                      </p>
                    </div>
                    <div className="bg-white/5 rounded-lg p-4">
                      <p className="text-purple-200 text-sm">Average Payment</p>
                      <p className="text-white text-2xl font-bold">
                        {formatCurrency(
                          payrollEntries.length > 0
                            ? payrollEntries.reduce((sum: number, e: any) => sum + e.amount, 0) / payrollEntries.length
                            : 0
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Entries Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-white/20">
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Employee</th>
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Period Start</th>
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Period End</th>
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Payment Date</th>
                          <th className="text-right text-purple-200 text-sm font-medium py-3 px-2">Amount</th>
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Check #</th>
                          <th className="text-left text-purple-200 text-sm font-medium py-3 px-2">Notes</th>
                          <th className="text-right text-purple-200 text-sm font-medium py-3 px-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payrollEntries.map((entry: any) => (
                          <tr key={entry.id} className="border-b border-white/10 hover:bg-white/5">
                            <td className="py-3 px-2">
                              <span className="text-white font-medium">{entry.employee?.name}</span>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-purple-100 text-sm">
                                {new Date(entry.payrollPeriodStart).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                  timeZone: 'America/Chicago'
                                })}
                              </span>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-purple-100 text-sm">
                                {new Date(entry.payrollPeriodEnd).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                  timeZone: 'America/Chicago'
                                })}
                              </span>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-purple-100 text-sm">
                                {new Date(entry.paymentDate).toLocaleDateString('en-US', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                  timeZone: 'America/Chicago'
                                })}
                              </span>
                            </td>
                            <td className="py-3 px-2 text-right">
                              <span className="text-green-300 font-medium">{formatCurrency(entry.amount)}</span>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-purple-100 flex items-center">
                                <Hash className="h-3 w-3 mr-1 text-purple-300" />
                                {entry.checkNumber}
                              </span>
                            </td>
                            <td className="py-3 px-2">
                              <span className="text-purple-200 text-sm truncate max-w-[200px] block">
                                {entry.notes || '—'}
                              </span>
                            </td>
                            <td className="py-3 px-2 text-right">
                              <div className="flex justify-end space-x-1">
                                <Button
                                  onClick={() => openPayrollForm(entry)}
                                  variant="outline"
                                  size="sm"
                                  className="bg-white/20 border-white/30 text-white hover:bg-white/30 h-8 w-8 p-0"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="border-red-300 text-red-300 hover:bg-red-500/20 h-8 w-8 p-0"
                                      title="Delete"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent className="charcoal-gradient">
                                    <AlertDialogHeader>
                                      <AlertDialogTitle className="text-white">Delete Payroll Entry</AlertDialogTitle>
                                      <AlertDialogDescription className="text-purple-200">
                                        Are you sure you want to delete this payroll entry for {entry.employee?.name} ({formatCurrency(entry.amount)}, Check #{entry.checkNumber})?
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel className="bg-white/20 border-white/30 text-white hover:bg-white/30">
                                        Cancel
                                      </AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deletePayrollEntry(entry.id)}
                                        className="bg-red-600 hover:bg-red-700"
                                      >
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Payroll Entry Dialog */}
      <Dialog open={payrollDialogOpen} onOpenChange={setPayrollDialogOpen}>
        <DialogContent className="charcoal-gradient">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-green-400" />
              {editingPayrollId ? 'Edit Payroll Entry' : 'Add Payroll Entry'}
            </DialogTitle>
            <DialogDescription className="text-purple-200">
              {editingPayrollId ? 'Update the payroll record' : 'Record a new payment for an employee'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-white">Employee *</Label>
              <Select 
                value={payrollFormData.employeeId} 
                onValueChange={(value) => {
                  setPayrollFormData(prev => ({ ...prev, employeeId: value }));
                  fetchLastCheckDate(value);
                }}
              >
                <SelectTrigger className="bg-white/20 border-white/30 text-white">
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map(emp => (
                    <SelectItem key={emp.id} value={emp.id}>{emp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-white">Period Start *</Label>
                <Input
                  type="date"
                  value={payrollFormData.payrollPeriodStart}
                  onChange={(e) => setPayrollFormData(prev => ({ ...prev, payrollPeriodStart: e.target.value }))}
                  className="bg-white/20 border-white/30 text-white [color-scheme:dark]"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-white">Period End *</Label>
                <Input
                  type="date"
                  value={payrollFormData.payrollPeriodEnd}
                  onChange={(e) => setPayrollFormData(prev => ({ ...prev, payrollPeriodEnd: e.target.value }))}
                  className="bg-white/20 border-white/30 text-white [color-scheme:dark]"
                />
              </div>
            </div>

            {lastCheckDate && (
              <div className="p-3 bg-purple-500/20 border border-purple-400/50 rounded text-sm">
                <p className="text-purple-200">Last Check Issued: <span className="font-semibold text-white">{lastCheckDate}</span></p>
              </div>
            )}


            <div className="space-y-2">
              <Label className="text-white">Payment Date *</Label>
              <Input
                type="date"
                value={payrollFormData.paymentDate}
                onChange={(e) => setPayrollFormData(prev => ({ ...prev, paymentDate: e.target.value }))}
                className="bg-white/20 border-white/30 text-white [color-scheme:dark]"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-white">Amount ($) *</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={payrollFormData.amount}
                onChange={(e) => setPayrollFormData(prev => ({ ...prev, amount: e.target.value }))}
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-white">Check Number *</Label>
              <Input
                placeholder="Enter check number"
                value={payrollFormData.checkNumber}
                onChange={(e) => setPayrollFormData(prev => ({ ...prev, checkNumber: e.target.value }))}
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-white">Notes (optional)</Label>
              <Input
                placeholder="Any additional notes"
                value={payrollFormData.notes}
                onChange={(e) => setPayrollFormData(prev => ({ ...prev, notes: e.target.value }))}
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="flex space-x-2">
              <Button
                onClick={submitPayrollEntry}
                disabled={payrollSubmitting || !payrollFormData.employeeId || !payrollFormData.payrollPeriodStart || !payrollFormData.payrollPeriodEnd || !payrollFormData.paymentDate || !payrollFormData.amount || !payrollFormData.checkNumber}
                className="bg-green-600 hover:bg-green-700 flex-1"
              >
                {payrollSubmitting ? 'Saving...' : (editingPayrollId ? 'Update Entry' : 'Add Entry')}
              </Button>
              <Button
                onClick={() => setPayrollDialogOpen(false)}
                variant="outline"
                className="bg-white/20 border-white/30 text-white hover:bg-white/30"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Employee Dialog */}
      <Dialog open={editEmployeeOpen} onOpenChange={setEditEmployeeOpen}>
        <DialogContent className="charcoal-gradient">
          <DialogHeader>
            <DialogTitle className="text-white">
              Edit Employee - {editingEmployee?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="editName" className="text-white">Name</Label>
              <Input
                id="editName"
                value={editEmployeeName}
                onChange={(e) => setEditEmployeeName(e.target.value)}
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
                disabled
              />
              <p className="text-purple-300 text-xs">Name editing not available yet</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="editEmail" className="text-white">Email</Label>
              <Input
                id="editEmail"
                value={editEmployeeEmail}
                onChange={(e) => setEditEmployeeEmail(e.target.value)}
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
                disabled
              />
              <p className="text-purple-300 text-xs">Email editing not available yet</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="editRole" className="text-white">Role & Permissions</Label>
              <Select value={editEmployeeRole} onValueChange={(value: 'employee' | 'admin') => setEditEmployeeRole(value)}>
                <SelectTrigger className="bg-white/20 border-white/30 text-white">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">Employee - View own time entries only</SelectItem>
                  <SelectItem value="admin">Admin - Full access to dashboard and all employees</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-purple-300 text-xs">
                {editEmployeeRole === 'admin' 
                  ? '⚠️ Admin users can access the full admin dashboard and manage all employees'
                  : 'ℹ️ Employee users can only view and manage their own time entries'
                }
              </p>
            </div>

            <div className="flex space-x-2">
              <Button
                onClick={updateEmployeeRole}
                className="bg-green-600 hover:bg-green-700 flex-1"
              >
                Update Role
              </Button>
              <Button
                onClick={() => setEditEmployeeOpen(false)}
                variant="outline"
                className="bg-white/20 border-white/30 text-white hover:bg-white/30"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Password Reset Dialog */}
      <Dialog open={passwordResetOpen} onOpenChange={setPasswordResetOpen}>
        <DialogContent className="charcoal-gradient">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-yellow-400" />
              Reset Password
            </DialogTitle>
            <DialogDescription className="text-purple-200">
              Create a new password for {passwordResetEmployee?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword" className="text-white">New Password</Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 6 characters)"
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-white">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="bg-white/20 border-white/30 text-white placeholder:text-white/60"
              />
            </div>

            {newPassword && confirmPassword && newPassword !== confirmPassword && (
              <p className="text-red-400 text-sm">Passwords do not match</p>
            )}

            <div className="flex space-x-2">
              <Button
                onClick={resetPassword}
                disabled={passwordResetLoading || newPassword.length < 6 || newPassword !== confirmPassword}
                className="bg-yellow-600 hover:bg-yellow-700 flex-1"
              >
                {passwordResetLoading ? 'Resetting...' : 'Reset Password'}
              </Button>
              <Button
                onClick={() => {
                  setPasswordResetOpen(false);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                variant="outline"
                className="bg-white/20 border-white/30 text-white hover:bg-white/30"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Notes Dialog */}
      <TimeEntryNotesDialog
        open={notesDialogOpen}
        onOpenChange={setNotesDialogOpen}
        timeEntryId={selectedTimeEntryForNotes}
        userRole="admin"
        onNoteAdded={onNoteAdded}
      />
      </div>
    </>
  );
}