import type { UserProfile } from './types';

const userInfoListeners: Array<(userInfo: UserProfile | null) => void> = [];

export const getUserInfo = (): UserProfile | null => {
    if (typeof window === 'undefined') return null;

    const storedUserInfo = localStorage.getItem('whisper_user');
    if (storedUserInfo) {
        try {
            return JSON.parse(storedUserInfo);
        } catch (error) {
            console.error('Failed to parse user info:', error);
            localStorage.removeItem('whisper_user');
        }
    }
    return null;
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
