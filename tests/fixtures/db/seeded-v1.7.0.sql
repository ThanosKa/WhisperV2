PRAGMA foreign_keys = OFF;
BEGIN;
CREATE TABLE "users" ("uid" TEXT PRIMARY KEY, "display_name" TEXT NOT NULL, "email" TEXT NOT NULL, "created_at" INTEGER, "auto_update_enabled" INTEGER DEFAULT 1);
INSERT INTO "users" ("uid", "display_name", "email", "created_at", "auto_update_enabled") VALUES ('default_user','Default User','contact@whisper.app',1764547200,1);
INSERT INTO "users" ("uid", "display_name", "email", "created_at", "auto_update_enabled") VALUES ('user-1','Ann Example','ann@example.com',1764547200,0);
CREATE TABLE "sessions" ("id" TEXT PRIMARY KEY, "uid" TEXT NOT NULL, "title" TEXT, "session_type" TEXT DEFAULT 'ask', "started_at" INTEGER, "ended_at" INTEGER, "sync_state" TEXT DEFAULT 'clean', "updated_at" INTEGER);
INSERT INTO "sessions" ("id", "uid", "title", "session_type", "started_at", "ended_at", "sync_state", "updated_at") VALUES ('s-listen','user-1','Weekly sync','listen',1764547200,1764547800,'clean',1764547800);
INSERT INTO "sessions" ("id", "uid", "title", "session_type", "started_at", "ended_at", "sync_state", "updated_at") VALUES ('s-ask','user-1','Ask about "quotes" and ''apostrophes''','ask',1764547900,1764547960,'clean',1764547960);
INSERT INTO "sessions" ("id", "uid", "title", "session_type", "started_at", "ended_at", "sync_state", "updated_at") VALUES ('s-stranded','default_user',NULL,'listen',1764548000,NULL,'clean',1764548010);
CREATE TABLE "transcripts" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "start_at" INTEGER, "end_at" INTEGER, "speaker" TEXT, "text" TEXT, "lang" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "transcripts" ("id", "session_id", "start_at", "end_at", "speaker", "text", "lang", "created_at", "sync_state") VALUES ('t-1','s-listen',1764547205,NULL,'me','Hello, can everyone hear me?',NULL,1764547205,'clean');
INSERT INTO "transcripts" ("id", "session_id", "start_at", "end_at", "speaker", "text", "lang", "created_at", "sync_state") VALUES ('t-2','s-listen',1764547209,NULL,'them','Yes — loud and clear. Καλημέρα!',NULL,1764547209,'clean');
INSERT INTO "transcripts" ("id", "session_id", "start_at", "end_at", "speaker", "text", "lang", "created_at", "sync_state") VALUES ('t-3','s-stranded',1764548001,NULL,'me','Recording before a crash',NULL,1764548001,'clean');
CREATE TABLE "ai_messages" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "sent_at" INTEGER, "role" TEXT, "content" TEXT, "tokens" INTEGER, "model" TEXT, "created_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "ai_messages" ("id", "session_id", "sent_at", "role", "content", "tokens", "model", "created_at", "sync_state") VALUES ('a-1','s-ask',1764547901,'user','What did we decide?',NULL,'unknown',1764547901,'clean');
INSERT INTO "ai_messages" ("id", "session_id", "sent_at", "role", "content", "tokens", "model", "created_at", "sync_state") VALUES ('a-2','s-ask',1764547905,'assistant','You decided to ship on Friday.',NULL,'unknown',1764547905,'clean');
CREATE TABLE "summaries" ("session_id" TEXT PRIMARY KEY, "generated_at" INTEGER, "model" TEXT, "text" TEXT, "tldr" TEXT, "bullet_json" TEXT, "action_json" TEXT, "tokens_used" INTEGER, "updated_at" INTEGER, "sync_state" TEXT DEFAULT 'clean');
INSERT INTO "summaries" ("session_id", "generated_at", "model", "text", "tldr", "bullet_json", "action_json", "tokens_used", "updated_at", "sync_state") VALUES ('s-listen',1764547800,'comprehensive_summary','','Ship on Friday','["Ship on Friday"]','["Send notes"]',NULL,1764547800,'clean');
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
INSERT INTO "prompt_presets" ("id", "uid", "title", "prompt", "is_default", "created_at", "sync_state", "append_text") VALUES ('custom-1','user-1','My interviews','Ask about salary last.',0,1764547200,'dirty','Be brief.');
CREATE TABLE "preset_append_overrides" ("preset_id" TEXT NOT NULL, "uid" TEXT NOT NULL, "append_text" TEXT, "updated_at" INTEGER, PRIMARY KEY (preset_id, uid));
INSERT INTO "preset_append_overrides" ("preset_id", "uid", "append_text", "updated_at") VALUES ('sales','user-1','Mention the discount.',1764547200);
INSERT INTO "preset_append_overrides" ("preset_id", "uid", "append_text", "updated_at") VALUES ('meetings','default_user','Signed-out note.',1764547200);
CREATE TABLE "provider_settings" ("provider" TEXT NOT NULL, "api_key" TEXT, "selected_llm_model" TEXT, "selected_stt_model" TEXT, "is_active_llm" INTEGER DEFAULT 0, "is_active_stt" INTEGER DEFAULT 0, "created_at" INTEGER, "updated_at" INTEGER, PRIMARY KEY (provider));
INSERT INTO "provider_settings" ("provider", "api_key", "selected_llm_model", "selected_stt_model", "is_active_llm", "is_active_stt", "created_at", "updated_at") VALUES ('openai',NULL,'gpt-4.1',NULL,1,0,1764547200,1764547200);
CREATE TABLE "shortcuts" ("action" TEXT PRIMARY KEY, "accelerator" TEXT NOT NULL, "created_at" INTEGER);
INSERT INTO "shortcuts" ("action", "accelerator", "created_at") VALUES ('toggleVisibility','CommandOrControl+\',1764547200);
CREATE TABLE "permissions" ("uid" TEXT PRIMARY KEY, "keychain_completed" INTEGER DEFAULT 0);
INSERT INTO "permissions" ("uid", "keychain_completed") VALUES ('user-1',1);
CREATE TABLE "session_insights" ("id" TEXT PRIMARY KEY, "session_id" TEXT NOT NULL, "analysis_round" INTEGER NOT NULL, "payload_json" TEXT NOT NULL, "created_at" INTEGER NOT NULL);
INSERT INTO "session_insights" ("id", "session_id", "analysis_round", "payload_json", "created_at") VALUES ('i-1','s-listen',1,'{"summary":["Intro"]}',1764547260);
INSERT INTO "session_insights" ("id", "session_id", "analysis_round", "payload_json", "created_at") VALUES ('i-2','s-listen',2,'{"summary":["Ship on Friday"]}',1764547320);
CREATE INDEX idx_session_insights_session ON session_insights (session_id, analysis_round);
COMMIT;
