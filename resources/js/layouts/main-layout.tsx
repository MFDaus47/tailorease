import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { CustomerShell } from '@/components/layouts/CustomerShell';
import Header from '@/components/layouts/NewHeader';
import Sidebar from '@/components/layouts/NewSidebar';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetTitle,
} from '@/components/ui/sheet';

// One place for tab titles, so no page shows a bare app name.
const PAGE_TITLES: Record<string, string> = {
    CustomerDashboard: 'Your orders',
    ApparelCatalog: 'Catalog',
    OrderForm: 'New order',
    MyOrders: 'My orders',
    OrderTracking: 'Order',
    Checkout: 'Pay',
    PaymentSuccess: 'Payment sent',
    PaymentFailed: 'Payment not recorded',
    Notifications: 'Notifications',
    TailorDashboard: 'Today',
    IncomingOrders: 'New orders',
    AllOrders: 'All orders',
    KanbanBoard: 'Production board',
    PaymentsToVerify: 'Payments to verify',
    ManageCatalog: 'Manage catalog',
    Reports: 'Reports',
    WorkloadCalendar: 'Workload',
    Users: 'Users',
    PrintLab: 'Print lab',
};

export default function MainLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { props, component, url } = usePage();
    const { auth } = props as any;
    // The drawer is open only on the page it was opened on, so any navigation closes it.
    const [menuUrl, setMenuUrl] = useState<string | null>(null);
    const menuOpen = menuUrl === url;

    const title = PAGE_TITLES[component];

    // Customers get a website-style frame; the tailor keeps the sidebar that suits a day of desk work.
    if (auth?.user?.role !== 'tailor') {
        return <CustomerShell title={title}>{children}</CustomerShell>;
    }

    return (
        <div className="flex h-dvh overflow-hidden">
            {title && <Head title={title} />}
            <a
                href="#main"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
            >
                Skip to content
            </a>

            <div className="hidden md:flex">
                <Sidebar user={auth.user} />
            </div>

            <Sheet
                open={menuOpen}
                onOpenChange={(open) => setMenuUrl(open ? url : null)}
            >
                <SheetContent
                    side="left"
                    className="w-64 border-0 bg-sidebar p-0 [&>button]:text-sidebar-foreground"
                >
                    <SheetTitle className="sr-only">Menu</SheetTitle>
                    <SheetDescription className="sr-only">
                        Pages in Tailor-Ease
                    </SheetDescription>
                    {/* A link to the page already open changes no address, so the drawer is told to close. */}
                    <Sidebar
                        user={auth.user}
                        onNavigate={() => setMenuUrl(null)}
                    />
                </SheetContent>
            </Sheet>

            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Header onMenu={() => setMenuUrl(url)} />
                <main
                    id="main"
                    tabIndex={-1}
                    className="min-w-0 flex-1 overflow-x-auto overflow-y-auto p-4 focus:outline-none md:p-6"
                >
                    {children}
                </main>
            </div>
        </div>
    );
}
