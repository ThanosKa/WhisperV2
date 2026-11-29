import { z } from "zod";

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

export const ResolvedPresetSchema = PresetRowSchema.extend({
  append_text: z.string(),
});

export type ResolvedPreset = z.infer<typeof ResolvedPresetSchema>;
