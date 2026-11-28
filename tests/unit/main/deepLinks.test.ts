import { EventEmitter } from 'node:events';
import { describe, expect, test } from 'vitest';
import { setupDeepLinks, type ProtocolApp, type SignInAuth } from '../../../src/main/deepLinks';
import { createWindowsRecorder } from '../../support/windowsRecorder';

// A fake `app`: a real EventEmitter that also answers the protocol-registration calls.
function createFakeApp({ registered = false } = {}) {
    const emitter = new EventEmitter();
    const registrations: unknown[][] = [];
    const app = Object.assign(emitter, {
        isPackaged: true,
        isDefaultProtocolClient: () => registered,
        setAsDefaultProtocolClient: (...args: unknown[]) => {
            registrations.push(args);
            return true;
        },
    }) satisfies ProtocolApp;
    return { app, registrations };
}

function createFakeAuth() {
    const signIns: unknown[] = [];
    let failWith: Error | null = null;
    const auth: SignInAuth = {
        completeSignIn: request => {
            signIns.push(request);
            return failWith ? Promise.reject(failWith) : Promise.resolve();
        },
    };
    return {
        auth,
        signIns,
        failNextWith(error: Error) {
            failWith = error;
        },
    };
}

function setup({ platform = 'darwin', argv = ['electron'], registered = false }: { platform?: NodeJS.Platform; argv?: string[]; registered?: boolean } = {}) {
    const { app, registrations } = createFakeApp({ registered });
    const windows = createWindowsRecorder({ open: ['header'] });
    const deepLinks = setupDeepLinks({ app, windows, platform, argv, execPath: '/Whisper', defaultApp: false });
    const fakeAuth = createFakeAuth();
    const openUrl = (url: string) => {
        let prevented = false;
        app.emit('open-url', { preventDefault: () => (prevented = true) }, url);
        return prevented;
    };
    // Lets the handler's promise finish.
    const settle = () => new Promise(resolve => setImmediate(resolve));
    return { app, registrations, windows, deepLinks, ...fakeAuth, openUrl, settle };
}

const loadedUrls = (windows: ReturnType<typeof createWindowsRecorder>) => windows.requests.flatMap(r => (r.method === 'loadUrl' ? [r.url] : []));

describe('deepLinks', () => {
    test('registers whisper:// once, and not again when it is already registered', () => {
        expect(setup().registrations).toEqual([['whisper']]);
        expect(setup({ registered: true }).registrations).toEqual([]);
    });

    test('a sign-in link signs in with the session and the user in the link, then focuses the header', async () => {
        const { deepLinks, auth, signIns, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: 'http://127.0.0.1:5000' });

        expect(openUrl('whisper://login?sessionUuid=s-1&uid=u-1&email=a%40b.c&displayName=Ada%20L')).toBe(true);
        await settle();

        expect(signIns).toEqual([{ sessionUuid: 's-1', deepLinkUser: { uid: 'u-1', email: 'a@b.c', displayName: 'Ada L' } }]);
        expect(windows.requests).toContainEqual({ method: 'focus', window: 'header' });
    });

    test('a refused sign-in sends auth-failed with the reason', async () => {
        const { deepLinks, auth, failNextWith, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: null });
        failNextWith(new Error('Session not found'));

        openUrl('whisper://auth-success?sessionUuid=s-1');
        await settle();

        expect(windows.argsSentTo({ window: 'header', channel: 'auth-failed' })).toEqual([[{ message: 'Session not found' }]]);
    });

    test('a link that arrives before startup is kept and handled on start', async () => {
        const { deepLinks, auth, signIns, openUrl, settle } = setup();

        openUrl('whisper://login?sessionUuid=early');
        await settle();
        expect(signIns).toEqual([]);

        deepLinks.start({ auth, dashboardUrl: null });
        await settle();
        expect(signIns).toEqual([{ sessionUuid: 'early', deepLinkUser: null }]);
    });

    test('the personalize link opens the dashboard settings page at the address it was given', async () => {
        const { deepLinks, auth, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: 'http://127.0.0.1:5000' });

        openUrl('whisper://personalize');
        await settle();

        expect(loadedUrls(windows)).toEqual(['http://127.0.0.1:5000/settings']);
    });

    test('any other link opens the dashboard page of that name', async () => {
        const { deepLinks, auth, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: 'http://127.0.0.1:5000' });

        openUrl('whisper://activity');
        await settle();

        expect(loadedUrls(windows)).toEqual(['http://127.0.0.1:5000/activity']);
    });

    test('without a dashboard address a navigation link only focuses', async () => {
        const { deepLinks, auth, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: null });

        openUrl('whisper://personalize');
        await settle();

        expect(loadedUrls(windows)).toEqual([]);
    });

    test('a link that is not whisper:// is ignored', async () => {
        const { deepLinks, auth, signIns, windows, openUrl, settle } = setup();
        deepLinks.start({ auth, dashboardUrl: 'http://127.0.0.1:5000' });

        openUrl('https://example.test/login?sessionUuid=x');
        await settle();

        expect(signIns).toEqual([]);
        expect(loadedUrls(windows)).toEqual([]);
    });

    test('a second launch focuses the app and handles the link in its command line', async () => {
        const { app, deepLinks, auth, windows, signIns, settle } = setup({ platform: 'win32' });
        deepLinks.start({ auth, dashboardUrl: null });

        app.emit('second-instance', {}, ['Whisper.exe', 'whisper://login?sessionUuid=s-2']);
        await settle();

        expect(windows.requests).toContainEqual({ method: 'focusApp' });
        expect(signIns).toEqual([{ sessionUuid: 's-2', deepLinkUser: null }]);
    });

    test('a second launch without a link only focuses the app', async () => {
        const { app, deepLinks, auth, windows, signIns, settle } = setup({ platform: 'linux' });
        deepLinks.start({ auth, dashboardUrl: null });

        app.emit('second-instance', {}, ['whisper', '--flag']);
        await settle();

        expect(windows.requests).toContainEqual({ method: 'focusApp' });
        expect(signIns).toEqual([]);
    });

    test('on Windows a link that launched the app is kept until start', async () => {
        const { deepLinks, auth, signIns, settle } = setup({ platform: 'win32', argv: ['Whisper.exe', 'whisper://login?sessionUuid=cold'] });

        deepLinks.start({ auth, dashboardUrl: null });
        await settle();

        expect(signIns).toEqual([{ sessionUuid: 'cold', deepLinkUser: null }]);
    });
});
