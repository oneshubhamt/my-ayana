import { copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../.build/app.js", import.meta.url));
const destination = fileURLToPath(new URL("../app.js", import.meta.url));
const buildDirectory = fileURLToPath(new URL("../.build", import.meta.url));

await copyFile(source, destination);
await rm(buildDirectory, { recursive: true, force: true });
