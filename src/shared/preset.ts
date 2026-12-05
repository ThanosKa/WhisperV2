export type ResolvedPreset = {
  id: string;
  uid: string;
  title: string;
  prompt: string;
  is_default: number;
  created_at: number | null;
  sync_state: string | null;
  append_text: string;
};
