import type { createAskRepository } from '../ask/askRepository';
import type { createPresetRepository } from '../db/repositories/preset';
import type { createSessionRepository } from '../db/repositories/session';
import { mergeCloudPlan, type CloudPlan, type createUserRepository } from '../db/repositories/user';
import type { createInsightsRepository } from '../listen/summary/insightsRepository';
import type { createSttRepository } from '../listen/stt/sttRepository';
import type { createSummaryRepository } from '../listen/summary/summaryRepository';
import type { Logger } from '../logger/logger';
import type { SettingsService } from '../settings/settingsService';
import type { SessionId } from '../../shared/sessionId';

/** What the dashboard API reads and writes: main's repositories, who is signed in, and the preset notice. */
export type WebAppDependencies = {
    repositories: {
        session: ReturnType<typeof createSessionRepository>;
        user: ReturnType<typeof createUserRepository>;
        preset: ReturnType<typeof createPresetRepository>;
        ask: Pick<ReturnType<typeof createAskRepository>, 'getAllAiMessagesBySessionId'>;
        stt: Pick<ReturnType<typeof createSttRepository>, 'getAllTranscriptsBySessionId'>;
        summary: Pick<ReturnType<typeof createSummaryRepository>, 'getSummaryBySessionId'> &
            Pick<ReturnType<typeof createInsightsRepository>, 'getAllInsightsBySessionId'>;
    };
    currentUserId: () => string | null;
    /** The signed-in profile from WhisperAPP, for its plan and quota. */
    currentCloudUser: () => CloudPlan | null;
    notifyPresetUpdate: SettingsService['notifyPresetUpdate'];
    log: Logger;
};

// The reads that several routes share. Each takes the signed-in user from `currentUserId`, as the
// `web-data-request` handlers in index.ts did: the `X-User-ID` header never chose whose data comes back.
export function createDesktopData({ repositories, currentUserId, currentCloudUser, log }: WebAppDependencies) {
    const isCurrentUsersSession = ({ sessionOwner }: { sessionOwner: string | undefined }) => {
        const currentUid = currentUserId();
        return !!currentUid && sessionOwner === currentUid;
    };

    /** The session, if the signed-in user owns it. */
    const ownSession = ({ sessionId, action }: { sessionId: SessionId; action: string }) => {
        const session = repositories.session.getById(sessionId);
        if (!session || !isCurrentUsersSession({ sessionOwner: session.uid })) {
            log.warn({ sessionId, sessionOwner: session?.uid, currentUid: currentUserId(), action }, 'Session access by another user blocked');
            return null;
        }
        return session;
    };

    const sessions = () => repositories.session.getAllByUserId({ userId: currentUserId() });

    /** A session with its transcripts, messages, summary and, while it runs, its insights; null when missing or not the user's. */
    const sessionDetails = (sessionId: SessionId) => {
        if (!repositories.session.getById(sessionId)) return null;
        const session = ownSession({ sessionId, action: 'details' });
        if (!session) return null;
        return {
            session,
            transcripts: repositories.stt.getAllTranscriptsBySessionId(sessionId),
            ai_messages: repositories.ask.getAllAiMessagesBySessionId(sessionId),
            summary: repositories.summary.getSummaryBySessionId(sessionId),
            insights: session.ended_at ? null : repositories.summary.getAllInsightsBySessionId(sessionId),
        };
    };

    /** The signed-in user's row, with the plan and quota from WhisperAPP added. */
    const userProfile = () => {
        const userId = currentUserId();
        if (!userId) {
            log.warn('Cannot get user: not authenticated');
            return null;
        }
        // `undefined` when there is no row yet and no plan: the batch answer then has no `profile` key, as before.
        return mergeCloudPlan({ row: repositories.user.getById({ userId }), cloud: currentCloudUser() });
    };

    const presets = () => repositories.preset.getPresets({ userId: currentUserId() });

    return { ownSession, sessions, sessionDetails, userProfile, presets };
}

export type DesktopData = ReturnType<typeof createDesktopData>;
