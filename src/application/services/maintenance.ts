import type { GraphRepository } from "../../data/graph-store";
import type { FileService } from "./files";
import { Time } from "../foundation";

/** Local retention work, serialized with recovery and file publication by the data layer. */
export class MaintenanceService {
    constructor(private readonly graph: GraphRepository, private readonly files: FileService) {}
    async run(now: Temporal.Instant = Time.now()) {
        const history = await this.graph.compactHistory(now.epochMilliseconds);
        const files = await this.files.sweep();
        return { changes: history.removed, files: files.removed };
    }
}
