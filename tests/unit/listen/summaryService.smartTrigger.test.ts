import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import sqliteClient from '../../../src/main/db/sqliteClient';
import { createRepositories, type Repositories } from '../../../src/main/db/createRepositories';
import { createSummaryService, type SummaryService, type SummaryServiceDependencies } from '../../../src/main/listen/summary/summaryService';
import type { LlmPayload } from '../../../src/main/llm/llmClient';
import type { SessionId } from '../../../src/shared/sessionId';
import { createWindowsRecorder, type WindowsRecorder } from '../../support/windowsRecorder';

// When Listen asks for an analysis: summaryService with the real repositories on SQLite
// `:memory:`, the `windows` recorder (Listen open), and a fake of WhisperAPP's LLM route that keeps
// each request. Turns go in through `addConversationTurn`, which resolves once any analysis it
// started is done.

const answer = JSON.stringify({ sections: [{ type: 'insights', items: ['The team agreed on a plan'] }] });

let repositories: Repositories;
let windows: WindowsRecorder;
let requests: LlmPayload[];
let sessionId: SessionId;
let summary: SummaryService;

const defaultTriggers: SummaryServiceDependencies['triggers'] = {
    analysisStep: 5,
    recapStep: 15,
    smartTrigger: { enabled: true, minTokenCount: 12, minCharCount: 80, maxWaitUtterances: 6 },
};

const build = (triggers = defaultTriggers) => {
    summary = createSummaryService({
        llm: {
            chat: async payload => {
                requests.push(payload);
                return { content: answer };
            },
        },
        sessions: repositories.session,
        summaries: repositories.summary,
        presets: { getPresets: async () => [] },
        windows,
        triggers,
    });
    summary.setSessionId({ sessionId });
    return summary;
};

// "me: okay." is 9 characters: three of them stay under both content thresholds.
const short = 'okay.';
const medium = 'word word word word word';
const long = 'detailed insight '.repeat(8).trim(); // over 80 characters

const say = async (texts: string[]) => {
    for (const [index, text] of texts.entries()) {
        await summary.addConversationTurn({ speaker: index % 2 === 0 ? 'me' : 'them', text });
    }
};

beforeEach(() => {
    sqliteClient.connect(':memory:');
    sqliteClient.initTables();
    repositories = createRepositories({ db: sqliteClient.getDb() });
    const created = repositories.session.create({ userId: 'user-1', type: 'listen' });
    if (typeof created !== 'string') throw new Error('No session created');
    sessionId = created;
    windows = createWindowsRecorder({ open: ['listen'] });
    requests = [];
});

afterEach(() => {
    sqliteClient.close();
});

describe('with the smart trigger', () => {
    test('needs at least three utterances, even when the first ones are long', async () => {
        build();

        await say([long, medium]);
        expect(requests).toHaveLength(0);

        await summary.addConversationTurn({ speaker: 'me', text: short });
        expect(requests).toHaveLength(1);
    });

    test('three short utterances wait for more content', async () => {
        build();

        await say([short, short, short]);
        expect(requests).toHaveLength(0);

        await summary.addConversationTurn({ speaker: 'them', text: long });
        expect(requests).toHaveLength(1);
    });

    test('short, short, long is enough for an analysis', async () => {
        build();

        await say([short, short, long]);

        expect(requests).toHaveLength(1);
    });

    test('six utterances force an analysis even when each says little', async () => {
        build({ ...defaultTriggers, smartTrigger: { enabled: true, minTokenCount: 1000, minCharCount: 1000, maxWaitUtterances: 6 } });

        await say([short, short, short, short, short]);
        expect(requests).toHaveLength(0);

        await summary.addConversationTurn({ speaker: 'them', text: short });
        expect(requests).toHaveLength(1);
    });

    test('the next analysis sends only the utterances since the last one, and the actions so far', async () => {
        build();
        await say([short, short, long]);

        await say(['second batch one', 'second batch two', long]);

        expect(requests).toHaveLength(2);
        expect(requests[1]).toMatchObject({
            context: { transcript: `me: second batch one\nthem: second batch two\nme: ${long}`, previousItems: [] },
        });
    });
});

describe('without the smart trigger', () => {
    test('analyses every analysisStep utterances', async () => {
        build({ ...defaultTriggers, smartTrigger: { enabled: false }, analysisStep: 2 });

        await summary.addConversationTurn({ speaker: 'me', text: medium });
        expect(requests).toHaveLength(0);
        await summary.addConversationTurn({ speaker: 'them', text: medium });
        expect(requests).toHaveLength(1);
        await summary.addConversationTurn({ speaker: 'me', text: medium });
        expect(requests).toHaveLength(1);
    });
});

describe('each turn', () => {
    test('an utterance shorter than five characters is left out', async () => {
        build();

        await summary.addConversationTurn({ speaker: 'me', text: 'ok' });
        expect(summary.getConversationHistory()).toEqual([]);

        await summary.addConversationTurn({ speaker: 'me', text: 'great idea' });
        expect(summary.getConversationHistory()).toEqual(['me: great idea']);
    });

    test('an analysis is shown in the Listen window and saved for recovery', async () => {
        build();

        await say([short, short, long]);

        expect(windows.argsSentTo({ window: 'listen', channel: 'summary-update' }).map(([update]) => update)).toEqual([
            { summary: [], actions: [], followUps: [], presetId: null },
            expect.objectContaining({ summary: ['The team agreed on a plan'], presetId: null }),
        ]);
        expect(repositories.summary.getAllInsightsBySessionId(sessionId)).toEqual([
            expect.objectContaining({ analysis_round: 1, payload: expect.objectContaining({ summary: ['The team agreed on a plan'] }) }),
        ]);
    });
});
