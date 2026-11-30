import { useEffect, useRef, useState } from 'react';
import { useIpcEvent } from '@/renderer/shared/hooks/use-ipc-event';
import type { UserState } from '@/shared/ipc-types';
import { AuthHeader } from './auth-header';
import { HEADER_WINDOW_SIZES, headerKindFor, type HeaderKind, type HeaderView, type PermissionCheck } from './header-state';
import { DragHandle, MainHeader } from './main-header';
import { PermissionSetup } from './permission-setup';

// The header window: the main header, sign-in or the permission setup, picked from the user state
// main sends (`user-state-changed`, and `get-current-user` at start) and macOS's permissions. Main
// is asked for the window size of a state before the state is shown, and told which state shows
// (`header-state-changed`): it opens the feature windows with the main header only.

export function HeaderWindow() {
    // Nothing shows until the first user state has been read
    const [view, setView] = useState<HeaderView | null>(null);
    // The state shown, read by the transitions below while they wait on main
    const shownKind = useRef<HeaderKind | null>(null);

    // A state already shown stays as it is, as the Lit header kept its element
    const show = (next: HeaderView) => {
        if (shownKind.current === next.kind) return;
        shownKind.current = next.kind;
        setView(next);
    };

    const resize = (kind: HeaderKind) => window.api.header.resize(HEADER_WINDOW_SIZES[kind]).catch(() => undefined);

    const showAuth = async ({ startLogin }: { startLogin: boolean }) => {
        await resize('auth');
        show({ kind: 'auth', startLogin });
    };

    // Never the main header without a signed-in user. Shown again, it still asks for its size.
    const showMain = async () => {
        try {
            const userState = await window.api.common.getCurrentUser();
            if (!userState.isLoggedIn) return;
        } catch {
            return;
        }
        await resize('main');
        show({ kind: 'main' });
    };

    // Settings' "View Onboarding" forces the setup even when nothing needs it
    const showPermission = async ({ force }: { force: boolean }) => {
        if (!force && shownKind.current === 'permission') return;
        await resize('permission');
        show({ kind: 'permission' });
    };

    const showFor = async (userState: UserState) => {
        if (!userState.isLoggedIn) return showAuth({ startLogin: false });
        const permissions = await window.api.permissions.check().then(
            (answer): PermissionCheck => ({ kind: 'checked', permissions: answer }),
            (): PermissionCheck => ({ kind: 'failed' })
        );
        switch (headerKindFor({ userState, permissions })) {
            case 'auth':
                return showAuth({ startLogin: false });
            case 'main':
                return showMain();
            case 'permission':
                return showPermission({ force: false });
        }
    };

    // The setup's Continue: main reads the model state again, then the main header shows
    const continueFromPermission = async () => {
        await window.api.model.reInitializeState();
        await showMain();
    };

    useIpcEvent({ channel: 'user-state-changed', listener: userState => void showFor(userState) });
    useIpcEvent({ channel: 'header:force-show-permission', listener: () => void showPermission({ force: true }) });

    useEffect(() => {
        window.api.common
            .getCurrentUser()
            .then(showFor)
            .catch(() => undefined);
        // Runs on mount only: later user states arrive as events.
    }, []);

    useEffect(() => {
        if (view !== null) window.api.header.notifyState({ state: view.kind });
    }, [view?.kind]);

    return (
        <div tabIndex={0} className="flex items-center gap-2 font-sans outline-none">
            {view !== null && <ShownHeader view={view} onContinue={continueFromPermission} onLogin={() => void showAuth({ startLogin: true })} />}
        </div>
    );
}

function ShownHeader({ view, onContinue, onLogin }: { view: HeaderView; onContinue: () => Promise<void>; onLogin: () => void }) {
    switch (view.kind) {
        case 'main':
            return (
                <>
                    <MainHeader />
                    <DragHandle />
                </>
            );
        case 'auth':
            return <AuthHeader startLogin={view.startLogin} />;
        case 'permission':
            return <PermissionSetup onContinue={() => void onContinue().catch(() => undefined)} onLogin={onLogin} />;
    }
}
