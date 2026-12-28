"use client";

import { Download } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@whisper/ui/components/dropdown-menu";
import { type Session, type Transcript } from "@/lib/api/types";
import {
  transcriptFile,
  type TranscriptFormat,
} from "@/components/activity/transcript-file";

const URL_LIFETIME_MS = 60_000;

const saveFile = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), URL_LIFETIME_MS);
};

type TranscriptDownloadProps = {
  session: Session;
  transcripts: Transcript[];
};

export function TranscriptDownload({
  session,
  transcripts,
}: TranscriptDownloadProps) {
  const download = (format: TranscriptFormat) =>
    saveFile(transcriptFile({ session, transcripts, format }));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="secondary" />}>
        <Download aria-hidden data-icon="inline-start" />
        Download
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => download("txt")}>
          Text (.txt)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => download("csv")}>
          Spreadsheet (.csv)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
