import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const walk = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory()
      ? walk(absolute)
      : entry.isFile() && absolute.endsWith(".ts")
        ? [absolute]
        : [];
  });

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

// Objective 1: every exported Presentation class has a deliberately small,
// fully typed public surface. Implementation-only helpers must be private or protected.
const presentationRoot = path.join(root, "src", "presentation");
const presentationFiles = walk(presentationRoot);

const expectedPublicMethods = new Map([
  ["PlanController", ["useTrip", "setTripDataChangedHandler", "render", "handleClick", "handleChange", "handleSubmit"]],
  ["PreparationController", ["render", "handleClick", "handleChange", "handleSubmit"]],
  ["TaskController", ["render", "handleClick", "handleChange", "handleSubmit"]],
  ["PackingController", ["render", "handleClick", "handleChange", "handleSubmit"]],
  ["ItineraryController", ["render", "handleClick", "handleChange", "handleSubmit"]],
  ["GoalsHabitsController", ["render", "handleClick", "handleChange", "handleSubmit"]],
  ["TravelController", ["useTrip", "setTripDataChangedHandler", "render", "handleClick", "handleChange"]],
  ["ReturnController", ["useTrip", "setTripDataChangedHandler", "render", "handleClick", "handleChange"]],
  ["RememberController", ["render", "handleClick", "handleInput", "handleSubmit"]],
  ["TripScopedController", ["useTrip", "setTripDataChangedHandler"]],
  ["MoneyController", ["useTrip", "render", "handleClick", "handleSubmit"]],
  ["TripManagementController", ["renderDialogs", "handleClick", "handleChange", "handleSubmit"]],
  ["TripsListScreen", ["mount"]],
  ["TripWorkspaceScreen", ["mountWorkspace", "mountMoney"]],
  ["GlobalTodayScreen", ["mount"]],
  ["InboxScreen", ["mount"]],
  ["MoreScreen", ["mount"]],
  ["AppShell", ["mount"]],
  ["BrowserDownloadBackupDestination", ["write"]],
]);

const publicMethodPattern =
  /^[ \t]+(?!(?:private|protected)\b)(?:override\s+)?(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*([^\n{]*)\{/gm;
const publicAnyFieldPattern =
  /^[ \t]+(?!(?:private|protected)\b)(?:declare\s+)?(?:readonly\s+)?[A-Za-z_$][\w$]*\s*:\s*any\b/m;

for (const absolute of presentationFiles) {
  const relative = path.relative(root, absolute).replaceAll(path.sep, "/");
  const source = fs.readFileSync(absolute, "utf8");

  check(
    !/^export\s+(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*:\s*any\b/m.test(source),
    `${relative} exports no any-typed values.`,
  );
  check(
    !/^export\s+function\s+[A-Za-z_$][\w$]*\s*\([^\n)]*\bany\b/m.test(source),
    `${relative} exports no any-typed function parameters.`,
  );

  const classMatches = [...source.matchAll(/^export class\s+([A-Za-z_$][\w$]*)/gm)];
  for (let index = 0; index < classMatches.length; index += 1) {
    const match = classMatches[index];
    const className = match[1];
    const start = match.index;
    const end = classMatches[index + 1]?.index ?? source.length;
    const block = source.slice(start, end);

    check(!publicAnyFieldPattern.test(block), `${className} has no public any-typed fields.`);

    const methods = [];
    for (const method of block.matchAll(publicMethodPattern)) {
      const [, methodName, parameters, suffix] = method;
      if (methodName === "constructor") continue;
      methods.push(methodName);
      check(!/\bany\b/.test(parameters), `${className}.${methodName} has no any-typed parameters.`);
      check(!/\bany\b/.test(suffix), `${className}.${methodName} has no any-typed return boundary.`);
      check(suffix.includes(":"), `${className}.${methodName} has an explicit return type.`);
    }

    const expected = expectedPublicMethods.get(className);
    if (expected) {
      check(
        JSON.stringify([...methods].sort()) === JSON.stringify([...expected].sort()),
        `${className} exposes only its intended public methods: ${expected.join(", ")}.`,
      );
    }
  }
}

// Objective 10: persisted records, domain entities and read models are distinct contracts.
const domainStores = read("src/domain/stores.ts");
const dataRecords = read("src/data/records.ts");
const schema = read("src/data/schema.ts");
const repositories = read("src/data/repositories.ts");
const database = read("src/data/database.ts");
const applicationContracts = read("src/application/contracts.ts");
const snapshots = read("src/application/snapshots.ts");

check(domainStores.includes("export interface DomainEntityMap"), "Domain owns an explicit DomainEntityMap.");
check(!domainStores.includes("PersistedUserRecordMap"), "Domain no longer defines the persisted record map.");
check(dataRecords.includes("export type PersistedUserRecordMap"), "Data owns an explicit PersistedUserRecordMap.");
check(dataRecords.includes("persistedRecordBrand"), "Persisted records are nominally distinct at compile time.");
check(dataRecords.includes("PersistedRecordAdapters"), "Data exposes explicit persisted/domain adapters.");
check(dataRecords.includes("toDomain<"), "Persistence adapter has an explicit toDomain crossing.");
check(dataRecords.includes("toPersisted<"), "Persistence adapter has an explicit toPersisted crossing.");
check(schema.includes('from "./records";'), "IndexedDB schema takes persisted contracts from Data.");
check(!schema.includes('PersistedUserRecordMap } from "../domain"'), "Schema does not treat Domain entities as persisted records directly.");
check(repositories.includes("PersistedRecordAdapters.listToDomain"), "Repository reads adapt persisted records to Domain.");
check(repositories.includes("PersistedRecordAdapters.toPersisted"), "Repository writes adapt Domain entities to persisted records.");
check(database.includes("PersistedUserRecordMap"), "Database lifecycle helpers are persistence-record typed.");
check(applicationContracts.includes("export interface TripSnapshot"), "Application has a distinct transient TripSnapshot contract.");
check(snapshots.includes("export interface TripWorkspaceReadModel"), "Application has a distinct Trip workspace read-model contract.");
check(snapshots.includes("export interface PlanReadModel"), "Application has a distinct Plan read-model contract.");

// Objective 11: Connected Data capability is represented by Ayana ports before 18.x.
const ports = read("src/domain/ports.ts");
const connectedData = read("src/data/connected.ts");
const foundation = read("src/application/foundation.ts");
const services = read("src/application/services.ts");
const presentationContracts = read("src/presentation/contracts.ts");
const backupDestination = read("src/presentation/backup-destination.ts");
const more = read("src/presentation/more.ts");
const bootstrap = read("src/bootstrap.ts");
const allSource = walk(path.join(root, "src"))
  .map((absolute) => fs.readFileSync(absolute, "utf8"))
  .join("\n");

for (const port of [
  "AttachmentStorage",
  "BackupCodec",
  "BackupDestination",
  "BackupEncryption",
  "CheckpointRepository",
  "StorageHealthProvider",
]) {
  check(ports.includes(`export interface ${port}`), `Domain defines Connected Data port ${port}.`);
}
check(connectedData.includes("implements BackupCodec<T>"), "Local JSON backup codec implements BackupCodec.");
check(repositories.includes("implements StorageHealthProvider"), "Local storage health adapter implements StorageHealthProvider.");
check(!foundation.includes('StorageInfoRepository } from "../data"'), "Application storage status does not depend on the concrete Data repository.");
check(foundation.includes("StorageHealthProvider"), "Application storage status depends on StorageHealthProvider.");
check(services.includes("BackupCodec<"), "BackupService depends on BackupCodec.");
check(services.includes("this.codec.encode"), "Backup export serialization crosses BackupCodec.");
check(services.includes("this.codec.decode"), "Backup import parsing crosses BackupCodec.");
check(backupDestination.includes("implements BackupDestination"), "Browser download adapter implements BackupDestination.");
check(presentationContracts.includes("readonly backupDestination: BackupDestination"), "Presentation composition accepts a BackupDestination port.");
check(more.includes("this.destination.write"), "Export UI writes through BackupDestination.");
check(bootstrap.includes("new JsonBackupCodec<BackupEnvelope>()"), "Bootstrap composes the local JSON codec implementation.");
check(bootstrap.includes("new BrowserDownloadBackupDestination()"), "Bootstrap composes the local browser backup destination.");
check(!allSource.includes("navigator.storage.getDirectory"), "17.19 does not implement OPFS attachment storage.");
check(!allSource.includes("DriveProvider"), "17.19 does not implement a Drive provider.");
check(!allSource.includes("googleapis"), "17.19 introduces no Google Drive runtime dependency.");

console.log(`PASS: ${checks} Phase 17.19 architectural completion checks`);
