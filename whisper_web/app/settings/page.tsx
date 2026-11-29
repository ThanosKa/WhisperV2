'use client';

import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/lib/auth';
import SettingsTabs from '@/components/settings/SettingsTabs';
import { useRouter } from 'next/navigation';

export default function SettingsPage() {
    const { user: userInfo, isLoading, mode } = useAuth();
    const router = useRouter();

    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-600 mx-auto"></div>
                    <p className="mt-4 text-gray-600">Loading...</p>
                </div>
            </div>
        );
    }

    if (!userInfo) {
        router.push('/login');
        return null;
    }

    const isWebappMode = mode === 'webapp';

    const deriveInitials = (value: string) => {
        const trimmedValue = value.trim();
        if (!trimmedValue) {
            return '?';
        }

        const parts = trimmedValue.split(/\s+/).filter(Boolean);

        if (parts.length === 1) {
            const onlyPart = parts[0] ?? '';
            const cleaned = onlyPart.replace(/[^a-zA-Z0-9]/g, '');
            if (cleaned.length >= 1) {
                return cleaned.slice(0, 1).toUpperCase();
            }
            return onlyPart.slice(0, 1).toUpperCase();
        }

        return parts
            .slice(0, 2)
            .map(part => part.charAt(0))
            .join('')
            .toUpperCase();
    };

    const normalizedDisplayName = userInfo.display_name.trim();
    const profileName = normalizedDisplayName.length > 0 ? normalizedDisplayName : userInfo.email;
    const profileInitials = deriveInitials(profileName);
    const modeBadgeLabel = isWebappMode ? 'Cloud authenticated' : 'Local mode';
    const modeSummary = isWebappMode ? 'Signed in with your Whisper web account.' : 'Running locally without cloud authentication.';
    const pricingUrl = 'https://www.app-whisper.com/pricing';
    const planValue = (userInfo.plan || 'free').toLowerCase();
    const normalizedPlan = planValue.slice(0, 1).toUpperCase() + planValue.slice(1);
    const profileDetails: Array<{ label: string; value: string; href?: string }> = [
        { label: 'Display Name', value: profileName },
        { label: 'Primary Email', value: userInfo.email },
        { label: 'Account ID', value: userInfo.uid },
        { label: 'Current Plan', value: normalizedPlan, href: pricingUrl },
        { label: 'Sign-in Method', value: isWebappMode ? 'Whisper web account' : 'Local desktop session' },
        { label: 'Data Storage', value: isWebappMode ? 'Synced securely with Whisper services' : 'Stored locally on this device' },
    ];

    // Display name and account deletion are disabled in the localhost webapp

    // Logout is desktop-only; UI removed in localhost webapp

    return (
        <div className="bg-stone-50 min-h-screen">
            <div className="px-8 py-8">
                <div className="mb-6">
                    <p className="text-xs text-gray-500 mb-1">Settings</p>
                    <h1 className="text-3xl font-bold text-gray-900">Personal Settings</h1>
                </div>

                <SettingsTabs className="mb-8" />

                <div className="space-y-8 max-w-5xl">
                    <Card className="overflow-hidden">
                        <CardHeader className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-4">
                                <Avatar className="h-16 w-16 border border-border">
                                    <AvatarFallback className="bg-avatar-fallback text-lg font-semibold uppercase text-white">{profileInitials}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <CardTitle className="text-2xl">{profileName}</CardTitle>
                                    <CardDescription>{modeSummary}</CardDescription>
                                </div>
                            </div>
                            <Badge variant={isWebappMode ? 'primary' : 'secondary'} className="self-start sm:self-auto">
                                {modeBadgeLabel}
                            </Badge>
                        </CardHeader>
                        <CardContent className="pt-0">
                            <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
                                {profileDetails.map(detail => {
                                    const isPlanDetail = detail.label === 'Current Plan' && detail.href;
                                    return (
                                        <div key={detail.label} className="space-y-1">
                                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{detail.label}</p>
                                            {isPlanDetail ? (
                                                <a
                                                    href={detail.href}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-sm font-medium text-primary break-all cursor-pointer hover:underline"
                                                >
                                                    {detail.value}
                                                </a>
                                            ) : (
                                                <p className="text-sm font-medium text-foreground break-all">{detail.value}</p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
