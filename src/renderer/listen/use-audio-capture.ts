import { useRef } from "react";
import {
  capturePlatform,
  createAudioCapture,
  type AudioCapture,
} from "@/renderer/audio/capture";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";

export function useAudioCapture(): void {
  const capture = useRef<AudioCapture | null>(null);

  useMountEffect(() => {
    const created = createAudioCapture({
      platform: capturePlatform(window.api.platform),
      media: navigator.mediaDevices,
    });
    capture.current = created;
    return () => {
      created.dispose();
      capture.current = null;
    };
  });

  useIpcEvent({
    channel: "listen:change-capture-state",
    listener: ({ status }) => {
      if (status === "stop") capture.current?.stop();
      else void capture.current?.start();
    },
  });
}
