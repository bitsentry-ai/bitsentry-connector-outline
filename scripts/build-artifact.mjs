import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertConnectorManifestSafety,
  desktopCodeConnectorSchema,
  toConnectorDescriptor,
} from "@bitsentry/connector-sdk";
import * as esbuild from "esbuild";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const buildDir = path.join(rootDir, "build");
const bundlePath = path.join(buildDir, "outline.connector.js");

await mkdir(buildDir, { recursive: true });
await esbuild.build({
  entryPoints: [path.join(rootDir, "src", "connector.ts")],
  outfile: bundlePath,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: ["node22"],
  sourcemap: false,
  legalComments: "none",
  logLevel: "silent",
});

const tempDir = await mkdtemp(
  path.join(os.tmpdir(), "outline-connector-smoke-"),
);
let rawConnector;
try {
  const isolatedArtifactPath = path.join(tempDir, "outline.connector.js");
  await copyFile(bundlePath, isolatedArtifactPath);
  rawConnector = require(isolatedArtifactPath).connector;
} finally {
  await rm(tempDir, { recursive: true, force: true });
}

const connector = desktopCodeConnectorSchema.parse(rawConnector);
const metadata = JSON.parse(
  await readFile(path.join(rootDir, "package.json"), "utf8"),
);
if (connector.version !== metadata.version) {
  throw new Error("Connector and package versions differ");
}
const descriptor = toConnectorDescriptor(connector);
assertConnectorManifestSafety(descriptor);
for (const verb of ["create", "get", "update", "delete"]) {
  if (!connector.actions.some((action) => action.id.startsWith(`${verb}_`))) {
    throw new Error(`Missing CRUD action: ${verb}`);
  }
}

const artifact = await readFile(bundlePath);
const artifactName = `${connector.id}.connector.js`;
await writeFile(
  path.join(buildDir, "descriptor.json"),
  JSON.stringify(descriptor, null, 2) + "\n",
);
await writeFile(
  path.join(buildDir, "index.yaml"),
  `connectors:\n  ${connector.id}:\n    description: ${JSON.stringify(connector.description)}\n    artifactUrl: "./${artifactName}"\n`,
);
await writeFile(
  path.join(buildDir, "checksums.sha256"),
  `${createHash("sha256").update(artifact).digest("hex")}  ${artifactName}\n`,
);
process.stdout.write(
  `Validated standalone bundle and built build/${artifactName}\n`,
);
