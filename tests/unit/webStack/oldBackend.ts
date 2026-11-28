// TEMPORARY: today's dashboard API (whisper_web/backend_node/dist) behind the `web-data-request`
// handlers of src/main/index.ts, copied here with their dependencies passed in, so that the route
// tests can be checked against the old app before the Hono port replaces it. Deleted with backend_node.
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { SessionIdSchema } from '../../../src/shared/sessionId';
import { mergeCloudPlan } from '../../../src/main/db/repositories/user';
import { errorMessage } from '../../../src/main/logger/errors';
import type { Desktop, Target } from './desktop';

const CreateSessionSchema = z.looseObject({ title: z.string().optional() }).nullish();
const UpdateSessionTitleSchema = z.object({ id: SessionIdSchema, title: z.string() });
const UpdateUserProfileSchema = z.object({ displayName: z.string() });
const FindOrCreateUserSchema = z.object({ uid: z.string(), displayName: z.string().nullish(), email: z.string().nullish() }).nullish();
const UpdatePresetSchema = z.object({
    id: z.string(),
    data: z.object({ title: z.string().optional(), prompt: z.string().optional(), append_text: z.string().nullish() }),
});
const BatchIncludeSchema = z.string().optional();

function isCurrentUsersSession({ sessionOwner, currentUid }: { sessionOwner: string | undefined; currentUid: string | null }) {
    return !!currentUid && sessionOwner === currentUid;
}

function webDataHandlers(desktop: Desktop) {
    const r = desktop.repositories;
    const uid = () => desktop.signedIn.id;

    async function getSessionDetails(payload: unknown) {
        const sessionId = SessionIdSchema.parse(payload);
        const session = r.session.getById(sessionId);
        if (!session) return null;
        if (!isCurrentUsersSession({ sessionOwner: session.uid, currentUid: uid() })) return null;
        const [transcripts, ai_messages, summary] = await Promise.all([
            r.stt.getAllTranscriptsBySessionId(sessionId),
            r.ask.getAllAiMessagesBySessionId(sessionId),
            r.summary.getSummaryBySessionId(sessionId),
        ]);
        const insights = session.ended_at ? null : r.summary.getAllInsightsBySessionId(sessionId);
        return { session, transcripts, ai_messages, summary, insights };
    }

    function getUserProfile() {
        const userId = uid();
        if (!userId) return null;
        return mergeCloudPlan({ row: r.user.getById({ userId }), cloud: desktop.signedIn.cloud });
    }

    return async ({ channel, payload }: { channel: string; payload: unknown }): Promise<unknown> => {
        switch (channel) {
            case 'get-sessions':
                return r.session.getAllByUserId({ userId: uid() });
            case 'get-session-details':
                return getSessionDetails(payload);
            case 'delete-session': {
                const sessionId = SessionIdSchema.parse(payload);
                const session = r.session.getById(sessionId);
                if (!session || !isCurrentUsersSession({ sessionOwner: session.uid, currentUid: uid() })) {
                    return { success: false, error: 'Unauthorized' };
                }
                return r.session.deleteWithRelatedData(sessionId);
            }
            case 'create-session': {
                const body = CreateSessionSchema.parse(payload);
                const id = r.session.create({ userId: uid(), type: 'ask' });
                if (id && body && body.title) r.session.updateTitle({ id, title: body.title });
                return { id };
            }
            case 'update-session-title': {
                const parsed = UpdateSessionTitleSchema.safeParse(payload);
                if (!parsed.success || !parsed.data.id || !parsed.data.title) throw new Error('id and title are required');
                const { id, title } = parsed.data;
                const session = r.session.getById(id);
                if (!session || !isCurrentUsersSession({ sessionOwner: session.uid, currentUid: uid() })) {
                    return { success: false, error: 'Unauthorized' };
                }
                return r.session.updateTitle({ id, title });
            }
            case 'get-user-profile':
                return getUserProfile();
            case 'update-user-profile':
                return r.user.update({ userId: uid(), ...UpdateUserProfileSchema.parse(payload) });
            case 'find-or-create-user':
                return r.user.findOrCreate(FindOrCreateUserSchema.parse(payload));
            case 'delete-account':
                return r.user.deleteById({ userId: uid() });
            case 'get-presets':
                return r.preset.getPresets({ userId: uid() });
            case 'update-preset': {
                const { id, data } = UpdatePresetSchema.parse(payload);
                const result = r.preset.update({ id, changes: data, userId: uid() });
                desktop.presetNotices.push({ action: 'updated', presetId: id, title: data.title ?? null });
                return result;
            }
            case 'get-batch-data': {
                const include = BatchIncludeSchema.parse(payload);
                const includes = include ? include.split(',').map(item => item.trim()) : ['profile', 'presets', 'sessions'];
                return {
                    ...(includes.includes('profile') ? { profile: getUserProfile() } : {}),
                    ...(includes.includes('presets') ? { presets: r.preset.getPresets({ userId: uid() }) } : {}),
                    ...(includes.includes('sessions') ? { sessions: r.session.getAllByUserId({ userId: uid() }) } : {}),
                };
            }
            default:
                throw new Error(`Unknown web data channel: ${channel}`);
        }
    };
}

const ExpressAppSchema = z.custom<{ listen: (port: number, host: string, cb: () => void) => import('node:http').Server }>(
    value => typeof value === 'function'
);

export async function startOldBackend(desktop: Desktop): Promise<Target> {
    const require = createRequire(import.meta.url);
    const createApp: unknown = require('../../../whisper_web/backend_node/dist/index.js');
    if (typeof createApp !== 'function') throw new Error('backend_node/dist is not built');
    const eventBridge = new EventEmitter();
    const handle = webDataHandlers(desktop);
    eventBridge.on('web-data-request', async (channel: string, responseChannel: string, payload: unknown) => {
        try {
            eventBridge.emit(responseChannel, { success: true, data: await handle({ channel, payload }) });
        } catch (error) {
            eventBridge.emit(responseChannel, { success: false, error: errorMessage(error) });
        }
    });
    const app = ExpressAppSchema.parse(createApp(eventBridge));
    const server = await new Promise<import('node:http').Server>(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = z.custom<AddressInfo>(a => typeof a === 'object' && a !== null).parse(server.address());
    return {
        request: (path, init) => fetch(`http://127.0.0.1:${port}${path}`, init),
        close: () => new Promise(resolve => server.close(() => resolve())),
    };
}
