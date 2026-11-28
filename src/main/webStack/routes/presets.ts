import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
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
        .get('/', userHeader, c => {
            try {
                return c.json(data.presets(), 200);
            } catch (err) {
                log.error({ err, ...c.req.valid('header') }, 'Failed to get presets');
                return c.json({ error: 'Failed to retrieve presets' }, 500);
            }
        })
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
                try {
                    repositories.preset.update({ id, changes, userId: currentUserId() });
                    notifyPresetUpdate({ action: 'updated', presetId: id, title: changes.title ?? null });
                    return c.json({ message: 'Preset updated successfully' }, 200);
                } catch (err) {
                    log.error({ err, presetId: id, ...c.req.valid('header') }, 'Failed to update preset');
                    return c.json({ error: 'Failed to update preset' }, 500);
                }
            }
        );
}
