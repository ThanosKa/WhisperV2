import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { SettingsService } from "@/main/settings/settings-service";
import type { DashboardData } from "@/main/webStack/dashboard-data";

const PresetParamSchema = z.object({ id: z.string() });

const UpdatePresetBodySchema = z.object({
  title: z.string().optional(),
  prompt: z.string().optional(),
  append_text: z.string().nullish(),
});

export function presetRoutes({
  data,
  notifyPresetUpdate,
}: {
  data: DashboardData;
  notifyPresetUpdate: SettingsService["notifyPresetUpdate"];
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
