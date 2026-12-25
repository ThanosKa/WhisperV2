import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { PERSONALIZATION_LIMIT } from "@/shared/preset";
import type { Presets } from "@/main/presets/presets";
import type { DashboardData } from "@/main/dashboard/dashboard-data";

const PresetParamSchema = z.object({ id: z.string() });

const UpdatePresetBodySchema = z.object({
  title: z.string().optional(),
  prompt: z.string().optional(),
  append_text: z.string().max(PERSONALIZATION_LIMIT).nullish(),
});

export function presetRoutes({
  data,
  notifyPresetUpdate,
}: {
  data: DashboardData;
  notifyPresetUpdate: Presets["notifyPresetUpdate"];
}) {
  return new Hono()
    .get("/", (c) => c.json(data.presets(), 200))
    .put(
      "/:id",
      zValidator("param", PresetParamSchema),
      zValidator("json", UpdatePresetBodySchema),
      (c) => {
        const { id } = c.req.valid("param");
        const changes = c.req.valid("json");
        if (!data.presets().some((preset) => preset.id === id)) {
          return c.json({ error: "Preset not found" }, 404);
        }
        data.updatePreset({ id, changes });
        notifyPresetUpdate({
          action: "updated",
          presetId: id,
          title: changes.title ?? null,
        });
        return c.json({ message: "Preset updated successfully" }, 200);
      },
    );
}
