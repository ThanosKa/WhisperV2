'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export interface InputDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: string;
    defaultValue?: string;
    placeholder?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    loading?: boolean;
    onConfirm: (value: string) => void;
    onCancel?: () => void;
}

/** Asks for one line of text on the Kosmos dialog. Escape and the Cancel button also call `onCancel`. */
export function InputDialog({
    open,
    onOpenChange,
    title,
    description,
    defaultValue = '',
    placeholder = 'Enter value...',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    loading = false,
    onConfirm,
    onCancel,
}: InputDialogProps) {
    const [value, setValue] = useState(defaultValue);
    const inputRef = useRef<HTMLInputElement>(null);

    const [seen, setSeen] = useState({ open, defaultValue });
    if (seen.open !== open || seen.defaultValue !== defaultValue) {
        setSeen({ open, defaultValue });
        if (open) setValue(defaultValue);
    }

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = value.trim();
        if (!trimmed) return;
        onConfirm(trimmed);
        onOpenChange(false);
    };

    const cancel = () => {
        setValue(defaultValue);
        onOpenChange(false);
        onCancel?.();
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen, { reason }) => {
                onOpenChange(nextOpen);
                if (!nextOpen && reason === 'escape-key') onCancel?.();
            }}
        >
            <DialogContent className="sm:max-w-[425px]" initialFocus={inputRef}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description ? <DialogDescription>{description}</DialogDescription> : null}
                </DialogHeader>
                <form onSubmit={submit} className="flex min-h-0 flex-col">
                    <DialogBody>
                        <Input
                            ref={inputRef}
                            value={value}
                            onChange={e => setValue(e.target.value)}
                            placeholder={placeholder}
                            disabled={loading}
                            className="w-full"
                            maxLength={100}
                        />
                    </DialogBody>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={cancel} disabled={loading}>
                            {cancelLabel}
                        </Button>
                        <Button type="submit" disabled={!value.trim() || loading}>
                            {loading ? 'Please wait...' : confirmLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export default InputDialog;
