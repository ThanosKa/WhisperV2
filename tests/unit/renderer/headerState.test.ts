import { describe, expect, test } from 'vitest';
import type { SystemPermissions, UserState } from '../../../src/shared/ipcTypes';
import { HEADER_WINDOW_SIZES, headerKindFor } from '../../../src/renderer/header/header-state';
import {
    countdownText,
    headerShortcutKeys,
    listenButtonText,
    listenStatusOf,
    planLabel,
    planOf,
    planTooltip,
    pricingUrl,
    sttQuotaOf,
} from '../../../src/renderer/header/main-header-state';
import { allGranted, microphoneGranted, needsRequest, primaryButton } from '../../../src/renderer/header/permission-state';

// Which of its three states the header shows, and the window size of each, as the Lit
// HeaderController chose them.

const userState = ({ isLoggedIn }: { isLoggedIn: boolean }): UserState => ({
    currentUserMode: isLoggedIn ? 'webapp' : 'unauthenticated',
    hasCurrentUser: isLoggedIn,
    currentUserId: isLoggedIn ? 'u1' : null,
    isLoggedIn,
    currentUser: isLoggedIn ? { uid: 'u1' } : null,
});

const granted: SystemPermissions = { microphone: 'granted', screen: 'granted', needsSetup: false };
const notGranted: SystemPermissions = { microphone: 'not-determined', screen: 'granted', needsSetup: true };

describe('headerKindFor', () => {
    test('a signed-out user gets the sign-in header, whatever the permissions', () => {
        expect(headerKindFor({ userState: userState({ isLoggedIn: false }), permissions: { kind: 'checked', permissions: granted } })).toBe('auth');
        expect(headerKindFor({ userState: userState({ isLoggedIn: false }), permissions: { kind: 'failed' } })).toBe('auth');
    });

    test('a signed-in user with nothing to set up gets the main header', () => {
        expect(headerKindFor({ userState: userState({ isLoggedIn: true }), permissions: { kind: 'checked', permissions: granted } })).toBe('main');
    });

    test('a signed-in user with permissions to set up gets the permission setup', () => {
        expect(headerKindFor({ userState: userState({ isLoggedIn: true }), permissions: { kind: 'checked', permissions: notGranted } })).toBe(
            'permission'
        );
    });

    test('a failed permission check shows the permission setup', () => {
        expect(headerKindFor({ userState: userState({ isLoggedIn: true }), permissions: { kind: 'failed' } })).toBe('permission');
    });
});

describe('HEADER_WINDOW_SIZES', () => {
    test('are the Lit sizes: main 600x50, sign-in 260x50, permission setup 950x750', () => {
        expect(HEADER_WINDOW_SIZES).toEqual({
            main: { width: 600, height: 50 },
            auth: { width: 260, height: 50 },
            permission: { width: 950, height: 750 },
        });
    });
});

// The main header: its Listen button and plan label, as the Lit MainHeader drew them.

describe('listenStatusOf', () => {
    test("a successful change shows main's next status", () => {
        expect(listenStatusOf({ result: { success: true, nextStatus: 'inSession' } })).toBe('inSession');
        expect(listenStatusOf({ result: { success: true, nextStatus: 'paused' } })).toBe('paused');
        expect(listenStatusOf({ result: { success: true, nextStatus: 'beforeSession' } })).toBe('beforeSession');
    });

    test('a failed change goes back to before the session, whatever status it names', () => {
        expect(listenStatusOf({ result: { success: false, nextStatus: 'inSession', error: 'STT_AUDIO_QUOTA_EXCEEDED' } })).toBe('beforeSession');
        expect(listenStatusOf({ result: { success: false } })).toBe('beforeSession');
    });

    test('an empty status is before the session', () => {
        expect(listenStatusOf({ result: { success: true, nextStatus: '' } })).toBe('beforeSession');
    });
});

describe('listenButtonText', () => {
    test('names what a click does now', () => {
        expect(listenButtonText({ status: 'beforeSession' })).toBe('Listen');
        expect(listenButtonText({ status: 'inSession' })).toBe('Stop');
        expect(listenButtonText({ status: 'paused' })).toBe('Resume');
        expect(listenButtonText({ status: 'afterSession' })).toBe('Done');
    });
});

describe('the plan label', () => {
    test('names a paid plan, and offers the upgrade on any other', () => {
        expect(planLabel({ plan: 'pro' })).toBe('Pro plan');
        expect(planLabel({ plan: 'PRO_PLUS' })).toBe('Pro Plus plan');
        expect(planLabel({ plan: 'ultra' })).toBe('Ultra plan');
        expect(planLabel({ plan: 'free' })).toBe('Upgrade to Pro');
        expect(planLabel({ plan: 'team' })).toBe('Upgrade to Pro');
    });

    test('its tooltip gives the free responses left today, when the quota says', () => {
        expect(planTooltip({ plan: 'free', apiQuota: { daily: 10, used: 3, remaining: 7 } })).toBe('You have 7 free responses left today.');
        expect(planTooltip({ plan: 'free', apiQuota: { remaining: 0 } })).toBe('You have 0 free responses left today.');
        expect(planTooltip({ plan: 'free', apiQuota: null })).toBe('Free plan: limited responses.');
        expect(planTooltip({ plan: 'free', apiQuota: { remaining: '7' } })).toBe('Free plan: limited responses.');
        expect(planTooltip({ plan: 'pro', apiQuota: { remaining: 7 } })).toBe('You have unlimited responses.');
        expect(planTooltip({ plan: 'Ultra', apiQuota: null })).toBe('You have unlimited responses.');
    });

    test('a click opens the pricing page only on the free plan', () => {
        expect(pricingUrl({ plan: 'free', apiBaseUrl: 'https://www.app-whisper.com/' })).toBe('https://www.app-whisper.com/pricing');
        expect(pricingUrl({ plan: 'FREE', apiBaseUrl: 'http://127.0.0.1:4010' })).toBe('http://127.0.0.1:4010/pricing');
        expect(pricingUrl({ plan: 'free', apiBaseUrl: '' })).toBe('https://www.app-whisper.com/pricing');
        expect(pricingUrl({ plan: 'pro', apiBaseUrl: 'https://www.app-whisper.com' })).toBeNull();
        expect(pricingUrl({ plan: 'team', apiBaseUrl: 'https://www.app-whisper.com' })).toBeNull();
    });

    test('a user without a plan is on the free plan', () => {
        expect(planOf({ user: { uid: 'u1', plan: null } })).toBe('free');
        expect(planOf({ user: { uid: 'u1', plan: '' } })).toBe('free');
        expect(planOf({ user: { uid: 'u1', plan: 'pro' } })).toBe('pro');
    });
});

describe('the STT quota', () => {
    test('is used up when no audio seconds are left, until it resets', () => {
        expect(sttQuotaOf({ sttQuota: { audioSecondsRemaining: 0, resetAt: '2026-11-30T00:00:00.000Z' } })).toEqual({
            kind: 'exceeded',
            resetAt: '2026-11-30T00:00:00.000Z',
        });
        expect(sttQuotaOf({ sttQuota: { audioSecondsRemaining: -5 } })).toEqual({ kind: 'exceeded', resetAt: null });
    });

    test('is available while seconds are left, or the count is unknown', () => {
        expect(sttQuotaOf({ sttQuota: { audioSecondsRemaining: 120, resetAt: '2026-11-30T00:00:00.000Z' } })).toEqual({ kind: 'available' });
        expect(sttQuotaOf({ sttQuota: { audioSecondsRemaining: '0' } })).toEqual({ kind: 'available' });
        expect(sttQuotaOf({ sttQuota: {} })).toEqual({ kind: 'available' });
    });

    test('a profile without an STT quota leaves the shown quota as it is', () => {
        expect(sttQuotaOf({ sttQuota: null })).toBeUndefined();
        expect(sttQuotaOf({ sttQuota: undefined })).toBeUndefined();
    });
});

describe('countdownText', () => {
    const now = Date.parse('2026-11-29T12:00:00.000Z');

    test('counts down hours, minutes and seconds to the reset', () => {
        expect(countdownText({ resetAt: '2026-11-29T14:03:09.500Z', now })).toBe('2hr:3m:9s');
    });

    test('leaves out the hours under an hour', () => {
        expect(countdownText({ resetAt: '2026-11-29T12:00:45.000Z', now })).toBe('0m:45s');
        expect(countdownText({ resetAt: '2026-11-29T12:59:59.999Z', now })).toBe('59m:59s');
    });

    test('says Listen once the reset has passed, or with no reset time', () => {
        expect(countdownText({ resetAt: '2026-11-29T12:00:00.000Z', now })).toBe('Listen');
        expect(countdownText({ resetAt: '2026-11-29T11:00:00.000Z', now })).toBe('Listen');
        expect(countdownText({ resetAt: null, now })).toBe('Listen');
    });
});

describe('headerShortcutKeys', () => {
    test('draws an accelerator as one key cap per key, with the Mac symbols', () => {
        expect(headerShortcutKeys({ accelerator: 'CommandOrControl+Enter', isMac: true })).toEqual([
            { kind: 'text', text: '⌘' },
            { kind: 'text', text: '↵' },
        ]);
        expect(headerShortcutKeys({ accelerator: 'Alt+Shift+Tab', isMac: true })).toEqual([
            { kind: 'text', text: '⌥' },
            { kind: 'text', text: '⇧' },
            { kind: 'text', text: '⇥' },
        ]);
    });

    test('uses Ctrl off the Mac', () => {
        expect(headerShortcutKeys({ accelerator: 'CommandOrControl+Up', isMac: false })).toEqual([
            { kind: 'text', text: 'Ctrl' },
            { kind: 'text', text: '↑' },
        ]);
        expect(headerShortcutKeys({ accelerator: 'Control+Option+Escape', isMac: false })).toEqual([
            { kind: 'text', text: 'Ctrl' },
            { kind: 'text', text: '⌥' },
            { kind: 'text', text: '⎋' },
        ]);
    });

    test('draws the backslash as its own glyph, and any other key as it is', () => {
        expect(headerShortcutKeys({ accelerator: 'CommandOrControl+\\', isMac: true })).toEqual([{ kind: 'text', text: '⌘' }, { kind: 'backslash' }]);
        expect(headerShortcutKeys({ accelerator: 'Cmd+R', isMac: true })).toEqual([
            { kind: 'text', text: '⌘' },
            { kind: 'text', text: 'R' },
        ]);
    });

    test('draws nothing for a shortcut with no accelerator', () => {
        expect(headerShortcutKeys({ accelerator: undefined, isMac: true })).toEqual([]);
        expect(headerShortcutKeys({ accelerator: '', isMac: true })).toEqual([]);
    });
});

// The permission setup: its two steps and the button that ends them, as the Lit PermissionHeader had them.

describe('the permission setup', () => {
    test('is done when both microphone and screen recording are granted', () => {
        expect(allGranted({ microphone: 'granted', screen: 'granted' })).toBe(true);
        expect(allGranted({ microphone: 'granted', screen: 'denied' })).toBe(false);
        expect(allGranted({ microphone: 'unknown', screen: 'granted' })).toBe(false);
    });

    test('the first step has Next', () => {
        expect(primaryButton({ step: 'permissions', isLoggedIn: true, allGranted: false })).toEqual({
            label: 'Next',
            disabled: false,
            action: 'next',
        });
        expect(primaryButton({ step: 'permissions', isLoggedIn: false, allGranted: true })).toEqual({
            label: 'Next',
            disabled: false,
            action: 'next',
        });
    });

    test('the commands step asks a signed-out user to log in', () => {
        expect(primaryButton({ step: 'commands', isLoggedIn: false, allGranted: false })).toEqual({
            label: 'Login',
            disabled: false,
            action: 'login',
        });
        expect(primaryButton({ step: 'commands', isLoggedIn: false, allGranted: true })).toEqual({
            label: 'Login',
            disabled: false,
            action: 'login',
        });
    });

    test('the commands step continues a signed-in user once everything is granted', () => {
        expect(primaryButton({ step: 'commands', isLoggedIn: true, allGranted: true })).toEqual({
            label: 'Continue',
            disabled: false,
            action: 'continue',
        });
        expect(primaryButton({ step: 'commands', isLoggedIn: true, allGranted: false })).toEqual({
            label: 'Continue',
            disabled: true,
            action: 'back-to-permissions',
        });
    });

    test('asks macOS for a permission it has not granted, of any other status', () => {
        expect(needsRequest({ status: 'granted' })).toBe(false);
        for (const status of ['not-determined', 'denied', 'restricted', 'unknown'] as const) {
            expect(needsRequest({ status })).toBe(true);
        }
    });

    test("the microphone counts as granted when macOS's answer says so", () => {
        expect(microphoneGranted({ result: { success: true, status: 'granted' } })).toBe(true);
        expect(microphoneGranted({ result: { success: true } })).toBe(true);
        expect(microphoneGranted({ result: { success: false, status: 'denied' } })).toBe(false);
        expect(microphoneGranted({ result: { success: false, error: 'Not supported' } })).toBe(false);
    });
});
