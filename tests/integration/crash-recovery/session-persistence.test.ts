import { beforeEach, describe, expect, test, vi } from 'vitest';
import listenService from '../../../src/main/listen/listenService';
import type { CurrentUser } from '../../../src/main/auth/auth';

const { mockSessionRepo, mockTranscriptRepo, mockAuth, mockSummaryService, SttServiceMock } = vi.hoisted(() => {
    const mockSessionRepo = {
        findLatestUnfinishedListen: vi.fn(),
        end: vi.fn(),
        endAllActiveSessions: vi.fn(),
        create: vi.fn(),
    };
    const mockTranscriptRepo = {
        getAllTranscriptsBySessionId: vi.fn(async (): Promise<unknown[]> => []),
    };
    const mockAuth = {
        currentUser: vi.fn((): CurrentUser => ({ kind: 'signedIn', sessionUuid: 'test-session-uuid', profile: { uid: 'test-user-id' } })),
    };
    const mockSummaryService = {
        setCallbacks: vi.fn(),
        setSessionId: vi.fn(),
        hydrateConversation: vi.fn(),
        hydrateInsights: vi.fn(),
        getCurrentContext: () => ({ analysisProfile: null, selectedPresetId: null, roleText: '' }),
    };
    // listenService builds its STT service when the module loads, so the stand-in needs a working
    // implementation from the start; each test sets its own again.
    const SttServiceMock = vi.fn(function SttService(): Record<string, unknown> {
        return {
            setCallbacks: vi.fn(),
            initializeSttSessions: vi.fn(async () => true),
            closeSessions: vi.fn(async () => true),
        };
    });

    return { mockSessionRepo, mockTranscriptRepo, mockAuth, mockSummaryService, SttServiceMock };
});

vi.mock('../../../src/main/db/liveRepositories', () => ({
    liveRepositories: () => ({
        session: {
            findLatestUnfinishedListen: () => mockSessionRepo.findLatestUnfinishedListen(),
            end: (id: string) => mockSessionRepo.end(id),
            endAllActiveSessions: () => mockSessionRepo.endAllActiveSessions(),
        },
        stt: {
            getAllTranscriptsBySessionId: () => mockTranscriptRepo.getAllTranscriptsBySessionId(),
        },
        summary: {
            getAllInsightsBySessionId: vi.fn(() => []),
        },
    }),
}));

vi.mock('../../../src/main/auth/liveAuth', () => mockAuth);

vi.mock('../../../src/main/listen/stt/sttService', () => ({ createSttService: SttServiceMock }));

vi.mock('../../../src/main/listen/summary/summaryService', () => ({ createSummaryService: () => mockSummaryService }));

// The windows: the header and Listen windows are open.
const windows = await vi.hoisted(async () => (await import('../../support/windowsRecorder')).createWindowsRecorder({ open: ['header', 'listen'] }));
vi.mock('../../../src/main/window/windowManager', () => ({ windows }));

describe('Crash Recovery - Session Persistence', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        listenService.strandedSession = null;
        listenService.isRecoveryDismissed = false;
        listenService.currentSessionId = null;
        mockAuth.currentUser.mockReturnValue({ kind: 'signedIn', sessionUuid: 'test-session-uuid', profile: { uid: 'test-user-id' } });

        SttServiceMock.mockImplementation(function () {
            return {
                setCallbacks: vi.fn(),
                initializeSttSessions: vi.fn(async () => true),
                closeSessions: vi.fn(async () => true),
            };
        });
    });

    test('should persist session on app close (not ended)', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([
            { id: 1, speaker: 'User', text: 'Recovered line', timestamp: Date.now() },
        ]);

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);

        const result = await listenService.findStrandedSession();

        expect(result).not.toBeNull();
        expect(result?.session.id).toBe('session-123');
        expect(result?.session.ended_at).toBeNull();
    });

    test('should NOT persist session on explicit "Done" click', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: Date.now(), // Session was explicitly ended
        };

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(null);

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
    });

    test('should persist session on crash mid-transcription', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now() - 60000, // Started 1 minute ago
            ended_at: null,
        };

        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([
            { id: 1, speaker: 'User', text: 'First transcript', timestamp: Date.now() },
            { id: 2, speaker: 'User', text: 'Second transcript', timestamp: Date.now() },
        ]);

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);

        const result = await listenService.findStrandedSession();

        expect(result).not.toBeNull();
        expect(result?.transcripts).toHaveLength(2);
        expect(result?.session.ended_at).toBeNull();
    });

    test('should handle session persisted with no transcripts (edge case)', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([]);

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull(); // Should ignore sessions without transcripts
    });

    test('should recover only latest unfinished session when multiple exist', async () => {
        const latestSession = {
            id: 'session-latest',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(latestSession);

        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([{ id: 1, speaker: 'User', text: 'Test', timestamp: Date.now() }]);

        const result = await listenService.findStrandedSession();

        expect(result).not.toBeNull();
        expect(result?.session.id).toBe('session-latest');
        expect(mockSessionRepo.findLatestUnfinishedListen).toHaveBeenCalledTimes(1);
    });

    test('should clear sessions on explicit sign-out', async () => {
        mockAuth.currentUser.mockReturnValue({ kind: 'signedOut' });

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
        expect(mockSessionRepo.findLatestUnfinishedListen).not.toHaveBeenCalled();
    });
});
