const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "tests", "fixtures", "db");
const work = path.join(root, "node_modules", ".cache", "db-fixtures");
const FIXED_NOW_MS = Date.UTC(2025, 11, 1);
const PRE_RELEASE_DEV = "6406d1f^";
const DEV_BEFORE_PRESETS_CHANGE = "c949d41^";

const git = (args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" });

const releaseTags = () =>
  git(["tag", "--list", "v*", "--sort=v:refname"])
    .split("\n")
    .filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));

const RELEASE_CLIENT_FILES = [
  "src/features/common/config/schema.js",
  "src/features/common/services/sqliteClient.js",
];

const copyReleaseClient = ({ rev, dir }) => {
  for (const file of RELEASE_CLIENT_FILES) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, git(["show", `${rev}:${file}`]));
  }
};

const loadSqliteClient = (rev) => {
  const dir = path.join(work, rev.replace(/[^\w.-]/g, "_"));
  copyReleaseClient({ rev, dir });
  const modulePath = path.join(
    dir,
    "src/features/common/services/sqliteClient.js",
  );
  delete require.cache[modulePath];
  delete require.cache[path.join(dir, "src/features/common/config/schema.js")];
  return require(modulePath);
};

const runReleaseInit = async ({ rev, file }) => {
  const client = loadSqliteClient(rev);
  client.connect(file);
  await client.initTables();
  client.close();
};

const dump = (file) => {
  const Database = require("better-sqlite3");
  const db = new Database(file, { readonly: true });
  const lines = ["PRAGMA foreign_keys = OFF;", "BEGIN;"];
  const entries = db
    .prepare(
      "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type = 'index', rowid",
    )
    .all();
  for (const entry of entries) {
    lines.push(`${entry.sql};`);
    if (entry.type !== "table") continue;
    const columns = db
      .prepare(`PRAGMA table_info("${entry.name}")`)
      .all()
      .map((column) => `"${column.name}"`);
    const quoted = columns
      .map((column) => `quote(${column})`)
      .join(" || ',' || ");
    const rows = db
      .prepare(`SELECT ${quoted} AS v FROM "${entry.name}" ORDER BY rowid`)
      .all();
    for (const row of rows) {
      lines.push(
        `INSERT INTO "${entry.name}" (${columns.join(", ")}) VALUES (${row.v});`,
      );
    }
  }
  db.close();
  lines.push("COMMIT;", "");
  return lines.join("\n");
};

const seedConversations = (file) => {
  const Database = require("better-sqlite3");
  const db = new Database(file);
  const t = FIXED_NOW_MS / 1000;
  db.exec(`
    INSERT INTO users (uid, display_name, email, created_at, auto_update_enabled)
      VALUES ('user-1', 'Ann Example', 'ann@example.com', ${t}, 0);
    INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at) VALUES
      ('s-listen', 'user-1', 'Weekly sync', 'listen', ${t}, ${t + 600}, 'clean', ${t + 600}),
      ('s-ask', 'user-1', 'Ask about "quotes" and ''apostrophes''', 'ask', ${t + 700}, ${t + 760}, 'clean', ${t + 760}),
      ('s-stranded', 'default_user', NULL, 'listen', ${t + 800}, NULL, 'clean', ${t + 810});
    INSERT INTO transcripts (id, session_id, start_at, end_at, speaker, text, lang, created_at, sync_state) VALUES
      ('t-1', 's-listen', ${t + 5}, NULL, 'me', 'Hello, can everyone hear me?', NULL, ${t + 5}, 'clean'),
      ('t-2', 's-listen', ${t + 9}, NULL, 'them', 'Yes — loud and clear. Καλημέρα!', NULL, ${t + 9}, 'clean'),
      ('t-3', 's-stranded', ${t + 801}, NULL, 'me', 'Recording before a crash', NULL, ${t + 801}, 'clean');
    INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state) VALUES
      ('a-1', 's-ask', ${t + 701}, 'user', 'What did we decide?', NULL, 'unknown', ${t + 701}, 'clean'),
      ('a-2', 's-ask', ${t + 705}, 'assistant', 'You decided to ship on Friday.', NULL, 'unknown', ${t + 705}, 'clean');
    INSERT INTO summaries (session_id, generated_at, model, text, tldr, bullet_json, action_json, tokens_used, updated_at, sync_state) VALUES
      ('s-listen', ${t + 600}, 'comprehensive_summary', '', 'Ship on Friday', '["Ship on Friday"]', '["Send notes"]', NULL, ${t + 600}, 'clean');
    INSERT INTO session_insights (id, session_id, analysis_round, payload_json, created_at) VALUES
      ('i-1', 's-listen', 1, '{"summary":["Intro"]}', ${t + 60}),
      ('i-2', 's-listen', 2, '{"summary":["Ship on Friday"]}', ${t + 120});
    INSERT INTO prompt_presets (id, uid, title, prompt, is_default, created_at, sync_state, append_text) VALUES
      ('custom-1', 'user-1', 'My interviews', 'Ask about salary last.', 0, ${t}, 'dirty', 'Be brief.');
    INSERT INTO preset_append_overrides (preset_id, uid, append_text, updated_at) VALUES
      ('sales', 'user-1', 'Mention the discount.', ${t}),
      ('meetings', 'default_user', 'Signed-out note.', ${t});
    INSERT INTO provider_settings (provider, api_key, selected_llm_model, is_active_llm, created_at, updated_at)
      VALUES ('openai', NULL, 'gpt-4.1', 1, ${t}, ${t});
    INSERT INTO permissions (uid, keychain_completed) VALUES ('user-1', 1);
    INSERT INTO shortcuts (action, accelerator, created_at) VALUES ('toggleVisibility', 'CommandOrControl+\\', ${t});
  `);
  db.close();
};

const seedBeforePresets = (file) => {
  const Database = require("better-sqlite3");
  const db = new Database(file);
  const t = FIXED_NOW_MS / 1000;
  db.exec(`
    INSERT INTO users (uid, display_name, email, created_at, auto_update_enabled, has_migrated_to_firebase)
      VALUES ('user-1', 'Ann Example', 'ann@example.com', ${t}, 1, 0);
    INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at) VALUES
      ('s-listen', 'user-1', 'Standup', 'listen', ${t}, ${t + 300}, 'clean', ${t + 300});
    INSERT INTO transcripts (id, session_id, start_at, end_at, speaker, text, lang, created_at, sync_state) VALUES
      ('t-1', 's-listen', ${t + 5}, NULL, 'me', 'Morning, all.', NULL, ${t + 5}, 'clean');
    INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state) VALUES
      ('a-1', 's-listen', ${t + 20}, 'user', 'Summarise so far', NULL, 'unknown', ${t + 20}, 'clean');
    INSERT INTO summaries (session_id, generated_at, model, text, tldr, bullet_json, action_json, tokens_used, updated_at, sync_state) VALUES
      ('s-listen', ${t + 300}, 'comprehensive_summary', '', 'Short standup', '["Nothing blocked"]', '[]', NULL, ${t + 300}, 'clean');
    INSERT INTO prompt_presets (id, uid, title, prompt, is_default, created_at, sync_state) VALUES
      ('custom-1', 'user-1', 'My calls', 'Keep it short.', 0, ${t}, 'clean');
    INSERT INTO provider_settings (provider, api_key, selected_llm_model, is_active_llm, created_at, updated_at)
      VALUES ('openai', NULL, 'gpt-4.1', 1, ${t}, ${t});
    INSERT INTO permissions (uid, keychain_completed) VALUES ('user-1', 1);
  `);
  db.close();
};

const build = async ({ steps, file, seed }) => {
  fs.rmSync(file, { force: true });
  for (const rev of steps) await runReleaseInit({ rev, file });
  if (seed) seed(file);
  const sql = dump(file);
  fs.rmSync(file, { force: true });
  return sql;
};

const main = async () => {
  Date.now = () => FIXED_NOW_MS;
  console.log = () => undefined;
  fs.mkdirSync(work, { recursive: true });
  fs.rmSync(path.join(out, "releases"), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, "releases"), { recursive: true });
  const scratch = path.join(work, "fixture.db");

  const releases = {};
  let previous = null;
  for (const tag of releaseTags()) {
    const sql = await build({ steps: [tag], file: scratch });
    if (sql !== previous?.sql) {
      previous = { sql, name: `${tag}.sql` };
      fs.writeFileSync(path.join(out, "releases", previous.name), sql);
    }
    releases[tag] = previous.name;
  }
  fs.writeFileSync(
    path.join(out, "releases.json"),
    `${JSON.stringify(releases, null, 2)}\n`,
  );

  const latest = releaseTags().at(-1);
  fs.rmSync(path.join(out, "release-client"), { recursive: true, force: true });
  copyReleaseClient({
    rev: latest,
    dir: path.join(out, "release-client", latest),
  });

  const seeded = await build({
    steps: [PRE_RELEASE_DEV, "v1.7.0"],
    file: scratch,
    seed: seedConversations,
  });
  fs.writeFileSync(path.join(out, "seeded-v1.7.0.sql"), seeded);

  const beforePresets = await build({
    steps: [DEV_BEFORE_PRESETS_CHANGE],
    file: scratch,
    seed: seedBeforePresets,
  });
  fs.writeFileSync(path.join(out, "seeded-dev-0.2.4.sql"), beforePresets);
  process.stdout.write(
    `${Object.keys(releases).length} tags, ${new Set(Object.values(releases)).size} distinct schema(s), seeded fixture written to ${out}\n`,
  );
};

void main();
