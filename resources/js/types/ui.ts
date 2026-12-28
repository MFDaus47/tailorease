import type { ReactNode } from 'react';

export type FlashToast = {
    type: 'success' | 'info' | 'warning' | 'error';
    message: string;
};

export type AuthLayoutProps = {
    children?: ReactNode;
    name?: string;
    title?: string;
    description?: string;
    /** Where Back leads when there is no earlier page. Null hides Back, for a page with nowhere to go back to. */
    back?: string | null;
};
