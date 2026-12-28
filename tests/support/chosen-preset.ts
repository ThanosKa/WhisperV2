import { presetInUse, type Presets } from "@/main/presets/presets";
import type { DefaultPresetId } from "@/main/presets/default-presets";

export const chosenPreset = ({
  id = "meetings",
  personalization = "",
}: {
  id?: DefaultPresetId;
  personalization?: string;
} = {}): Pick<Presets, "current" | "selected"> => ({
  current: () => presetInUse({ id, personalization }),
  selected: () => id,
});
