import { describe, expect, test } from 'vitest';
import {
    askWindowHeight,
    conversationText,
    growsWindow,
    messageCopyText,
    screenshotLabel,
    truncatedQuestion,
} from '../../../src/renderer/ask/ask-text';

// The texts and sizes the Ask window works out, as the Lit AskView did.

const SOURCES = [
    { url: 'https://weather.example/athens', title: 'Athens weather' },
    { url: 'https://news.example/heat', title: '' },
];

describe('the header copy button', () => {
    test('copies the thread as questions and answers, with each answer’s sources', () => {
        const text = conversationText({
            blocks: [
                { kind: 'question', text: ' Weather? ' },
                { kind: 'answer', text: 'Sunny [1].', sources: SOURCES },
                { kind: 'question', text: 'And tomorrow?' },
                { kind: 'answer', text: 'Rain.', sources: null },
            ],
            currentQuestion: 'And tomorrow?',
            currentResponse: 'Rain.',
            citations: [],
        });

        expect(text).toBe(
            [
                'Question: Weather?',
                'Answer: Sunny [1].',
                '',
                'Sources:',
                '- Athens weather: https://weather.example/athens',
                '- https://news.example/heat',
                '',
                'Question: And tomorrow?',
                'Answer: Rain.',
            ].join('\n')
        );
    });

    test('an answer still waiting counts as an empty answer; an empty question is left out', () => {
        const text = conversationText({
            blocks: [{ kind: 'question', text: 'Q' }, { kind: 'question', text: '   ' }, { kind: 'waiting' }],
            currentQuestion: 'Q',
            currentResponse: '',
            citations: [],
        });

        expect(text).toBe('Question: Q\nAnswer:');
    });

    test('with nothing in the thread, copies main’s question and answer with their citations', () => {
        const text = conversationText({ blocks: [], currentQuestion: 'Q', currentResponse: 'A', citations: SOURCES.slice(0, 1) });

        expect(text).toBe('Question: Q\n\nAnswer: A\n\nSources:\n- Athens weather: https://weather.example/athens');
    });
});

describe("a message's copy button", () => {
    test('copies its text, trimmed, with its sources', () => {
        expect(messageCopyText({ text: '  Sunny.\n', sources: SOURCES })).toBe(
            'Sunny.\n\nSources:\n- Athens weather: https://weather.example/athens\n- https://news.example/heat'
        );
        expect(messageCopyText({ text: 'Rain.', sources: null })).toBe('Rain.');
    });

    test('copies nothing for an empty message', () => {
        expect(messageCopyText({ text: ' \n', sources: SOURCES })).toBeNull();
    });
});

describe('the labels', () => {
    test('the header shows the question cut to 30 characters', () => {
        expect(truncatedQuestion({ question: 'What does the fake server say?' })).toBe('What does the fake server say?');
        expect(truncatedQuestion({ question: 'What does the fake server say today?' })).toBe('What does the fake server say ...');
    });

    test('the screenshot label gives the date and time it was taken', () => {
        expect(screenshotLabel({ timestamp: new Date(2026, 10, 29, 14, 5).getTime() })).toBe('Screenshot • Nov 29 2:05 PM');
        expect(screenshotLabel({ timestamp: new Date(2026, 0, 3, 9, 30).getTime() })).toBe('Screenshot • Jan 3 9:30 AM');
    });
});

describe('the window height', () => {
    test('is the content plus 10 px, between 50 and 650', () => {
        expect(askWindowHeight({ contentHeight: 288 })).toBe(298);
        expect(askWindowHeight({ contentHeight: 0 })).toBe(50);
        expect(askWindowHeight({ contentHeight: 900 })).toBe(650);
    });

    test('grows the window when the content outgrows it, but never shrinks it', () => {
        expect(growsWindow({ contentHeight: 400, windowHeight: 300 })).toBe(true);
        expect(growsWindow({ contentHeight: 280, windowHeight: 298 })).toBe(false);
        expect(growsWindow({ contentHeight: 100, windowHeight: 600 })).toBe(false);
    });
});
