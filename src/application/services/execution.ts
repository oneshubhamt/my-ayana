import type { PreparedObservation } from "./corrections";
export interface ReadingExecution {
    readonly prepared?: PreparedObservation;
    readonly engine?: string;
    readonly version?: string;
}
