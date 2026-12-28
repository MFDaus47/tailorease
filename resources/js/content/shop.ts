/**
 * Shop facts and policy wording shown on the public pages (/help/*).
 *
 * TODO(reezal): the address is the one Firdaus gave (28 Dec 2026). Everything else below is placeholder wording for
 * the demo, not confirmed by Reezal: phone, email, hours, times, deadlines and policies. This is the only file to edit.
 *
 * The placeholder phone cannot reach a stranger: a real 011 number has eight digits after the 011, and this one has
 * seven. The email is on the project's own domain for the same reason, and is the one the live server has as
 * SHOP_EMAIL, which the privacy page, invoices and receipts show. Change both together.
 */
const ADDRESS =
    "6575, Jalan Kluang, Kampung Parit Jelutong, 86400 Parit Raja, Johor Darul Ta'zim";

export const SHOP = {
    name: 'Reezal Apparels & Services',
    address: ADDRESS,
    phone: '011-274 6583',
    email: 'shop.tailor-ease@mfdaus.dev',
    hours: [
        ['Monday to Friday', '10:00 am to 6:00 pm'],
        ['Saturday', '10:00 am to 2:00 pm'],
        ['Sunday and public holidays', 'Closed'],
    ] as [string, string][],
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`,
};

export type Section = { title: string; body: string[] };

export type InfoPage = {
    title: string;
    intro: string;
    sections: Section[];
};

export const INFO_PAGES: Record<string, InfoPage> = {
    faq: {
        title: 'Questions and answers',
        intro: 'The short answers to what students and clubs ask us most.',
        sections: [
            {
                title: 'How do I order?',
                body: [
                    'Make an account, pick a cut from the catalog, design it in the designer, then send the order. The shop looks at it first. If it is a go, you pay the deposit and we start.',
                ],
            },
            {
                title: 'How long does an order take?',
                body: [
                    'Usually 14 to 21 working days after the deposit. Each product page shows its own time. If you need it for an event, put the date on the order and we will tell you straight away if it is too tight.',
                ],
            },
            {
                title: 'Is there a minimum order?',
                body: [
                    'Usually 6 pieces per design. Smaller orders are looked at case by case, so send the order and we will reply.',
                ],
            },
            {
                title: 'Can I upload my own logo?',
                body: [
                    'Yes. PNG, JPG, SVG, PDF and AI files work. A vector file (SVG, PDF or AI) gives the sharpest print.',
                ],
            },
            {
                title: 'How do I pay?',
                body: [
                    'Pay online with FPX, card or an e-wallet, or pay by bank transfer, DuitNow or cash at the shop. A deposit starts the order and the rest is paid before pick-up.',
                ],
            },
            {
                title: 'Can I change my order after sending it?',
                body: [
                    // TODO(reezal): confirm this wording, and whether cutting back after the cloth is cut should cost anything.
                    'Before we accept it, open the order and edit it. After that, use "Request a change" on the order page to ask for different quantities, up to 48 hours after sewing starts. We may say no, or suggest a new date. The order only changes if it is agreed, and the new total cannot be less than what you have already paid. For anything else, message the shop on the order page.',
                ],
            },
            {
                title: 'Do you deliver?',
                body: [
                    'You can pick up at the shop or ask for delivery within Malaysia. Delivery cost depends on the weight and the address, and we tell you before you pay for it.',
                ],
            },
        ],
    },
    terms: {
        title: 'Terms of service',
        intro: 'The plain version of how orders work between you and the shop.',
        sections: [
            {
                title: 'Your order',
                body: [
                    'Sending an order is a request. The order only starts when the shop accepts it and you pay the deposit. The price on the order is the price we use, even if the catalog changes later.',
                ],
            },
            {
                title: 'Your artwork',
                body: [
                    'You must have the right to use any logo, picture or text you upload. We may refuse artwork that is unlawful, hateful or that copies someone else’s brand. We keep your files private and use them only to make your order.',
                ],
            },
            {
                title: 'Colours and sizes',
                body: [
                    'Colours on a screen can look slightly different from the printed or sewn cloth. Check the size chart on the product page before you order. We make what you ordered, so please check the sizes you enter.',
                ],
            },
            {
                title: 'Payment',
                body: [
                    'A deposit is paid first and the balance before pick-up or delivery. A payment counts only when the shop has confirmed it, or when our payment provider has told us it was paid.',
                ],
            },
            {
                title: 'Delays',
                body: [
                    'Dates we give are our best estimate. If we are going to be late we will tell you as early as we can.',
                ],
            },
            {
                title: 'Cancelling and refunds',
                body: [
                    'See the refund policy page for what happens if an order is cancelled.',
                ],
            },
        ],
    },
    refunds: {
        title: 'Cancellations and refunds',
        intro: 'What happens to your money if an order does not go ahead.',
        sections: [
            {
                title: 'Before you pay',
                body: [
                    'You can cancel any time before you pay the deposit. It costs nothing.',
                ],
            },
            {
                title: 'After the deposit',
                body: [
                    'The shop decides case by case. If we have not started cutting cloth, we normally refund the deposit. Once production has started, the deposit is normally kept, because the cloth and the work are already used.',
                ],
            },
            {
                title: 'Ordering fewer pieces',
                body: [
                    // TODO(reezal): confirm that reducing an order is never refunded.
                    'You can ask to reduce your quantities, but never to a total below what you have already paid, so a change does not create a refund.',
                ],
            },
            {
                title: 'If the shop cancels',
                body: [
                    'If we cannot make your order, or we reject it after you paid, you get a full refund.',
                ],
            },
            {
                title: 'If something is wrong with your order',
                body: [
                    'Tell us within 7 days of pick-up, with photos. If the mistake is ours, we remake the item or refund it.',
                ],
            },
            {
                title: 'How a refund is paid',
                body: [
                    'Refunds go back the same way you paid, within 7 working days. Online payments come back to the same card or bank. The order page shows when a refund has been sent.',
                ],
            },
        ],
    },
    'size-guide': {
        title: 'Size guide',
        intro: 'How to pick the right size, especially for a group order.',
        sections: [
            {
                title: 'Measure the chest',
                body: [
                    'Wrap a tape around the fullest part of the chest, under the arms, and keep it level. Do not pull it tight. Compare the number with the chest range shown for each size on the product page.',
                ],
            },
            {
                title: 'Between two sizes?',
                body: [
                    'Take the bigger one for a relaxed fit and the smaller one for a close fit. Polo and jersey cuts are made to sit close to the body.',
                ],
            },
            {
                title: 'Ordering for a group',
                body: [
                    'Ask everyone for their chest size first. A common split is a few of the smallest and largest sizes and most in the middle. Bigger sizes may cost a little extra, shown on the product page.',
                ],
            },
            {
                title: 'Want to try first?',
                body: [
                    'Visit the shop and try our sample sizes before you order. See the visit page for the address and hours.',
                ],
            },
        ],
    },
};

export const INFO_LINKS: [string, string][] = [
    ['faq', 'Questions'],
    ['size-guide', 'Size guide'],
    ['refunds', 'Refunds'],
    ['terms', 'Terms'],
    ['visit', 'Visit us'],
];
