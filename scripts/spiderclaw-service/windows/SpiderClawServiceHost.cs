// Reviewed offline SCM host for SpiderClaw. Compiled only on the target by
// SpiderClawService.ps1; no compiler or runtime is downloaded.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.ServiceProcess;

public sealed class SpiderClawServiceHost : ServiceBase {
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attributes, string name);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int cls, IntPtr info, uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateJobObject(IntPtr job, uint exitCode);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
  const int JobObjectExtendedLimitInformation = 9;
  const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000;
  [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong a,b,c,d,e,f; }
  [StructLayout(LayoutKind.Sequential)] struct BASIC_LIMIT {
    public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
    public uint LimitFlags;
    public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
    public uint ActiveProcessLimit;
    public UIntPtr Affinity;
    public uint PriorityClass, SchedulingClass;
  }
  [StructLayout(LayoutKind.Sequential)] struct EXTENDED_LIMIT { public BASIC_LIMIT BasicLimitInformation; public IO_COUNTERS IoInfo; public UIntPtr ProcessMemoryLimit,JobMemoryLimit,PeakProcessMemoryUsed,PeakJobMemoryUsed; }
  IntPtr job = IntPtr.Zero; Process child;
  readonly string[] launchArgs;
  public SpiderClawServiceHost(string[] args) { launchArgs = args; ServiceName = "SpiderClaw"; CanStop = true; AutoLog = true; }
  protected override void OnStart(string[] serviceArgs) {
    if (launchArgs.Length != 2) throw new ArgumentException("expected validated node executable and runtime entry");
    job = CreateJobObject(IntPtr.Zero, null); if (job == IntPtr.Zero) throw new InvalidOperationException("CreateJobObject failed");
    var limits = new EXTENDED_LIMIT(); limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    int bytes = Marshal.SizeOf(limits); IntPtr p = Marshal.AllocHGlobal(bytes);
    try { Marshal.StructureToPtr(limits,p,false); if (!SetInformationJobObject(job,JobObjectExtendedLimitInformation,p,(uint)bytes)) throw new InvalidOperationException("SetInformationJobObject failed"); }
    finally { Marshal.FreeHGlobal(p); }
    try {
      child = Process.Start(new ProcessStartInfo(launchArgs[0], "\"" + launchArgs[1].Replace("\"","\\\"") + "\"") { UseShellExecute=false, CreateNoWindow=true });
      if (child == null || !AssignProcessToJobObject(job, child.Handle)) throw new InvalidOperationException("could not assign Node process to service job");
    } catch {
      if (child != null && !child.HasExited) child.Kill();
      CloseHandle(job); job=IntPtr.Zero;
      throw;
    }
  }
  protected override void OnStop() { if(job != IntPtr.Zero) { TerminateJobObject(job, 1); CloseHandle(job); job=IntPtr.Zero; } }
  public static void Main(string[] args) { ServiceBase.Run(new SpiderClawServiceHost(args)); }
}