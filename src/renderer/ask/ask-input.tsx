import type { KeyboardEvent, ReactNode, RefObject } from "react";

const BAR =
  "box-border flex shrink-0 origin-bottom items-center gap-2 bg-transparent transition-[opacity,transform] duration-(--transition-duration-old-instant) ease-css-in-out";

const USE_SCREEN =
  "flex h-8 cursor-pointer items-center justify-center rounded-old-3xl border-2 border-solid px-2 py-0 font-helvetica text-old-small font-medium select-none transition-all duration-(--transition-duration-old-overlay) ease-css";

const SUBMIT =
  "ml-2 flex h-8 cursor-pointer items-center overflow-hidden rounded-old-md border-none bg-white-a0 px-2.5 py-0 font-helvetica text-old-small font-medium text-old-foreground shadow-none transition-[background] hover:bg-old-border";

export function AskInput({
  inputRef,
  visible,
  hasResponse,
  useScreenCapture,
  picker,
  onSend,
  onToggleScreenCapture,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  visible: boolean;
  hasResponse: boolean;
  useScreenCapture: boolean;
  picker: ReactNode;
  onSend: () => void;
  onToggleScreenCapture: () => void;
}) {
  const sendOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key !== "Enter") return;
    const plain = !event.shiftKey && !event.metaKey && !event.ctrlKey;
    const withModifier = event.metaKey || event.ctrlKey;
    if (!plain && !withModifier) return;
    event.preventDefault();
    onSend();
  };

  const shown = `h-10 px-5 py-3 ${hasResponse ? "border-t border-white-a15" : ""}`;
  const folded = "h-0 overflow-hidden p-0 opacity-0 [transform:scaleY(0)]";

  return (
    <div className={`${BAR} ${visible ? shown : folded}`}>
      <input
        ref={inputRef}
        type="text"
        className={`flex-1 border-none bg-transparent p-0 font-helvetica text-reading font-normal text-old-foreground outline-none placeholder:text-white-a50 ${hasResponse ? "" : "motion-safe:placeholder:animate-ask-text-pulse"}`}
        placeholder="Ask anything"
        onKeyDown={sendOnEnter}
      />
      {picker}
      <button
        type="button"
        className={`${USE_SCREEN} ${
          useScreenCapture
            ? "border-blue-4a9eff bg-blue-4a9eff-a10 text-blue-6bb6ff shadow-glow hover:border-blue-4dabf7 hover:bg-blue-4a9eff-a15 hover:text-blue-74c0fc hover:shadow-glow-strong"
            : "border-gray-102 bg-gray-102-a30 text-gray-204 shadow-none opacity-50 hover:border-gray-119 hover:bg-gray-102-a40 hover:text-gray-221 hover:opacity-70"
        }`}
        onClick={onToggleScreenCapture}
      >
        Use Screen
      </button>
      <button type="button" className={SUBMIT} onClick={onSend}>
        <span className="mr-2 flex h-full items-center">Submit</span>
        <span className="flex size-4.5 items-center justify-center rounded-icon bg-old-border">
          {" "}
          ↵{" "}
        </span>
      </button>
    </div>
  );
}
