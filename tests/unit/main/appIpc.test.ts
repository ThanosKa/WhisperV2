import { describe, expect, test } from 'vitest';
import { registerAppIpc } from '../../../src/main/appIpc';
import { channelsRegisteredWith, fromRenderer } from '../../support/fromRenderer';

// The app's own channels: quitting, and the header's no-op model reset.

describe('registerAppIpc', () => {
    test('registers quit and the model reset', () => {
        registerAppIpc({ quit: () => undefined });

        expect(channelsRegisteredWith('handle').sort()).toEqual(['model:re-initialize-state', 'quit-application']);
    });

    test('the quit button quits the app', async () => {
        let quits = 0;
        registerAppIpc({ quit: () => void quits++ });

        await fromRenderer({ method: 'handle', channel: 'quit-application' });

        expect(quits).toBe(1);
    });

    test('the model reset answers success and does nothing else: the models live on the server', async () => {
        registerAppIpc({ quit: () => undefined });

        await expect(fromRenderer({ method: 'handle', channel: 'model:re-initialize-state' })).resolves.toEqual({ success: true });
    });
});
