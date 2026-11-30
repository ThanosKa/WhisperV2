import { useRef } from "react";
import {
  createAudioCapture,
  type AudioCapture,
} from "@/renderer/audio/capture";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";

/**
 * The listen window's audio capture: one capture for the window's life, started and stopped by main
 * (`change-listen-capture-state`) and released when the window goes.
 */
export function useAudioCapture(): void {
  const capture = useRef<AudioCapture | null>(null);

  useMountEffect(() => {
    const created = createAudioCapture();
    capture.current = created;
    return () => {
      created.dispose();
      capture.current = null;
    };
  });

  useIpcEvent({
    channel: "change-listen-capture-state",
    listener: ({ status }) => {
      if (status === "stop") capture.current?.stop();
      else void capture.current?.start();
    },
  });
}
