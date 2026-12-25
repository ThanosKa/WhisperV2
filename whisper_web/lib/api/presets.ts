import { parseResponse, type InferRequestType } from "hono/client";
import { client } from "./client";

const presetById = client.api.presets[":id"];

export const getPresets = () => parseResponse(client.api.presets.$get());

export const updatePreset = async ({
  id,
  data,
}: {
  id: string;
  data: InferRequestType<typeof presetById.$put>["json"];
}): Promise<void> => {
  await parseResponse(presetById.$put({ param: { id }, json: data }));
};
