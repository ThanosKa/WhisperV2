import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { answerOrFail } from '../answerOrFail';
import type { DesktopData, WebAppDependencies } from '../desktopData';
import { userHeader } from '../inputs';

const PresetParamSchema = z.object({ id: z.string() });

const UpdatePresetBodySchema = z.object({ title: z.string().optional(), prompt: z.string().optional(), append_text: z.string().nullish() });

export function presetRoutes({
    data,
    repositories,
    currentUserId,
    notifyPresetUpdate,
    log,
}: { data: DesktopData } & Pick<WebAppDependencies, 'repositories' | 'currentUserId' | 'notifyPresetUpdate' | 'log'>) {
    return new Hono()
        .get('/', userHeader, c =>
            answerOrFail({
                log,
                message: 'Failed to get presets',
                context: c.req.valid('header'),
                run: () => c.json(data.presets(), 200),
                fail: () => c.json({ error: 'Failed to retrieve presets' }, 500),
            })
        )
        .put(
            '/:id',
            userHeader,
            zValidator('param', PresetParamSchema),
            zValidator('json', UpdatePresetBodySchema, (result, c) => {
                if (!result.success) return c.json({ error: 'Failed to update preset' }, 500);
            }),
            c => {
                const { id } = c.req.valid('param');
                const changes = c.req.valid('json');
                return answerOrFail({
                    log,
                    message: 'Failed to update preset',
                    context: { presetId: id, ...c.req.valid('header') },
                    run: () => {
                        repositories.preset.update({ id, changes, userId: currentUserId() });
                        notifyPresetUpdate({ action: 'updated', presetId: id, title: changes.title ?? null });
                        return c.json({ message: 'Preset updated successfully' }, 200);
                    },
                    fail: () => c.json({ error: 'Failed to update preset' }, 500),
                });
            }
        );
}
