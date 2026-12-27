import { Head, Link } from '@inertiajs/react';
import AppLogoIcon from '@/components/app-logo-icon';

type Shop = { name: string; address: string; phone: string; email: string };

const en = [
    [
        'What we collect',
        'Your name, email address, phone number, organisation and delivery address; your orders, designs and uploaded artwork; your payments and receipts; and the messages you send about an order.',
    ],
    [
        'Why we use it',
        'To make and deliver your order, take payment, keep in touch about it, and keep the shop’s accounting records. We do not sell your details or use them for advertising.',
    ],
    [
        'Who can see it',
        'You, and the tailor who runs the shop. Our email provider sees your address when we send you a message. If you switch on WhatsApp messages in Settings, the text of order messages also travels through WhatsApp, and you can switch it off again at any time. Nobody else.',
    ],
    [
        'How long we keep it',
        'Orders, payments and messages are kept for seven years because they are accounting records. After that, your account is made anonymous. In-app notifications are deleted after 12 months.',
    ],
    [
        'Your rights',
        'You can see and correct your details under Settings, download everything we hold about you (Settings → Download my data), and delete your account. Deleting it removes your name and contact details; the orders stay as anonymous shop records.',
    ],
];

const ms = [
    [
        'Maklumat yang kami kumpul',
        'Nama, alamat e-mel, nombor telefon, organisasi dan alamat penghantaran anda; tempahan, reka bentuk dan karya seni yang dimuat naik; bayaran dan resit; serta mesej yang anda hantar tentang sesuatu tempahan.',
    ],
    [
        'Tujuan penggunaan',
        'Untuk menyiapkan dan menghantar tempahan anda, menerima bayaran, berhubung dengan anda, dan menyimpan rekod perakaunan kedai. Kami tidak menjual maklumat anda dan tidak menggunakannya untuk pengiklanan.',
    ],
    [
        'Siapa yang boleh melihatnya',
        'Anda, dan tukang jahit yang mengendalikan kedai. Penyedia e-mel kami melihat alamat anda apabila kami menghantar mesej. Jika anda membuka mesej WhatsApp dalam Tetapan, teks mesej tempahan juga melalui WhatsApp, dan anda boleh menutupnya pada bila-bila masa. Tiada orang lain.',
    ],
    [
        'Tempoh simpanan',
        'Tempahan, bayaran dan mesej disimpan selama tujuh tahun kerana ia rekod perakaunan. Selepas itu akaun anda dijadikan tanpa nama. Notifikasi dalam aplikasi dipadam selepas 12 bulan.',
    ],
    [
        'Hak anda',
        'Anda boleh melihat dan membetulkan maklumat anda di Tetapan, memuat turun semua data yang kami simpan (Tetapan → Muat turun data saya), dan memadam akaun anda. Pemadaman membuang nama dan maklumat hubungan anda; tempahan kekal sebagai rekod kedai tanpa nama.',
    ],
];

function Section({ title, items }: { title: string; items: string[][] }) {
    return (
        <section className="space-y-4">
            <h2 className="text-xl font-semibold">{title}</h2>
            {items.map(([heading, text]) => (
                <div key={heading}>
                    <h3 className="font-medium">{heading}</h3>
                    <p className="text-[#706f6c] dark:text-[#A1A09A]">{text}</p>
                </div>
            ))}
        </section>
    );
}

export default function Privacy({
    shop,
    version,
}: {
    shop: Shop;
    version: string;
}) {
    return (
        <>
            <Head title="Privacy notice" />
            <main className="mx-auto max-w-3xl space-y-10 px-6 py-12 text-[#1b1b18] dark:text-[#EDEDEC]">
                <header>
                    <Link
                        href="/"
                        className="mb-6 inline-flex min-h-11 items-center gap-2.5"
                    >
                        <AppLogoIcon className="size-9 flex-none" />
                        <span className="font-display text-2xl leading-none font-bold tracking-tight">
                            {shop.name}
                        </span>
                    </Link>
                    <h1 className="text-3xl font-semibold">
                        Privacy notice / Notis privasi
                    </h1>
                    <p className="mt-2 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                        {shop.name} · version {version}
                    </p>
                </header>
                <Section title="English" items={en} />
                <Section title="Bahasa Malaysia" items={ms} />
                <section>
                    <h2 className="text-xl font-semibold">
                        Contact / Hubungi kami
                    </h2>
                    <p className="text-[#706f6c] dark:text-[#A1A09A]">
                        {shop.name}, {shop.address} · {shop.phone} ·{' '}
                        {shop.email}
                    </p>
                </section>
            </main>
        </>
    );
}
