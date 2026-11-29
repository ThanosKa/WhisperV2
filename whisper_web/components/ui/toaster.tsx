'use client';

import { Toaster as KosmosToaster } from '@/components/ui/toast';

/** The dashboard's notifications: Kosmos's toast, one at a time as before, each closing after 5 seconds. */
export function Toaster() {
    return <KosmosToaster limit={1} timeout={5000} />;
}
