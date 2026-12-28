/** The page a person's logo leads to: the tailor's Today page, a customer's orders, or the public home page. */
export function homePath(role?: string | null): string {
    if (!role) {
        return '/';
    }

    return role === 'tailor' ? '/tailor/dashboard' : '/dashboard';
}
