import type { GraphRepository } from "../../data/graph-store";
import type { FileService } from "./files";
import { Time } from "../foundation";

/** Local retention work, serialized with recovery and file publication by the data layer. */
export class MaintenanceService {
    constructor(private readonly graph: GraphRepository, private readonly files: FileService) {}
    /** Readies the stored graph in idle time, so the first change after opening is quick. */
    warm(): Promise<void> { return this.graph.warm(); }
    async run(now: Temporal.Instant = Time.now()) {
        const history = await this.graph.compactHistory(now.epochMilliseconds);
        const files = await this.files.sweep();
        return { changes: history.removed, files: files.removed };
    }
}
