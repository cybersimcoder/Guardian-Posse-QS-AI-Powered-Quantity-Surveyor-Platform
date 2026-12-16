// Observation only: this reporter never changes selection, deadlines or verdicts.
export default class ReleaseProgressReporter {
  total = 0;
  completed = 0;
  emit(phase, fields = {}) {
    console.log(`[api-release] ${JSON.stringify({ at: new Date().toISOString(), phase, ...fields })}`);
  }
  file(entity) {
    const module = entity.type === "module" ? entity : entity.module;
    return module.relativeModuleId;
  }
  onTestRunStart(specifications) {
    this.total = specifications.length;
    this.completed = 0;
    this.emit("run-start", { files: this.total });
  }
  onTestModuleQueued(module) {
    this.emit("file-queued", { file: this.file(module) });
  }
  onTestModuleCollected(module) {
    this.emit("file-collected", { file: this.file(module) });
  }
  onTestModuleStart(module) {
    this.emit("file-start", { file: this.file(module) });
  }
  onTestCaseReady(test) {
    this.emit("test-start", { file: this.file(test), test: test.fullName });
  }
  onTestCaseResult(test) {
    this.emit("test-end", { file: this.file(test), test: test.fullName, state: test.result().state });
  }
  onHookStart(hook) {
    this.emit("hook-start", { file: this.file(hook.entity), hook: hook.name });
  }
  onHookEnd(hook) {
    this.emit("hook-end", { file: this.file(hook.entity), hook: hook.name });
  }
  onTestModuleEnd(module) {
    this.completed++;
    this.emit("file-end", { file: this.file(module), state: module.state(), completed: this.completed, total: this.total });
  }
  onTestRunEnd(_modules, errors, reason) {
    this.emit("run-end", { reason, unhandledErrors: errors.length, completed: this.completed, total: this.total });
  }
}
