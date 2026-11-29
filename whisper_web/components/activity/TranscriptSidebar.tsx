'use client';

import { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MessageBubble } from './MessageBubble';
import { type Transcript, type AiMessage } from '@/lib/api/types';

interface UsageEntry {
    question: AiMessage;
    answer?: AiMessage | undefined;
}

interface TranscriptSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    transcripts: Transcript[];
    aiMessages: AiMessage[];
}

export function TranscriptSidebar({ isOpen, onClose, transcripts, aiMessages }: TranscriptSidebarProps) {
    const [speakerFilter, setSpeakerFilter] = useState<string>('all');

    const speakerOptions = useMemo(() => {
        const uniqueSpeakers = new Set<string>();
        for (const transcript of transcripts) {
            if (transcript.speaker) uniqueSpeakers.add(transcript.speaker);
        }
        return [
            { value: 'all', label: 'All speakers' },
            ...[...uniqueSpeakers].map(speaker => ({ value: speaker, label: speaker })),
        ];
    }, [transcripts]);

    const usageEntries = useMemo<UsageEntry[]>(() => {
        const entries: UsageEntry[] = [];
        for (let index = 0; index < aiMessages.length; index += 1) {
            const current = aiMessages[index];
            if (!current || current.role !== 'user') continue;

            const nextMessage = aiMessages[index + 1];
            const answer = nextMessage?.role === 'assistant' ? nextMessage : undefined;

            entries.push({ question: current, answer });
        }
        return entries;
    }, [aiMessages]);

    const filteredTranscripts = useMemo(() => {
        if (speakerFilter === 'all') return transcripts;
        return transcripts.filter(item => item.speaker?.toLowerCase() === speakerFilter.toLowerCase());
    }, [transcripts, speakerFilter]);

    return (
        <Drawer open={isOpen} onOpenChange={onClose} swipeDirection="right">
            <DrawerContent className="w-full sm:w-[600px] flex flex-col gap-0 p-0">
                <DrawerHeader className="border-b border-slate-200 px-6 py-4">
                    <div>
                        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Session</p>
                        <DrawerTitle className="text-base font-semibold text-slate-900 mt-1">Activity Timeline</DrawerTitle>
                    </div>
                </DrawerHeader>

                <Tabs defaultValue="transcript" className="flex flex-col flex-1 gap-0 overflow-hidden">
                    <div className="border-b border-slate-200 px-6 flex items-center justify-between gap-4">
                        <TabsList className="bg-transparent rounded-none border-0 data-[orientation=horizontal]:border-b-0 p-0 h-auto gap-0">
                            <TabsTrigger
                                value="transcript"
                                className="rounded-none px-0 py-3 text-sm font-medium text-slate-600 data-active:text-slate-900 mr-6"
                            >
                                Transcript ({transcripts.length})
                            </TabsTrigger>
                            <TabsTrigger
                                value="usage"
                                className="rounded-none px-0 py-3 text-sm font-medium text-slate-600 data-active:text-slate-900"
                            >
                                Usage ({usageEntries.length})
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="transcript" className="m-0">
                            {speakerOptions.length > 1 && (
                                <Select items={speakerOptions} value={speakerFilter} onValueChange={value => setSpeakerFilter(value ?? 'all')}>
                                    <SelectTrigger className="w-[140px] h-8 text-xs border-slate-200">
                                        <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" />
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {speakerOptions.map(option => (
                                            <SelectItem key={option.value} value={option.value} className="text-xs">
                                                {option.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </TabsContent>
                    </div>

                    <div className="flex-1 overflow-y-auto">
                        <TabsContent value="transcript" className="m-0 p-6 space-y-3">
                            {filteredTranscripts.length > 0 ? (
                                filteredTranscripts.map(item => (
                                    <MessageBubble key={item.id} content={item.text} speaker={item.speaker} timestamp={item.start_at} isTranscript />
                                ))
                            ) : (
                                <p className="text-center text-sm text-slate-400 py-8">No transcript entries for this selection.</p>
                            )}
                        </TabsContent>

                        <TabsContent value="usage" className="m-0 p-6 space-y-4">
                            {usageEntries.length > 0 ? (
                                usageEntries.map(entry => (
                                    <div key={entry.question.id} className="space-y-3">
                                        <MessageBubble
                                            content={entry.question.content}
                                            role={entry.question.role}
                                            timestamp={entry.question.sent_at}
                                        />
                                        {entry.answer && (
                                            <MessageBubble content={entry.answer.content} role={entry.answer.role} timestamp={entry.answer.sent_at} />
                                        )}
                                    </div>
                                ))
                            ) : (
                                <p className="text-center text-sm text-slate-400 py-8">No usage events recorded.</p>
                            )}
                        </TabsContent>
                    </div>
                </Tabs>
            </DrawerContent>
        </Drawer>
    );
}
