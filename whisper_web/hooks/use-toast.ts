'use client';

import { toast as toastManager } from '@/components/ui/toast';

/** One notification: a title, an optional line below it, and `destructive` for a failure. */
type ToastInput = {
    title: string;
    description?: string;
    variant?: 'default' | 'destructive';
};

/** Shows a notification in the dashboard's `Toaster` (Kosmos toast). Returns its id. */
function toast({ title, description, variant = 'default' }: ToastInput) {
    return toastManager.add({
        title,
        ...(description === undefined ? {} : { description }),
        ...(variant === 'destructive' ? { type: 'error' } : {}),
    });
}

function useToast() {
    return { toast };
}

export { useToast, toast };
