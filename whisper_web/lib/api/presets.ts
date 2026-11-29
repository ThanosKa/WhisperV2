import { client, userHeader } from "./client";
import type { PromptPreset } from "./types";

export const getPresets = async (): Promise<PromptPreset[]> => {
  const response = await client.api.presets.$get({ header: userHeader() });
  if (!response.ok) throw new Error("Failed to fetch presets");
  return response.json();
};

export const updatePreset = async ({
  id,
  data,
}: {
  id: string;
  data: { title?: string; prompt?: string; append_text?: string };
}): Promise<void> => {
  const response = await client.api.presets[":id"].$put({
    param: { id },
    json: data,
    header: userHeader(),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to update preset: ${response.status} ${errorText}`);
  }
};
