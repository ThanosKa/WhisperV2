import { beforeEach, describe, expect, test, vi } from 'vitest';
import listenService from '../../../src/main/listen/listenService';
import type { CurrentUser } from '../../../src/main/auth/auth';

const { mockSessionRepo, mockTranscriptRepo, mockInsightsRepo, mockAuth, mockSummaryService, SttServiceMock } = vi.hoisted(() => {
    const mockSessionRepo = {
        findLatestUnfinishedListen: vi.fn(),
        end: vi.fn(),
    };
    const mockTranscriptRepo = {
        getAllTranscriptsBySessionId: vi.fn(),
    };
    const mockInsightsRepo = {
        getAllInsightsBySessionId: vi.fn(),
    };
    const mockAuth = {
        currentUser: vi.fn((): CurrentUser => ({ kind: 'signedIn', sessionUuid: 'test-session-uuid', profile: { uid: 'test-user-id' } })),
    };
    const mockSummaryService = {
        setCallbacks: vi.fn(),
        setSessionId: vi.fn(),
        hydrateConversation: vi.fn(),
        hydrateInsights: vi.fn(),
        getCurrentContext: () => ({ analysisProfile: null, selectedPresetId: 'meeting', roleText: '' }),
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

    return { mockSessionRepo, mockTranscriptRepo, mockInsightsRepo, mockAuth, mockSummaryService, SttServiceMock };
});

vi.mock('../../../src/main/db/liveRepositories', () => ({
    liveRepositories: () => ({
        session: {
            findLatestUnfinishedListen: () => mockSessionRepo.findLatestUnfinishedListen(),
            end: (id: string) => mockSessionRepo.end(id),
        },
        stt: {
            getAllTranscriptsBySessionId: (sessionId: string) => mockTranscriptRepo.getAllTranscriptsBySessionId(sessionId),
        },
        summary: {
            getAllInsightsBySessionId: (sessionId: string) => mockInsightsRepo.getAllInsightsBySessionId(sessionId),
        },
    }),
}));

vi.mock('../../../src/main/auth/liveAuth', () => mockAuth);
// WhisperAPP's LLM route, for the summary a finalize asks for.
vi.mock('../../../src/main/llm/llmClient', () => ({ chat: vi.fn(async () => ({ content: '{}' })), stream: vi.fn() }));

vi.mock('../../../src/main/listen/stt/sttService', () => ({ createSttService: SttServiceMock }));

vi.mock('../../../src/main/listen/summary/summaryService', () => ({ createSummaryService: () => mockSummaryService }));

// The windows: the header and Listen windows are open.
const windows = await vi.hoisted(async () => (await import('../../support/windowsRecorder')).createWindowsRecorder({ open: ['header', 'listen'] }));
vi.mock('../../../src/main/window/windowManager', () => ({ windows }));

describe('Crash Recovery - Edge Cases', () => {
    beforeEach(async () => {
        vi.clearAllMocks();
        listenService.strandedSession = null;
        listenService.isRecoveryDismissed = false;
        listenService.currentSessionId = null;
        mockAuth.currentUser.mockReturnValue({ kind: 'signedIn', sessionUuid: 'test-session-uuid', profile: { uid: 'test-user-id' } });

        windows.reset();

        SttServiceMock.mockImplementation(function () {
            return {
                setCallbacks: vi.fn(),
                initializeSttSessions: vi.fn(async () => true),
            };
        });
    });

    test('should ignore session exists but no transcripts', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([]);

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
    });

    test('should handle session exists but DB corrupted (error handling)', async () => {
        mockSessionRepo.findLatestUnfinishedListen.mockImplementation(() => {
            throw new Error('Database corruption');
        });

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
    });

    test('should skip recovery bootstrap before auth', async () => {
        mockAuth.currentUser.mockReturnValue({ kind: 'signedOut' });

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
        expect(mockSessionRepo.findLatestUnfinishedListen).not.toHaveBeenCalled();
    });

    test('should handle recovery with no authenticated user', async () => {
        mockAuth.currentUser.mockReturnValue({ kind: 'signedOut' });

        const result = await listenService.findStrandedSession();

        expect(result).toBeNull();
    });

    test('should handle window not ready when sending recovery data', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Test', timestamp: 1000 }];

        // Window not ready
        windows.close('listen');
        windows.close('header');

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        listenService.strandedSession = await listenService.findStrandedSession();
        await listenService.resumeStrandedSession();

        // Should not throw error, just skip sending to UI
        expect(listenService.strandedSession).toBeNull();
        expect(windows.eventsTo('listen')).toEqual([]);
    });

    test('should block Listen button clicked before recovery resolved', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Test', timestamp: 1000 }];

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        listenService.strandedSession = await listenService.findStrandedSession();

        // Should block and notify header
        expect(listenService.strandedSession).not.toBeNull();
    });

    test('should take latest unfinished session when multiple exist', async () => {
        const latestSession = {
            id: 'session-latest',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(latestSession);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue([{ id: 1, speaker: 'User', text: 'Test', timestamp: 1000 }]);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        const result = await listenService.findStrandedSession();

        expect(result?.session.id).toBe('session-latest');
        expect(mockSessionRepo.findLatestUnfinishedListen).toHaveBeenCalledTimes(1);
    });

    test('should handle recovery prompt dismissed, then crash again', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Test', timestamp: 1000 }];

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        // First detection
        listenService.strandedSession = await listenService.findStrandedSession();
        await listenService.handleRecoveryAction({ action: 'dismiss', sessionId: 'session-123' });

        expect(listenService.isRecoveryDismissed).toBe(true);

        // Crash again - should detect again
        listenService.isRecoveryDismissed = false;
        const secondRecovery = await listenService.findStrandedSession();

        expect(secondRecovery).not.toBeNull();
    });

    test('should handle finalize with incomplete data', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Partial', timestamp: 1000 }];

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        listenService.strandedSession = await listenService.findStrandedSession();
        const result = await listenService.handleRecoveryAction({ action: 'finalize', sessionId: 'session-123' });

        expect(result.success).toBe(true);
        await new Promise(setImmediate);
        expect(mockSessionRepo.end).toHaveBeenCalledWith('session-123');
    });

    test('should clear stranded session immediately after finalize action', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Partial', timestamp: 1000 }];

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        listenService.strandedSession = await listenService.findStrandedSession();

        const result = await listenService.handleRecoveryAction({ action: 'finalize', sessionId: 'session-123' });

        expect(result.success).toBe(true);
        expect(listenService.strandedSession).toBeNull();

        await new Promise(setImmediate);
        expect(mockSessionRepo.end).toHaveBeenCalledWith('session-123');
    });

    test('should handle resume with STT initialization failure', async () => {
        const session = {
            id: 'session-123',
            uid: 'test-user-id',
            session_type: 'listen',
            started_at: Date.now(),
            ended_at: null,
        };

        const transcripts = [{ id: 1, speaker: 'User', text: 'Test', timestamp: 1000 }];

        mockSessionRepo.findLatestUnfinishedListen.mockReturnValue(session);
        mockTranscriptRepo.getAllTranscriptsBySessionId.mockResolvedValue(transcripts);
        mockInsightsRepo.getAllInsightsBySessionId.mockReturnValue([]);

        listenService.strandedSession = await listenService.findStrandedSession();
        vi.mocked(listenService.sttService.initializeSttSessions).mockRejectedValue(new Error('STT init failed'));

        await expect(listenService.resumeStrandedSession()).rejects.toThrow('STT resume failed after retries');
    });
});
