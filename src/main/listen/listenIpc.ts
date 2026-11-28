import { handle } from '../ipc/typedIpc';
import { errorMessage } from '../logger/errors';
import { logger } from '../logger/logger';
import type { SettingsService } from '../settings/settingsService';
import type { ListenService } from './listenService';

const log = logger.child({ module: 'ListenIpc' });

/** The Listen channels: the header's Listen button, the audio, the analysis presets and crash recovery. */
export function registerListenIpc({
    listenService,
    settingsService,
}: {
    listenService: Pick<
        ListenService,
        | 'handleSendMicAudioContent'
        | 'handleSendSystemAudioContent'
        | 'handleStartMacosAudio'
        | 'handleStopMacosAudio'
        | 'isSessionActive'
        | 'handleListenRequest'
        | 'setAnalysisPreset'
        | 'handleRecoveryAction'
        | 'getStrandedSessionInfo'
    >;
    settingsService: Pick<SettingsService, 'getPresets' | 'getSettings' | 'saveSettings'>;
}) {
    handle({ channel: 'listen:sendMicAudio', handler: ({ data, mimeType }) => listenService.handleSendMicAudioContent({ data, mimeType }) });
    handle({ channel: 'listen:sendSystemAudio', handler: ({ data, mimeType }) => listenService.handleSendSystemAudioContent({ data, mimeType }) });
    handle({ channel: 'listen:startMacosSystemAudio', handler: () => listenService.handleStartMacosAudio() });
    handle({ channel: 'listen:stopMacosSystemAudio', handler: () => listenService.handleStopMacosAudio() });
    handle({ channel: 'listen:isSessionActive', handler: () => listenService.isSessionActive() });
    handle({
        channel: 'listen:changeSession',
        handler: async listenButtonText => {
            log.info({ listenButtonText }, 'listen:changeSession from main header');
            try {
                await listenService.handleListenRequest(listenButtonText);
                return { success: true };
            } catch (error) {
                log.error({ err: error, listenButtonText }, 'listen:changeSession failed');
                return { success: false, error: errorMessage(error) };
            }
        },
    });

    // Analysis presets
    handle({ channel: 'listen:listAnalysisPresets', handler: () => settingsService.getPresets() });
    handle({
        channel: 'listen:getAnalysisPreset',
        handler: async () => {
            const current = await settingsService.getSettings();
            return { presetId: current.analysisPresetId || null };
        },
    });
    handle({
        channel: 'listen:setAnalysisPreset',
        handler: async ({ presetId }) => {
            try {
                // Saved for the next session, and applied to the running analysis.
                await settingsService.saveSettings({ analysisPresetId: presetId || null });
                await listenService.setAnalysisPreset({ presetId: presetId || null });
                return { success: true };
            } catch (error) {
                log.error({ err: error, presetId }, 'listen:setAnalysisPreset failed');
                return { success: false, error: errorMessage(error) };
            }
        },
    });

    // Crash recovery
    handle({
        channel: 'listen:handleRecoveryAction',
        handler: async (action, sessionId) => {
            try {
                return await listenService.handleRecoveryAction({ action, sessionId });
            } catch (error) {
                log.error({ err: error, action, sessionId }, 'Recovery action failed');
                return { success: false, error: errorMessage(error) };
            }
        },
    });
    handle({
        channel: 'listen:getStrandedSession',
        handler: () => {
            try {
                return listenService.getStrandedSessionInfo();
            } catch (error) {
                log.error({ err: error }, 'listen:getStrandedSession failed');
                return null;
            }
        },
    });
}
