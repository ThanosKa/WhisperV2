import { ensureMockData, getPresetsMock, isDevMockEnabled, setPresetsMock } from '../devMock';
import { client, userHeader } from './client';
import type { PromptPreset } from './types';

export const getPresets = async (): Promise<PromptPreset[]> => {
    if (isDevMockEnabled()) {
        ensureMockData();
        return getPresetsMock();
    }
    const response = await client.api.presets.$get({ header: userHeader() });
    if (!response.ok) throw new Error('Failed to fetch presets');
    return response.json();
};

export const updatePreset = async ({ id, data }: { id: string; data: { title?: string; prompt?: string; append_text?: string } }): Promise<void> => {
    if (isDevMockEnabled()) {
        ensureMockData();
        const presets = getPresetsMock();
        const idx = presets.findIndex(p => p.id === id);
        const current = presets[idx];
        if (current) {
            const updated = { ...current };
            if (data.title !== undefined) updated.title = data.title;
            if (data.prompt !== undefined) updated.prompt = data.prompt;
            if (data.append_text !== undefined) updated.append_text = data.append_text;
            presets[idx] = updated;
            setPresetsMock(presets);
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('presetUpdated'));
        return;
    }
    const response = await client.api.presets[':id'].$put({ param: { id }, json: data, header: userHeader() });
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to update preset: ${response.status} ${errorText}`);
    }
};
