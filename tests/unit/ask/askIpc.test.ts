import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { registerAskIpc } from '../../../src/main/ask/askIpc';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';
import { token } from '../../support/fakeLlm';
import { closeAskSetup, createAskSetup } from './askSetup';

// The Ask window's channels, on the real askService (see askSetup).

let ask: ReturnType<typeof createAskSetup>;

beforeEach(() => {
    ask = createAskSetup();
    registerAskIpc({ askService: ask.askService });
});

afterEach(() => closeAskSetup());

const invoke = (channel: string, ...args: unknown[]) => fromRenderer({ method: 'handle', channel, args });

describe('registerAskIpc', () => {
    test('registers the six Ask channels', () => {
        expect(channelsRegisteredWith('handle').sort()).toEqual([
            'ask:closeAskWindow',
            'ask:interruptStream',
            'ask:sendQuestionFromAsk',
            'ask:sendQuestionFromSummary',
            'ask:setUseScreenCapture',
            'ask:toggleAskButton',
        ]);
        expect(channelsRegisteredWith('on')).toEqual([]);
    });

    test('a question from the Ask window goes with a screenshot and without a search, unless the window says otherwise', async () => {
        await expect(invoke('ask:sendQuestionFromAsk', 'What is this?')).resolves.toEqual({ success: true });
        expect(ask.screen.captures).toBe(1);
        expect(ask.llm.payloads[0]).not.toHaveProperty('forceSearch');

        await invoke('ask:sendQuestionFromAsk', 'And now?', false, true);
        expect(ask.screen.captures).toBe(1);
        expect(ask.llm.payloads[1]).toMatchObject({ userContent: 'And now?', forceSearch: true });
    });

    test('a question from the summary is routed by the Listen preset, with the transcript', async () => {
        ask.summary.selectedPresetId = 'sales';
        ask.listen.history = ['them: what does it cost?'];
        ask.llm.answer({ events: [token('Ten euros'), '[DONE]'] });

        await expect(invoke('ask:sendQuestionFromSummary', '✨ What should I say next?')).resolves.toEqual({ success: true });

        expect(ask.llm.payloads[0]).toMatchObject({ profile: 'sales_next', context: { transcript: 'them: what does it cost?' } });
        expect(ask.lastState().currentResponse).toBe('Ten euros');
    });

    test('turning screen capture off in the Ask window is what Cmd+Enter then uses', async () => {
        await invoke('ask:setUseScreenCapture', false);

        await ask.askService.toggleAskButton({ fromShortcut: true });

        expect(ask.screen.captures).toBe(0);
    });

    test('rejects a screen capture value that is not a boolean, and keeps the setting', async () => {
        await expect(invoke('ask:setUseScreenCapture', 'no')).rejects.toThrow(/ask:setUseScreenCapture/);

        expect(ask.askService.getState().useScreenCapture).toBe(true);
    });

    test('the Ask button hides the window, and closing it answers success', async () => {
        await invoke('ask:toggleAskButton');
        expect(ask.windows.isVisible({ window: 'ask' })).toBe(false);

        await expect(invoke('ask:closeAskWindow')).resolves.toEqual({ success: true });
    });

    test('interrupting stops the answer being streamed', async () => {
        ask.llm.holdOpen({ events: [token('Once upon')] });
        const sending = invoke('ask:sendQuestionFromAsk', 'A story', false);
        await expect.poll(() => ask.lastState().currentResponse).toBe('Once upon');

        await invoke('ask:interruptStream');

        await expect(sending).resolves.toEqual({ success: true });
        expect(ask.lastState()).toMatchObject({ interrupted: true, isStreaming: false });
    });
});
