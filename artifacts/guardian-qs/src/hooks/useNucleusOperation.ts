import { useCallback, useEffect, useRef } from "react";

interface Operation {
  authority: string;
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
}

/** One page-bound operation, invalidated on stop, identity change or unmount. */
export function useNucleusOperation(authority: string | null) {
  const currentAuthority = useRef(authority);
  currentAuthority.current = authority;
  const pending = useRef<Operation | null>(null);
  const cancel = useCallback(() => {
    const operation = pending.current;
    pending.current = null;
    if (operation) {
      clearTimeout(operation.timer);
      operation.controller.abort();
    }
  }, []);
  useEffect(() => cancel, [authority, cancel]);
  const begin = useCallback((timeout: number) => {
    if (pending.current || !currentAuthority.current) return null;
    const controller = new AbortController();
    const operation: Operation = {
      authority: currentAuthority.current, controller,
      timer: setTimeout(() => controller.abort(), timeout),
    };
    pending.current = operation;
    return operation;
  }, []);
  const isCurrent = useCallback((operation: Operation) =>
    pending.current === operation && currentAuthority.current === operation.authority, []);
  const finish = useCallback((operation: Operation) => {
    if (pending.current === operation) {
      clearTimeout(operation.timer);
      pending.current = null;
    }
  }, []);
  const wait = useCallback(<T,>(operation: Operation, promise: Promise<T>): Promise<T> => {
    const signal = operation.controller.signal;
    let abort: () => void;
    return new Promise<T>((resolve, reject) => {
      abort = () => reject(new Error("Codec request cancelled or timed out; execution outcome is unverified."));
      signal.addEventListener("abort", abort, { once: true });
      // Attach handlers even if already aborted, so abandoned work cannot cause
      // an unhandled rejection. A stopped operation can never publish its result.
      promise.then(resolve, reject);
      if (signal.aborted) abort();
    }).finally(() => signal.removeEventListener("abort", abort));
  }, []);
  return { begin, isCurrent, finish, cancel, wait };
}
