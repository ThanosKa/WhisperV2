import fs from 'fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { startFakeRelay, type FakeRelay } from '../../support/fakeRelay';
import type { WindowName } from '../../../src/main/window/windowManager';
import type { CurrentUser } from '../../../src/main/auth/auth';
import Store from 'electron-store';

// Listen end to end in main: the real ListenService, SttService and SummaryService, the real
// repositories on an in-memory SQLite database, and a local fake of the STT relay. Only what cannot
// run here is replaced: the signed-in user (WhisperAPP), the LLM route (WhisperAPP) and the windows,
// by the `windows` recorder with the header and Listen windows open.

const { signedIn, fakeAuth, chat } = vi.hoisted(() => {
    const signedIn: CurrentUser = { kind: 'signedIn', sessionUuid: 'desktop-session-uuid', profile: { uid: 'user-1' } };
    const fakeAuth: { user: CurrentUser } = { user: signedIn };
    return { signedIn, fakeAuth, chat: vi.fn(async (): Promise<{ content: string }> => ({ content: '{}' })) };
});

vi.mock('../../../src/main/auth/liveAuth', () => ({ currentUser: () => fakeAuth.user }));
const windows = await vi.hoisted(async () => (await import('../../support/windowsRecorder')).createWindowsRecorder({ open: ['header', 'listen'] }));
vi.mock('../../../src/main/window/windowManager', () => ({ windows }));
vi.mock('../../../src/main/llm/llmClient', () => ({ chat, stream: vi.fn() }));

type Modules = {
    listenService: typeof import('../../../src/main/listen/listenService').default;
    sqliteClient: typeof import('../../../src/main/db/sqliteClient').default;
    liveRepositories: typeof import('../../../src/main/db/liveRepositories').liveRepositories;
    createSettingsService: typeof import('../../../src/main/settings/settingsService').createSettingsService;
    createSettingsRepository: typeof import('../../../src/main/settings/settingsRepository').createSettingsRepository;
    provideLiveSettings: typeof import('../../../src/main/settings/liveSettings').provideLiveSettings;
};

let relay: FakeRelay;
let m: Modules;

const sentTo = (window: WindowName, channel: string): unknown[] =>
    windows
        .eventsTo(window)
        .filter(([sent]) => sent === channel)
        .map(([, payload]) => payload);

// The app's socket reports its close a moment after the relay sees it.
const settle = () => new Promise(resolve => setTimeout(resolve, 50));

const lastResult = () => sentTo('header', 'listen:changeSessionResult').at(-1);

const currentSessionId = (): string => {
    const { sessionId } = m.listenService.getCurrentSessionData();
    if (typeof sessionId !== 'string') throw new Error('No listen session');
    return sessionId;
};

beforeAll(async () => {
    relay = await startFakeRelay();
    // sttService reads the relay URL when it loads, so the modules load after the relay is up.
    vi.stubEnv('STT_RELAY_URL', relay.url);
    const [listen, sqlite, repositories, settings, settingsRepository, liveSettings] = await Promise.all([
        import('../../../src/main/listen/listenService'),
        import('../../../src/main/db/sqliteClient'),
        import('../../../src/main/db/liveRepositories'),
        import('../../../src/main/settings/settingsService'),
        import('../../../src/main/settings/settingsRepository'),
        import('../../../src/main/settings/liveSettings'),
    ]);
    m = {
        listenService: listen.default,
        sqliteClient: sqlite.default,
        liveRepositories: repositories.liveRepositories,
        createSettingsService: settings.createSettingsService,
        createSettingsRepository: settingsRepository.createSettingsRepository,
        provideLiveSettings: liveSettings.provideLiveSettings,
    };
});

afterAll(async () => {
    await relay.stop();
    vi.unstubAllEnvs();
});

beforeEach(() => {
    m.sqliteClient.connect(':memory:');
    m.sqliteClient.initTables();
    // The real settingsService, handed to Listen as the composition root does (until ticket 08).
    m.provideLiveSettings(
        m.createSettingsService({
            store: new Store(),
            repository: m.createSettingsRepository({ db: m.sqliteClient.getDb() }),
            currentUser: () => fakeAuth.user,
            windows,
        })
    );
    windows.reset();
    relay.connections.length = 0;
    relay.onOpen = connection => connection.send({ type: 'CONNECTED', provider: 'soniox', sessionId: 'relay-session' });
});

afterEach(async () => {
    await m.listenService.sttService.closeSessions();
    // The app's socket reports its close a moment later; let that land before the next test opens
    // a new one, or its close handler would clear the new connection's state. A socket the app lost
    // track of (see the retry test) is closed from the relay's side.
    relay.connections.forEach(connection => connection.terminate());
    await Promise.all(relay.connections.map(connection => connection.closed));
    await new Promise(resolve => setTimeout(resolve, 20));
    m.listenService.currentSessionId = null;
    m.listenService.strandedSession = null;
    m.listenService.isRecoveryDismissed = false;
    m.listenService.summaryService.resetConversationHistory();
    await m.listenService.summaryService.setAnalysisPreset({ presetId: null });
    m.sqliteClient.close();
});

describe('Listen button', () => {
    test('Listen opens the relay, starts a listen session and tells both windows', async () => {
        await m.listenService.handleListenRequest('Listen');

        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });
        expect(sentTo('listen', 'change-listen-capture-state')).toContainEqual({ status: 'start' });
        expect(sentTo('listen', 'session-state-changed')).toContainEqual({ isActive: true, mode: 'start' });
        expect(windows.requests).toContainEqual({ method: 'setVisibility', window: 'listen', visible: true });

        const connection = relay.latest();
        expect(connection.headers['x-session-uuid']).toBe('desktop-session-uuid');
        expect(connection.received[0]).toMatchObject({ type: 'OPEN', streams: ['me', 'them'] });

        const session = m.liveRepositories().session.getById(currentSessionId());
        expect(session).toMatchObject({ uid: 'user-1', session_type: 'listen', ended_at: null });
        expect(m.listenService.isSessionActive()).toBe(true);
    });

    test('Stop pauses capture and keeps the relay; Resume restarts capture', async () => {
        await m.listenService.handleListenRequest('Listen');

        await m.listenService.handleListenRequest('Stop');
        expect(lastResult()).toEqual({ success: true, nextStatus: 'paused' });
        expect(sentTo('listen', 'session-state-changed')).toContainEqual({ isActive: false, mode: 'pause' });
        expect(m.listenService.isSessionActive()).toBe(true);

        await m.listenService.handleListenRequest('Resume');
        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });
        expect(sentTo('listen', 'session-state-changed')).toContainEqual({ isActive: true, mode: 'resume' });
    });

    test('Listen during an active session reopens the window without a new relay connection', async () => {
        await m.listenService.handleListenRequest('Listen');
        const sessionId = m.listenService.getCurrentSessionData().sessionId;

        await m.listenService.handleListenRequest('Listen');

        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });
        expect(relay.connections).toHaveLength(1);
        expect(m.listenService.getCurrentSessionData().sessionId).toBe(sessionId);
    });

    test('Done closes the relay, ends the session and saves the meeting summary from the LLM', async () => {
        chat.mockResolvedValue({
            content: '```json\n{"title":"Quarterly planning","summary":"We planned Q3.","key_topics":["budget"],"action_items":["Send deck"]}\n```',
        });
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();
        relay.latest().send({ type: 'PARTIAL', stream: 'me', text: 'Let us plan the third quarter' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'me' });
        await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(1));
        const connection = relay.latest();

        await m.listenService.handleListenRequest('Done');

        expect(lastResult()).toEqual({ success: true, nextStatus: 'beforeSession' });
        expect(sentTo('listen', 'session-state-changed')).toContainEqual({ isActive: false, mode: 'end' });
        await vi.waitFor(() => expect(connection.received.map(message => message.type)).toContain('CLOSE'));
        expect(m.listenService.isSessionActive()).toBe(false);
        expect(m.listenService.getConversationHistory()).toEqual([]);
        expect(m.liveRepositories().session.getById(sessionId)?.ended_at).toEqual(expect.any(Number));

        await vi.waitFor(() => expect(m.liveRepositories().session.getById(sessionId)?.title).toBe('Quarterly planning'));
        expect(chat).toHaveBeenCalledWith({
            profile: 'comprehensive_summary',
            userContent: '',
            context: { transcript: 'Me: Let us plan the third quarter' },
        });
        expect(m.liveRepositories().summary.getSummaryBySessionId(sessionId)).toMatchObject({
            tldr: 'We planned Q3.',
            bullet_json: '["budget"]',
            action_json: '["Send deck"]',
            model: 'comprehensive_summary',
        });
    });

    test('Done saves a fallback summary when the LLM answer is not JSON', async () => {
        chat.mockResolvedValue({ content: 'Sorry, I cannot help with that.' });
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();
        relay.latest().send({ type: 'PARTIAL', stream: 'them', text: 'Hello there everyone' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'them' });
        await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(1));

        await m.listenService.handleListenRequest('Done');

        await vi.waitFor(() => expect(m.liveRepositories().summary.getSummaryBySessionId(sessionId)).not.toBeNull());
        expect(m.liveRepositories().summary.getSummaryBySessionId(sessionId)).toMatchObject({
            tldr: 'Meeting transcript analysis completed. 1 conversation turns recorded.',
            text: 'Sorry, I cannot help with that.',
            bullet_json: '["Meeting recorded"]',
            action_json: '[]',
        });
    });

    test('an unknown button text is rejected and reported to the header', async () => {
        await expect(m.listenService.handleListenRequest('Pause')).rejects.toThrow('unknown listenButtonText: Pause');
        expect(lastResult()).toEqual({ success: false });
    });
});

describe('Starting a session', () => {
    test('retries the relay after an error and starts once it connects', async () => {
        let attempts = 0;
        relay.onOpen = connection => {
            attempts += 1;
            if (attempts === 1) connection.send({ type: 'ERROR', code: 'UPSTREAM_UNAVAILABLE', message: 'Soniox down' });
            else connection.send({ type: 'CONNECTED' });
        };

        await m.listenService.handleListenRequest('Listen');

        expect(attempts).toBe(2);
        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });
        expect(sentTo('listen', 'change-listen-capture-state')).toContainEqual({ status: 'start' });
    });

    test('fails without a signed-in desktop session and leaves the header before the session', async () => {
        fakeAuth.user = { kind: 'signedOut' };
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            const request = m.listenService.handleListenRequest('Listen');
            await vi.runAllTimersAsync();
            await request;
        } finally {
            vi.useRealTimers();
            fakeAuth.user = signedIn;
        }

        expect(lastResult()).toEqual({ success: false, nextStatus: 'beforeSession' });
        expect(sentTo('listen', 'change-listen-capture-state')).not.toContainEqual({ status: 'start' });
        expect(relay.connections).toHaveLength(0);
    });
});

describe('Restarting fast', () => {
    test('a quick Done then Listen keeps the new session when the old socket closes late', async () => {
        await m.listenService.handleListenRequest('Listen');
        const old = relay.latest();
        old.holdIncoming();

        await m.listenService.handleListenRequest('Done');
        await m.listenService.handleListenRequest('Listen');
        const fresh = relay.latest();
        expect(fresh).not.toBe(old);
        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });

        old.releaseIncoming();
        await old.closed;
        await settle();

        expect(m.listenService.isSessionActive()).toBe(true);
        expect(await m.listenService.handleSendMicAudioContent({ data: 'CCCC', mimeType: undefined })).toEqual({ success: true });
        await vi.waitFor(() => expect(fresh.received).toContainEqual(expect.objectContaining({ type: 'AUDIO', stream: 'me', data: 'CCCC' })));
    });

    test('a relay retry keeps the new connection when the failed socket closes late', async () => {
        let attempts = 0;
        relay.onOpen = connection => {
            attempts += 1;
            if (attempts > 1) {
                connection.send({ type: 'CONNECTED' });
                return;
            }
            connection.send({ type: 'ERROR', code: 'UPSTREAM_UNAVAILABLE', message: 'Soniox down' });
            connection.holdIncoming();
        };

        await m.listenService.handleListenRequest('Listen');
        const [failed, fresh] = relay.connections;
        if (!failed || !fresh) throw new Error('Expected two relay connections');
        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });

        failed.releaseIncoming();
        await failed.closed;
        await settle();

        expect(m.listenService.isSessionActive()).toBe(true);
        expect(await m.listenService.handleSendMicAudioContent({ data: 'DDDD', mimeType: undefined })).toEqual({ success: true });
        await vi.waitFor(() => expect(fresh.received).toContainEqual(expect.objectContaining({ type: 'AUDIO', stream: 'me', data: 'DDDD' })));
    });
});

describe('Live transcription', () => {
    test('relay partials go to the window, and a completed turn is saved and shown as final', async () => {
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();

        relay.latest().send({ type: 'PARTIAL', stream: 'them', text: 'How is the' });
        relay.latest().send({ type: 'PARTIAL', stream: 'them', text: 'How is the project going' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'them' });

        await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(1));
        const updates = sentTo('listen', 'stt-update');
        expect(updates).toContainEqual(expect.objectContaining({ speaker: 'Them', text: 'How is the', isPartial: true, isFinal: false }));
        expect(updates.at(-1)).toMatchObject({ speaker: 'Them', text: 'How is the project going', isPartial: false, isFinal: true });
        expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)[0]).toMatchObject({
            session_id: sessionId,
            speaker: 'Them',
            text: 'How is the project going',
        });
        expect(m.listenService.getConversationHistory()).toEqual(['them: How is the project going']);
    });

    test('noise and very short turns are not saved', async () => {
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();

        relay.latest().send({ type: 'PARTIAL', stream: 'me', text: '<noise>' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'me' });
        relay.latest().send({ type: 'PARTIAL', stream: 'me', text: 'ok' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'me' });
        relay.latest().send({ type: 'PARTIAL', stream: 'them', text: 'Sounds good to me' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'them' });

        await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(1));
        expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)[0]).toMatchObject({ speaker: 'Them', text: 'Sounds good to me' });
        expect(sentTo('listen', 'stt-update')).not.toContainEqual(expect.objectContaining({ text: '<noise>' }));
    });

    test('relay messages that are not JSON, or events Listen does not use, are ignored', async () => {
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();

        relay.latest().sendRaw('not json');
        relay.latest().send({ type: 'QUOTA', quotaStatus: { remaining: 10 } });
        relay.latest().send({ type: 'USAGE', stream: 'me', promptTokens: 3, candidateTokens: 4 });
        relay.latest().send({ type: 'PARTIAL', stream: 'me', text: 'Still listening here' });
        relay.latest().send({ type: 'TURN_COMPLETE', stream: 'me' });

        await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(1));
        expect(m.listenService.isSessionActive()).toBe(true);
    });

    test('microphone audio goes to the relay on the me stream', async () => {
        const before = await m.listenService.handleSendMicAudioContent({ data: 'AAAA', mimeType: 'audio/pcm;rate=24000' });
        expect(before).toEqual({ success: false, error: 'User STT session not active' });

        await m.listenService.handleListenRequest('Listen');
        const result = await m.listenService.handleSendMicAudioContent({ data: 'AAAA', mimeType: 'audio/pcm;rate=24000' });

        expect(result).toEqual({ success: true });
        await vi.waitFor(() =>
            expect(relay.latest().received).toContainEqual(
                expect.objectContaining({ type: 'AUDIO', stream: 'me', data: 'AAAA', mimeType: 'audio/pcm;rate=24000', sessionId: expect.any(String) })
            )
        );
    });

    test('system audio goes to the relay on the them stream', async () => {
        await m.listenService.handleListenRequest('Listen');

        const result = await m.listenService.sttService.sendSystemAudioContent({ data: 'BBBB', mimeType: undefined });

        expect(result).toEqual({ success: true });
        await vi.waitFor(() =>
            expect(relay.latest().received).toContainEqual(
                expect.objectContaining({ type: 'AUDIO', stream: 'them', data: 'BBBB', mimeType: 'audio/pcm;rate=16000' })
            )
        );
    });

    test('the relay closing with 4429 stops listening and reports the audio quota', async () => {
        await m.listenService.handleListenRequest('Listen');

        relay.latest().close({ code: 4429, reason: 'quota resetAt=2026-11-29T00:00:00.000Z' });

        await vi.waitFor(() => expect(sentTo('header', 'stt:quotaExceeded')).toEqual([{ resetAt: '2026-11-29T00:00:00.000Z' }]));
        expect(lastResult()).toEqual({ success: false, nextStatus: 'beforeSession', error: 'STT_AUDIO_QUOTA_EXCEEDED' });
        expect(sentTo('listen', 'stt:quotaExceeded')).toEqual([{ resetAt: '2026-11-29T00:00:00.000Z' }]);
        expect(sentTo('listen', 'session-state-changed')).toContainEqual({ isActive: false, mode: 'quotaExceeded' });
        expect(m.listenService.isSessionActive()).toBe(false);
    });

    test('the relay dropping an open connection ends the session without a quota message', async () => {
        await m.listenService.handleListenRequest('Listen');

        relay.latest().close({ code: 1011, reason: 'restart' });

        await vi.waitFor(() => expect(m.listenService.isSessionActive()).toBe(false));
        expect(sentTo('header', 'stt:quotaExceeded')).toEqual([]);
    });
});

describe('Live insights', () => {
    const analysisAnswer = JSON.stringify({
        sections: [
            { type: 'insights', items: ['- Budget is "tight" this quarter'] },
            { type: 'questions', items: ['Who owns the launch?'] },
            { type: 'defines', items: ['OKR (objectives and key results)'] },
            { type: 'searches', items: ['Search: market size 2026'] },
            { type: 'unknown_kind', items: ['ignored'] },
        ],
    });

    const sayTurns = async (sessionId: string, turns: string[]) => {
        for (const [index, text] of turns.entries()) {
            relay.latest().send({ type: 'PARTIAL', stream: index % 2 === 0 ? 'me' : 'them', text });
            relay.latest().send({ type: 'TURN_COMPLETE', stream: index % 2 === 0 ? 'me' : 'them' });
            await vi.waitFor(() => expect(m.liveRepositories().stt.getAllTranscriptsBySessionId(sessionId)).toHaveLength(index + 1));
        }
    };

    const turns = [
        'We need to talk about the budget for the launch',
        'Yes, the budget is tight this quarter, we should plan',
        'Then let us agree on OKR targets for the team today',
    ];

    test('after enough conversation the LLM analysis is shown in the window and saved for recovery', async () => {
        chat.mockResolvedValue({ content: analysisAnswer });
        await m.listenService.handleListenRequest('Listen');
        const sessionId = currentSessionId();

        await sayTurns(sessionId, turns);

        await vi.waitFor(() => expect(sentTo('listen', 'summary-update')).toHaveLength(2));
        const [initial, analysis] = sentTo('listen', 'summary-update');
        expect(initial).toEqual({ summary: [], actions: [], followUps: [], presetId: 'meetings' });
        expect(analysis).toMatchObject({
            summary: ['Budget is tight this quarter'],
            actions: ['❓ Who owns the launch?', '📘 Define OKR', '🌐 Search: market size 2026'],
            followUps: ['✉️ Draft a follow-up email', '✅ Generate action items', '📝 Show summary'],
            presetId: 'meetings',
        });

        expect(chat).toHaveBeenCalledWith(
            expect.objectContaining({
                profile: 'meeting_analysis',
                userContent: '',
                role: expect.stringContaining('You are a meeting assistant.'),
                context: { previousItems: [], transcript: turns.map((text, index) => `${index % 2 === 0 ? 'me' : 'them'}: ${text}`).join('\n') },
            })
        );

        await vi.waitFor(() => expect(m.liveRepositories().summary.getAllInsightsBySessionId(sessionId)).toHaveLength(1));
        expect(m.liveRepositories().summary.getAllInsightsBySessionId(sessionId)[0]).toMatchObject({
            session_id: sessionId,
            payload: {
                summary: ['Budget is tight this quarter'],
                actions: ['❓ Who owns the launch?', '📘 Define OKR', '🌐 Search: market size 2026'],
                sections: [],
            },
        });
        expect(m.liveRepositories().summary.getSummaryBySessionId(sessionId)).toMatchObject({
            model: 'server',
            tldr: 'Budget is tight this quarter',
            action_json: JSON.stringify(['❓ Who owns the launch?', '📘 Define OKR', '🌐 Search: market size 2026']),
        });
        expect(m.listenService.getCurrentSessionData()).toMatchObject({
            totalTexts: 3,
            analysisData: { conversationLength: 3 },
        });
    });

    test('an analysis round writes no file', async () => {
        const appends = vi.spyOn(fs, 'appendFileSync').mockImplementation(() => undefined);
        const writes = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => undefined);
        chat.mockResolvedValue({ content: analysisAnswer });
        await m.listenService.handleListenRequest('Listen');

        await sayTurns(currentSessionId(), turns);

        await vi.waitFor(() => expect(sentTo('listen', 'summary-update')).toHaveLength(2));
        expect(appends).not.toHaveBeenCalled();
        expect(writes).not.toHaveBeenCalled();
    });

    test('a non-JSON analysis answer shows the default actions', async () => {
        chat.mockResolvedValue({ content: 'I could not analyse this.' });
        await m.listenService.handleListenRequest('Listen');

        await sayTurns(currentSessionId(), turns);

        await vi.waitFor(() => expect(sentTo('listen', 'summary-update')).toHaveLength(2));
        expect(sentTo('listen', 'summary-update')[1]).toMatchObject({
            summary: [],
            actions: ['✨ What should I say next?', '💬 Suggest follow-up questions'],
            followUps: ['✉️ Draft a follow-up email', '✅ Generate action items', '📝 Show summary'],
        });
    });

    test('a sales preset sends the sales profile and its role, and maps sales sections', async () => {
        chat.mockResolvedValue({
            content: JSON.stringify({
                sections: [
                    { type: 'opportunities', items: ['Upsell the team plan'] },
                    { type: 'objections', items: ['Price is too high'] },
                    { type: 'follow_ups', items: ['Send pricing'] },
                ],
            }),
        });
        await m.listenService.handleListenRequest('Listen');
        const preset = await m.listenService.summaryService.setAnalysisPreset({ presetId: 'sales' });
        expect(preset).toEqual({ success: true });

        await sayTurns(currentSessionId(), turns);

        await vi.waitFor(() => expect(sentTo('listen', 'summary-update')).toHaveLength(2));
        expect(chat).toHaveBeenCalledWith(
            expect.objectContaining({ profile: 'sales_analysis', role: expect.stringContaining('You are a real-time AI sales assistant') })
        );
        expect(sentTo('listen', 'summary-update')[1]).toMatchObject({
            summary: ['Upsell the team plan'],
            actions: ['❗❗ Objection: Price is too high', '📈 Sales Follow-Up: Send pricing'],
            presetId: 'sales',
        });
        expect(m.listenService.getAnalysisContext()).toEqual({
            analysisProfile: 'sales_analysis',
            selectedPresetId: 'sales',
            roleText: expect.stringContaining('You are a real-time AI sales assistant'),
        });
    });

    test('an unknown preset is reported and clears the role', async () => {
        const result = await m.listenService.summaryService.setAnalysisPreset({ presetId: 'no-such-preset' });

        expect(result).toEqual({ success: false, error: 'preset_not_found' });
        expect(m.listenService.getAnalysisContext().roleText).toBe('');
    });
});

describe('Recovering a session left open by a crash', () => {
    const leaveSessionOpen = () => {
        const sessionId = m.liveRepositories().session.getOrCreateActive({ userId: 'user-1', requestedType: 'listen' });
        if (typeof sessionId !== 'string') throw new Error('No session created');
        m.liveRepositories().stt.addTranscript({ sessionId, speaker: 'Me', text: 'Before the crash we discussed hiring' });
        m.liveRepositories().stt.addTranscript({ sessionId, speaker: 'Them', text: 'And the new office' });
        m.liveRepositories().summary.saveInsight({
            sessionId,
            analysisRound: 1,
            payload: { summary: ['Hiring plan'], actions: ['❓ When do we hire?'], followUps: [], sections: [] },
        });
        return sessionId;
    };

    test('the header is told, and Listen is blocked until the user decides', async () => {
        const sessionId = leaveSessionOpen();

        await m.listenService.bootstrapRecovery();

        expect(sentTo('header', 'listen:stranded-session-detected')).toEqual([{ id: sessionId, title: expect.any(String), started_at: expect.any(Number) }]);
        expect(m.listenService.getStrandedSessionInfo()).toMatchObject({ id: sessionId });

        await m.listenService.handleListenRequest('Listen');
        expect(lastResult()).toEqual({ success: false, nextStatus: 'beforeSession' });
        expect(relay.connections).toHaveLength(0);
    });

    test('resume reconnects and shows the saved transcript and insights again', async () => {
        const sessionId = leaveSessionOpen();
        await m.listenService.bootstrapRecovery();

        const result = await m.listenService.handleRecoveryAction({ action: 'resume', sessionId });

        expect(result).toEqual({ success: true });
        expect(lastResult()).toEqual({ success: true, nextStatus: 'inSession' });
        expect(sentTo('listen', 'stt-update')).toEqual([
            { speaker: 'Me', text: 'Before the crash we discussed hiring', isFinal: true, isPartial: false },
            { speaker: 'Them', text: 'And the new office', isFinal: true, isPartial: false },
        ]);
        expect(sentTo('listen', 'summary-update')).toEqual([
            { summary: ['Hiring plan'], actions: ['❓ When do we hire?'], followUps: [], sections: [], presetId: null },
        ]);
        expect(m.listenService.getConversationHistory()).toEqual(['me: Before the crash we discussed hiring', 'them: And the new office']);
        expect(m.listenService.getCurrentSessionData().sessionId).toBe(sessionId);
        expect(m.listenService.getStrandedSessionInfo()).toBeNull();
        expect(m.listenService.isSessionActive()).toBe(true);
    });

    test('resume sends the windows these events, in this order', async () => {
        const sessionId = leaveSessionOpen();
        m.liveRepositories().summary.saveInsight({
            sessionId,
            analysisRound: 2,
            payload: { summary: ['Hiring plan', 'Office move'], actions: [], followUps: ['📝 Show summary'], sections: [] },
        });
        await m.listenService.bootstrapRecovery();
        // The previous test's resume sends its height recalculation 200 ms late; let it land first.
        await new Promise(resolve => setTimeout(resolve, 250));
        windows.reset();

        await m.listenService.handleRecoveryAction({ action: 'resume', sessionId });
        await vi.waitFor(() => expect(sentTo('listen', 'force-height-recalc')).toHaveLength(1));

        const me = { speaker: 'Me', text: 'Before the crash we discussed hiring' };
        const them = { speaker: 'Them', text: 'And the new office' };
        expect(windows.requests).toEqual([
            { method: 'send', window: 'listen', channel: 'stt-update', args: [{ ...me, isFinal: true, isPartial: false }] },
            { method: 'send', window: 'listen', channel: 'stt-update', args: [{ ...them, isFinal: true, isPartial: false }] },
            { method: 'send', window: 'listen', channel: 'listen:sync-conversation-history', args: [[me, them]] },
            {
                method: 'send',
                window: 'listen',
                channel: 'summary-update',
                args: [{ summary: ['Hiring plan', 'Office move'], actions: [], followUps: ['📝 Show summary'], sections: [], presetId: null }],
            },
            {
                method: 'send',
                window: 'listen',
                channel: 'summary-update',
                args: [{ summary: ['Hiring plan'], actions: ['❓ When do we hire?'], followUps: [], sections: [], presetId: null }],
            },
            { method: 'send', window: 'listen', channel: 'change-listen-capture-state', args: [{ status: 'start' }] },
            { method: 'send', window: 'listen', channel: 'session-state-changed', args: [{ isActive: true, mode: 'resume' }] },
            { method: 'setVisibility', window: 'listen', visible: true },
            { method: 'send', window: 'header', channel: 'listen:changeSessionResult', args: [{ success: true, nextStatus: 'inSession' }] },
            { method: 'send', window: 'listen', channel: 'force-height-recalc', args: [] },
        ]);
        expect(m.listenService.getCurrentSessionData().analysisData.previousResult).toMatchObject({ summary: ['Hiring plan', 'Office move'] });
    });

    test('finalize ends the session in the background and frees Listen', async () => {
        chat.mockResolvedValue({ content: '{"title":"Hiring sync","summary":"Hiring and office."}' });
        const sessionId = leaveSessionOpen();
        await m.listenService.bootstrapRecovery();

        const result = await m.listenService.handleRecoveryAction({ action: 'finalize', sessionId });

        expect(result).toEqual({ success: true });
        expect(m.listenService.getStrandedSessionInfo()).toBeNull();
        await vi.waitFor(() => expect(m.liveRepositories().session.getById(sessionId)?.ended_at).toEqual(expect.any(Number)));
        expect(m.liveRepositories().session.getById(sessionId)?.title).toBe('Hiring sync');
        expect(m.liveRepositories().summary.getSummaryBySessionId(sessionId)).toMatchObject({ tldr: 'Hiring and office.' });
    });

    test('an action for another session is refused', async () => {
        leaveSessionOpen();
        await m.listenService.bootstrapRecovery();

        const result = await m.listenService.handleRecoveryAction({ action: 'dismiss', sessionId: 'other-session' });

        expect(result).toEqual({ success: false, error: 'Session mismatch' });
        expect(m.listenService.getStrandedSessionInfo()).not.toBeNull();
    });
});
