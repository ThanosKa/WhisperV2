import { z } from 'zod';

// A row of `prompt_presets` (src/main/config/schema.ts), as `SELECT *` reads it. Main parses the
// rows with it; Listen's preset picker receives the resolved presets (`listen:listAnalysisPresets`).
export const PresetRowSchema = z.object({
    id: z.string(),
    uid: z.string(),
    title: z.string(),
    prompt: z.string(),
    is_default: z.number(),
    created_at: z.number().nullable(),
    sync_state: z.string().nullable(),
    append_text: z.string().nullable(),
});

export type PresetRow = z.infer<typeof PresetRowSchema>;

// A preset with the user's append text resolved (the per-user override for a default preset).
export const ResolvedPresetSchema = PresetRowSchema.extend({ append_text: z.string() });

export type ResolvedPreset = z.infer<typeof ResolvedPresetSchema>;
