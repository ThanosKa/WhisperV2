import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isServedByDesktop } from './api/auth';
import { getUserProfile } from './api/user';
import { setUserInfo } from './api/userInfo';
import type { UserProfile } from './api/types';
// Removed Firebase imports - using webapp authentication

type AuthState = { user: UserProfile | null; isLoading: boolean; mode: 'local' | 'webapp' | null };

export const useAuth = (): AuthState => {
    const [user, setUser] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [mode, setMode] = useState<AuthState['mode']>(null);
    const lastSyncTimeRef = useRef(0); // Debounce mechanism shared across events

    useEffect(() => {
        // Check both localStorage and API for user info
        const checkStoredAuth = async () => {
            try {
                // Detect electron mode: the desktop app serves the API on this origin
                const isElectronMode = await isServedByDesktop();
                console.log(isElectronMode ? '🖥️ Detected Electron mode' : '🌐 Detected Web mode');

                if (isElectronMode) {
                    // In Electron mode, SERVER IS AUTHORITATIVE
                    try {
                        console.log('🔍 Fetching server-authoritative user profile...');
                        const apiUser = await getUserProfile();
                        if (apiUser && apiUser.uid) {
                            const profile: UserProfile = {
                                uid: apiUser.uid,
                                display_name: apiUser.display_name,
                                email: apiUser.email,
                                plan: 'plan' in apiUser ? apiUser.plan : undefined,
                            };
                            // Overwrite localStorage to ensure headers match server user
                            setUserInfo({ userInfo: profile, skipEvents: true });
                            setMode('webapp');
                            setUser(profile);
                            setIsLoading(false);
                            return;
                        }
                    } catch (apiError) {
                        console.log('📱 API error (server-authoritative):', apiError);
                        // Treat as logged out in Electron mode
                        setMode(null);
                        setUser(null);
                        setUserInfo({ userInfo: null });
                        setIsLoading(false);
                        return;
                    }
                } else {
                    // Web mode: Check localStorage for webapp authentication
                    const storedUserInfo = localStorage.getItem('whisper_user');
                    if (storedUserInfo) {
                        const profile = JSON.parse(storedUserInfo);
                        if (profile.uid && profile.uid !== 'default_user') {
                            console.log('🌐 Webapp mode activated from localStorage:', profile.uid);
                            setMode('webapp');
                            setUser(profile);
                            setIsLoading(false);
                            return;
                        }
                    }
                }

                // Remain unauthenticated; protected routes will redirect
                console.log('🚫 No authenticated user detected');
                setMode(null);
                setUser(null);
                setUserInfo({ userInfo: null });
            } catch (error) {
                console.error('Error checking stored auth:', error);
                setMode(null);
                setUser(null);
                setUserInfo({ userInfo: null });
            }
            setIsLoading(false);
        };

        checkStoredAuth();

        // Listen for storage changes (e.g., from authentication in another tab)
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === 'whisper_user') {
                console.log('🔄 localStorage change detected, rechecking auth...');
                checkStoredAuth();
            }
        };

        const handleUserInfoChanged = () => {
            const now = Date.now();
            // Debounce: Only trigger if at least 100ms have passed since last sync
            if (now - lastSyncTimeRef.current < 100) {
                console.log('🔄 userInfoChanged debounced (too frequent)');
                return;
            }
            lastSyncTimeRef.current = now;
            console.log('🔄 userInfoChanged event detected, rechecking auth...');
            checkStoredAuth();
        };

        window.addEventListener('storage', handleStorageChange);
        window.addEventListener('userInfoChanged', handleUserInfoChanged);

        // 🔥 Additional listener for desktop app sync
        const handleBeforeUnload = () => {
            // Final sync check before page unload
            const storedUser = localStorage.getItem('whisper_user');
            if (storedUser && JSON.parse(storedUser).uid && JSON.parse(storedUser).uid !== 'default_user') {
                console.log('🔄 Page unload - ensuring user sync is complete');
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            window.removeEventListener('userInfoChanged', handleUserInfoChanged);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, []);

    return { user, isLoading, mode };
};

export const useRedirectIfNotAuth = () => {
    const { user, isLoading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isLoading && (!user || !user.uid)) {
            router.push('/login');
        }
    }, [user, isLoading, router]);

    return user;
};
