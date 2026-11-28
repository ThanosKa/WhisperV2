import { z } from 'zod';

/**
 * The signed-in user the dashboard keeps in `localStorage` as `whisper_user`, parsed when it is read. A missing
 * name, email or plan reads as empty (as the pages showed it before); a value with no `uid` is no user.
 */
const UserProfileSchema = z.object({
    uid: z.string(),
    display_name: z.string().catch(''),
    email: z.string().catch(''),
    plan: z.string().optional().catch(undefined),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

const userInfoListeners: Array<(userInfo: UserProfile | null) => void> = [];

export const getUserInfo = (): UserProfile | null => {
    if (typeof window === 'undefined') return null;

    const storedUserInfo = localStorage.getItem('whisper_user');
    if (!storedUserInfo) return null;
    let stored: unknown;
    try {
        stored = JSON.parse(storedUserInfo);
    } catch {
        // Not JSON: dropped, as before.
        localStorage.removeItem('whisper_user');
        return null;
    }
    const profile = UserProfileSchema.safeParse(stored);
    return profile.success ? profile.data : null;
};

export const setUserInfo = ({ userInfo, skipEvents = false }: { userInfo: UserProfile | null; skipEvents?: boolean }) => {
    if (typeof window === 'undefined') return;

    if (userInfo) {
        localStorage.setItem('whisper_user', JSON.stringify(userInfo));
    } else {
        localStorage.removeItem('whisper_user');
    }

    if (!skipEvents) {
        userInfoListeners.forEach(listener => listener(userInfo));

        window.dispatchEvent(new Event('userInfoChanged'));
    }
};

export const onUserInfoChange = (listener: (userInfo: UserProfile | null) => void) => {
    userInfoListeners.push(listener);

    return () => {
        const index = userInfoListeners.indexOf(listener);
        if (index > -1) {
            userInfoListeners.splice(index, 1);
        }
    };
};

export const logout = async () => {
    // Clear local storage
    setUserInfo({ userInfo: null });
    localStorage.removeItem('openai_api_key');
    localStorage.removeItem('user_info');

    // Redirect to login
    window.location.href = new URL('/login', window.location.origin).toString();
};
