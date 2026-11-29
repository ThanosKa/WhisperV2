import type { Page } from '@playwright/test';
import { FAKE_ANSWER, FAKE_TRANSCRIPT } from './fakeServer';
import { expect, findWindow, type RunningApp } from './fixtures';

export const QUESTION = 'What does the fake server say?';

// The header's Listen button is named for what a click does now: Listen, Stop or Resume.
export const headerButton = ({ headerWindow, name }: { headerWindow: Page; name: 'Listen' | 'Stop' | 'Resume' | 'Done' }) =>
    headerWindow.getByRole('button', { name, exact: true });

export async function askAQuestion({ electronApp, headerWindow }: RunningApp): Promise<Page> {
    await headerWindow.getByText('Ask', { exact: true }).click();
    const askWindow = await findWindow({ electronApp, view: 'ask' });
    const input = askWindow.getByRole('textbox', { name: 'Ask anything' });
    await input.fill(QUESTION);
    await input.press('Enter');
    await expect(askWindow.getByText(FAKE_ANSWER, { exact: true })).toBeVisible();
    return askWindow;
}

// The fake relay sends the transcript once microphone audio arrives, so seeing it also shows that
// the fake microphone reached the relay.
export async function listenUntilTranscript({ electronApp, headerWindow }: RunningApp): Promise<Page> {
    await headerButton({ headerWindow, name: 'Listen' }).click();
    await expect(headerButton({ headerWindow, name: 'Stop' })).toBeVisible();
    const listenWindow = await findWindow({ electronApp, view: 'listen' });
    await listenWindow.getByRole('button', { name: 'Show Transcript' }).click();
    await expect(listenWindow.getByText(FAKE_TRANSCRIPT, { exact: true })).toHaveCount(1);
    return listenWindow;
}
