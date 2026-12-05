PRAGMA foreign_keys = OFF;
BEGIN;
CREATE TABLE "users" ("uid" TEXT PRIMARY KEY, "display_name" TEXT NOT NULL, "email" TEXT NOT NULL, "created_at" INTEGER, "auto_update_enabled" INTEGER DEFAULT 1);
INSERT INTO "users" ("uid", "display_name", "email", "created_at", "auto_update_enabled") VALUES ('default_user','Default User','contact@whisper.app',1764547200,1);
CREATE TABLE "sessions" ("id" TEXT PRIMARY KEY, "uid" TEXT NOT NULL, "title" TEXT, "session_type" TEXT DEFAULT 'ask', "started_at" INTEGER, "ended_at" INTEGER, "sync_state" TEXT DEFAULT 'clean', "updated_at" INTEGER);
CREATE TABLE "transcripts" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "start_at" INTEGER, "end_at" INTEGER, "speaker" TEXT, "text" TEXT, "lang" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
CREATE TABLE "ai_messages" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "sent_at" INTEGER, "role" TEXT, "content" TEXT, "tokens" INTEGER, "model" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
CREATE TABLE "summaries" ("session_id" TEXT PRIMARY KEY, "generated_at" INTEGER, "model" TEXT, "text" TEXT, "tldr" TEXT, "bullet_json" TEXT, "action_json" TEXT, "tokens_used" INTEGER, "updated_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
CREATE TABLE "prompt_presets" ("id" TEXT PRIMARY KEY, "uid" TEXT NOT NULL, "title" TEXT NOT NULL, "prompt" TEXT NOT NULL, "is_default" INTEGER NOT NULL, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean', "append_text" TEXT);
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('school','','School','You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.

Whenever a question appears on the user''s screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.

If the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.',1,1764547200,'clean',NULL);
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('meetings','','Meetings','You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.

You help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.',1,1764547200,'clean',NULL);
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('sales','','Sales','You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.

You provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.',1,1764547200,'clean',NULL);
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('recruiting','','Recruiting','You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.

You help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.',1,1764547200,'clean',NULL);
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('customer-support','','Customer Support','You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.

You help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.',1,1764547200,'clean',NULL);
CREATE TABLE "preset_append_overrides" ("preset_id" TEXT NOT NULL, "uid" TEXT NOT NULL, "append_text" TEXT, "updated_at" INTEGER, PRIMARY KEY (preset_id, uid));
CREATE TABLE "provider_settings" ("provider" TEXT NOT NULL, "selected_llm_model" TEXT, "selected_stt_model" TEXT, "is_active_llm" INTEGER DEFAULT 0, "is_active_stt" INTEGER DEFAULT 0, "created_at" INTEGER, "updated_at" INTEGER, PRIMARY KEY (provider));
CREATE TABLE "shortcuts" ("action" TEXT PRIMARY KEY, "accelerator" TEXT NOT NULL, "created_at" INTEGER);
CREATE TABLE "permissions" ("uid" TEXT PRIMARY KEY);
CREATE TABLE "session_insights" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "analysis_round" INTEGER NOT NULL, "payload_json" TEXT NOT NULL, "created_at" INTEGER NOT NULL);
CREATE INDEX idx_session_insights_session ON session_insights (session_id, analysis_round);
COMMIT;
