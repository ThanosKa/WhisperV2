PRAGMA foreign_keys = OFF;
BEGIN;
CREATE TABLE "users" ("uid" TEXT PRIMARY KEY, "display_name" TEXT NOT NULL, "email" TEXT NOT NULL, "created_at" INTEGER, "auto_update_enabled" INTEGER DEFAULT 1, "has_migrated_to_firebase" INTEGER DEFAULT 0);
INSERT INTO "users" ("uid", "display_name", "email", "created_at", "auto_update_enabled", "has_migrated_to_firebase") VALUES ('default_user','Default User','contact@pickle.com',1764547200,1,0);
INSERT INTO "users" ("uid", "display_name", "email", "created_at", "auto_update_enabled", "has_migrated_to_firebase") VALUES ('user-1','Ann Example','ann@example.com',1764547200,1,0);
CREATE TABLE "sessions" ("id" TEXT PRIMARY KEY, "uid" TEXT NOT NULL, "title" TEXT, "session_type" TEXT DEFAULT 'ask', "started_at" INTEGER, "ended_at" INTEGER, "sync_state" TEXT DEFAULT 'clean', "updated_at" INTEGER);
INSERT INTO "sessions" ("id", "uid", "title", "session_type", "started_at", "ended_at", "sync_state", "updated_at") VALUES ('s-listen','user-1','Standup','listen',1764547200,1764547500,'clean',1764547500);
CREATE TABLE "transcripts" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "start_at" INTEGER, "end_at" INTEGER, "speaker" TEXT, "text" TEXT, "lang" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "transcripts" ("id", "session_id", "start_at", "end_at", "speaker", "text", "lang", "created_at", "sync_state") VALUES ('t-1','s-listen',1764547205,NULL,'me','Morning, all.',NULL,1764547205,'clean');
CREATE TABLE "ai_messages" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "sent_at" INTEGER, "role" TEXT, "content" TEXT, "tokens" INTEGER, "model" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "ai_messages" ("id", "session_id", "sent_at", "role", "content", "tokens", "model", "created_at", "sync_state") VALUES ('a-1','s-listen',1764547220,'user','Summarise so far',NULL,'unknown',1764547220,'clean');
CREATE TABLE "summaries" ("session_id" TEXT PRIMARY KEY, "generated_at" INTEGER, "model" TEXT, "text" TEXT, "tldr" TEXT, "bullet_json" TEXT, "action_json" TEXT, "tokens_used" INTEGER, "updated_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "summaries" ("session_id", "generated_at", "model", "text", "tldr", "bullet_json", "action_json", "tokens_used", "updated_at", "sync_state") VALUES ('s-listen',1764547500,'comprehensive_summary','','Short standup','["Nothing blocked"]','[]',NULL,1764547500,'clean');
CREATE TABLE "prompt_presets" ("id" TEXT PRIMARY KEY, "uid" TEXT NOT NULL, "title" TEXT NOT NULL, "prompt" TEXT NOT NULL, "is_default" INTEGER NOT NULL, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('school','default_user','School','You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.

Whenever a question appears on the user''s screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.

If the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.',1,1764547200,'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('meetings','default_user','Meetings','You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.

You help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.',1,1764547200,'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('sales','default_user','Sales','You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.

You provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.',1,1764547200,'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('recruiting','default_user','Recruiting','You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.

You help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.',1,1764547200,'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('customer-support','default_user','Customer Support','You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.

You help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.',1,1764547200,'clean');
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state") VALUES ('custom-1','user-1','My calls','Keep it short.',0,1764547200,'clean');
CREATE TABLE "provider_settings" ("provider" TEXT NOT NULL, "api_key" TEXT, "selected_llm_model" TEXT, "selected_stt_model" TEXT, "is_active_llm" INTEGER DEFAULT 0, "is_active_stt" INTEGER DEFAULT 0, "created_at" INTEGER, "updated_at" INTEGER, PRIMARY KEY (provider));
INSERT INTO "provider_settings" ("provider", "api_key", "selected_llm_model", "selected_stt_model", "is_active_llm", "is_active_stt", "created_at", "updated_at") VALUES ('openai',NULL,'gpt-4.1',NULL,1,0,1764547200,1764547200);
CREATE TABLE "shortcuts" ("action" TEXT PRIMARY KEY, "accelerator" TEXT NOT NULL, "created_at" INTEGER);
CREATE TABLE "permissions" ("uid" TEXT PRIMARY KEY, "keychain_completed" INTEGER DEFAULT 0);
INSERT INTO "permissions" ("uid", "keychain_completed") VALUES ('user-1',1);
COMMIT;
