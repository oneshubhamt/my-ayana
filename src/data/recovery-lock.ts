import { STORAGE } from "../domain/storage";
let pending: Promise<unknown> = Promise.resolve();
/** One lock order: recovery/file lifetime, then graph write. Never acquire in reverse. */
export function withRecoveryLock<T>(work: () => Promise<T>): Promise<T> {
    const run = () => typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(STORAGE.recoveryLock, work) : work();
    const next = pending.then(run, run); pending = next.catch(() => undefined); return next;
}
