const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const source = "src/shared/ipc-channels.ts";
const target = "src/preload/channel-api.generated.ts";

const hasNoPayload = (property) =>
  ts.isObjectLiteralExpression(property.initializer) &&
  property.initializer.properties.some(
    (field) =>
      ts.isPropertyAssignment(field) &&
      field.name.getText() === "payload" &&
      ts.isIdentifier(field.initializer) &&
      field.initializer.text === "none",
  );

function channelsOf({ file, kind }) {
  let found;
  file.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return;
    for (const declaration of node.declarationList.declarations) {
      if (declaration.name.getText(file) !== kind) continue;
      const init = declaration.initializer;
      if (!init || !ts.isObjectLiteralExpression(init))
        throw new Error(`${source}: const ${kind} is not an object literal`);
      found = init.properties.map((property) => {
        if (
          !ts.isPropertyAssignment(property) ||
          !ts.isStringLiteral(property.name)
        )
          throw new Error(
            `${source}: every ${kind} key must be a string literal`,
          );
        return { name: property.name.text, bare: hasNoPayload(property) };
      });
    }
  });
  if (!found) throw new Error(`${source}: no const ${kind}`);
  return found;
}

const camelCase = (action) =>
  action.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());

function generate() {
  const file = ts.createSourceFile(
    source,
    fs.readFileSync(path.join(root, source), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const groups = new Map();
  for (const kind of ["invoke", "send"]) {
    for (const { name: channel, bare } of channelsOf({ file, kind })) {
      const [group, action] = channel.split(":");
      if (!group || !action)
        throw new Error(`${channel}: a channel is named feature:kebab-action`);
      const methods = groups.get(group) ?? new Map();
      const method = camelCase(action);
      if (methods.has(method))
        throw new Error(`${channel}: ${group}.${method} already exists`);
      methods.set(method, `${bare ? kind : `${kind}With`}("${channel}")`);
      groups.set(group, methods);
    }
  }
  const api = [...groups]
    .map(
      ([group, methods]) =>
        `  ${group}: {\n${[...methods]
          .map(([method, call]) => `    ${method}: ${call},`)
          .join("\n")}\n  },`,
    )
    .join("\n");
  const events = channelsOf({ file, kind: "event" })
    .map(({ name }) => `  "${name}",`)
    .join("\n");
  const text = [
    `import type { EventChannel } from "@/shared/ipc-channels";`,
    `import { invoke, invokeWith, send, sendWith } from "./channel-call";`,
    ``,
    `export const channelApi = {\n${api}\n};`,
    ``,
    `export const eventChannels: readonly EventChannel[] = [\n${events}\n];`,
    ``,
  ].join("\n");
  return execFileSync(
    path.join(root, "node_modules", ".bin", "oxfmt"),
    [`--stdin-filepath=${target}`],
    { cwd: root, input: text, encoding: "utf8" },
  );
}

const fresh = generate();
const current = fs.existsSync(path.join(root, target))
  ? fs.readFileSync(path.join(root, target), "utf8")
  : "";

if (process.argv.includes("--check")) {
  if (fresh !== current) {
    process.stderr.write(
      `${target} is stale: run pnpm generate:preload and commit the result\n`,
    );
    process.exit(1);
  }
} else if (fresh === current) {
  process.stdout.write(`${target}: already up to date\n`);
} else {
  fs.writeFileSync(path.join(root, target), fresh);
  process.stdout.write(`${target}: written\n`);
}
