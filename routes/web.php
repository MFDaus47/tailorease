<?php

use App\Http\Controllers\CalendarController;
use App\Http\Controllers\ChipCallbackController;
use App\Http\Controllers\DesignController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\FileController;
use App\Http\Controllers\HandoverController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OrderAmendmentController;
use App\Http\Controllers\OrderCancellationController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\OrderRefundController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\StickerController;
use App\Http\Controllers\TailorOrderController;
use App\Http\Controllers\UserManagementController;
use App\Http\Controllers\WhatsAppWebhookController;
use App\Support\Privacy;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', [ProductController::class, 'home'])->name('home');
Route::get('cuts/{product}', [ProductController::class, 'show'])->name('cuts.show');
Route::get('help/{page}', fn (string $page) => Inertia::render('Info', ['page' => $page]))->whereIn('page', ['faq', 'terms', 'refunds', 'size-guide', 'visit'])->name('help');
Route::get('privacy', fn () => Inertia::render('privacy', ['shop' => config('tailorease.shop'), 'version' => Privacy::VERSION]))->name('privacy');

// Where CHIP sends a phone that paid by scanning the shop's QR. It says nothing about any order.
Route::get('pay/done', fn () => Inertia::render('PayDone'))->name('pay.done');

// CHIP calls this itself, so it has no login and no CSRF token (see bootstrap/app.php).
Route::post('chip/callback', ChipCallbackController::class)->middleware('throttle:120,1')->name('chip.callback');
// The WhatsApp gateway calls this itself; a secret in the URL is its only gate.
Route::post('whatsapp/webhook', WhatsAppWebhookController::class)->middleware('throttle:120,1')->name('whatsapp.webhook');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [OrderController::class, 'dashboard'])->name('dashboard');
    Route::get('catalog', [ProductController::class, 'catalog'])->name('catalog');
    Route::get('my-orders', [OrderController::class, 'myOrders'])->name('my-orders');
    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications');
    Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read-all');
    Route::post('notifications/{notification}/read', [NotificationController::class, 'read'])->name('notifications.read');

    Route::get('order-form', [OrderController::class, 'create'])->name('order-form');
    Route::post('orders', [OrderController::class, 'store'])->middleware('throttle:orders')->name('orders.store');
    Route::get('orders/{order}/edit', [OrderController::class, 'edit'])->name('orders.edit');
    Route::put('orders/{order}', [OrderController::class, 'update'])->middleware('throttle:orders')->name('orders.update');
    Route::get('order-tracking/{order}', [OrderController::class, 'show'])->name('order-tracking');
    Route::post('orders/{order}/cancel', OrderCancellationController::class)->middleware('throttle:orders')->name('orders.cancel');
    Route::post('orders/{order}/amendments', [OrderAmendmentController::class, 'store'])->middleware('throttle:orders')->name('orders.amendments.store');
    Route::middleware('throttle:30,1,amendments')->group(function () {
        Route::post('amendments/{amendment}/accept', [OrderAmendmentController::class, 'accept'])->name('amendments.accept');
        Route::post('amendments/{amendment}/decline', [OrderAmendmentController::class, 'decline'])->name('amendments.decline');
        Route::post('amendments/{amendment}/withdraw', [OrderAmendmentController::class, 'withdraw'])->name('amendments.withdraw');
    });
    Route::get('orders/{order}/checkout', [PaymentController::class, 'checkout'])->name('orders.checkout');
    Route::post('orders/{order}/payments', [PaymentController::class, 'store'])->middleware('throttle:payments')->name('orders.payments.store');
    Route::post('orders/{order}/payments/chip', [PaymentController::class, 'chip'])->middleware('throttle:payments')->name('orders.payments.chip');
    Route::get('orders/{order}/payments/chip-return', [PaymentController::class, 'chipReturn'])->middleware('throttle:payment-returns')->name('orders.payments.chip-return');
    Route::post('orders/{order}/payments/chip-cancel', [PaymentController::class, 'chipCancel'])->middleware('throttle:payments')->name('orders.payments.chip-cancel');
    Route::get('orders/{order}/payment-success', [PaymentController::class, 'success'])->name('orders.payment-success');
    Route::get('orders/{order}/payment-failed', [PaymentController::class, 'failed'])->name('orders.payment-failed');
    Route::get('orders/{order}/files/{key}', [FileController::class, 'order'])->where('key', '[a-z_]+(\.[a-z0-9_]+)?')->name('orders.files');
    Route::post('orders/{order}/received', [HandoverController::class, 'received'])->middleware('throttle:orders')->name('orders.received');
    Route::get('designs/{design}/files/{key}', [FileController::class, 'design'])->where('key', '[a-z_]+')->name('designs.files');
    Route::get('designs/previews/{name}', [FileController::class, 'preview'])->where('name', '[0-9a-f-]{36}\.png')->name('designs.previews');
    Route::get('designs/images/{name}', [FileController::class, 'designImage'])->where('name', '[0-9a-f-]{36}\.(png|jpg|webp|gif)')->name('designs.images');
    Route::get('orders/{order}/invoice.pdf', [DocumentController::class, 'invoice'])->name('orders.invoice');
    Route::get('payments/{payment}/receipt.pdf', [DocumentController::class, 'receipt'])->name('payments.receipt-pdf');
    Route::get('payments/{payment}/receipt', [PaymentController::class, 'receipt'])->name('payments.receipt');
    Route::post('orders/{order}/messages', [MessageController::class, 'store'])->middleware('throttle:messages')->name('orders.messages.store');

    Route::get('designer', [DesignController::class, 'editor'])->name('designerPage');
    Route::post('designs', [DesignController::class, 'store'])->middleware('throttle:designs')->name('designs.store');
    Route::post('designs/rasterize', [OrderController::class, 'rasterize'])->middleware('throttle:rasterize')->name('designs.rasterize');

    Route::middleware('tailor')->group(function () {
        Route::inertia('print-lab', 'PrintLab')->name('print-lab');
        Route::get('orders/{order}/print.ai', [FileController::class, 'ai'])->middleware('throttle:20,1,print-file')->name('orders.ai');
        // "Download all" asks for one after another, so a full team needs more room than the single file.
        Route::get('orders/{order}/players/{line}/{player}/print.ai', [FileController::class, 'playerAi'])->whereNumber(['line', 'player'])->middleware('throttle:120,1,player-file')->name('orders.players.ai');
        Route::get('incoming', [TailorOrderController::class, 'incoming'])->name('incoming');
        Route::post('incoming/{order}/accept', [TailorOrderController::class, 'accept'])->name('incoming.accept');
        Route::post('incoming/{order}/reject', [TailorOrderController::class, 'reject'])->name('incoming.reject');
        Route::get('all-orders', [TailorOrderController::class, 'allOrders'])->name('all-orders');
        Route::post('all-orders/{order}/status', [TailorOrderController::class, 'updateStatus'])->name('all-orders.update-status');
        Route::get('payments', [PaymentController::class, 'index'])->name('payments.index');
        Route::post('amendments/{amendment}/approve', [OrderAmendmentController::class, 'approve'])->middleware('throttle:30,1,amendments')->name('amendments.approve');
        Route::post('amendments/{amendment}/reject', [OrderAmendmentController::class, 'reject'])->middleware('throttle:30,1,amendments')->name('amendments.reject');
        Route::post('orders/{order}/refund-paid', OrderRefundController::class)->middleware('throttle:30,1,refund')->name('orders.refund-paid');
        Route::post('orders/{order}/payments/record', [PaymentController::class, 'record'])->name('payments.record');
        Route::post('orders/{order}/payments/qr', [PaymentController::class, 'qr'])->middleware('throttle:20,1,qr')->name('payments.qr');
        Route::post('orders/{order}/payments/qr/check', [PaymentController::class, 'qrCheck'])->middleware('throttle:60,1,qr-check')->name('payments.qr-check');
        Route::post('orders/{order}/payments/qr/cancel', [PaymentController::class, 'qrCancel'])->middleware('throttle:20,1,qr')->name('payments.qr-cancel');
        // Six digits can be guessed, so tries are limited.
        Route::post('collect', [HandoverController::class, 'lookup'])->middleware('throttle:30,1,collect')->name('collect');
        Route::post('orders/{order}/dispatch', [HandoverController::class, 'dispatch'])->middleware('throttle:20,1,dispatch')->name('orders.dispatch');
        Route::post('payments/{payment}/verify', [PaymentController::class, 'verify'])->name('payments.verify');
        Route::post('payments/{payment}/reject', [PaymentController::class, 'reject'])->name('payments.reject');
        Route::get('all-orders/export', [TailorOrderController::class, 'export'])->name('all-orders.export');
        Route::get('kanban', [TailorOrderController::class, 'kanban'])->name('kanban');
        Route::get('manage-catalog', [ProductController::class, 'manage'])->name('manage-catalog');
        Route::post('products', [ProductController::class, 'store'])->name('products.store');
        Route::put('products/{product}', [ProductController::class, 'update'])->name('products.update');
        Route::post('products/{product}/availability', [ProductController::class, 'availability'])->name('products.availability');
        Route::post('products/{product}/archive', [ProductController::class, 'archive'])->name('products.archive');
        Route::post('products/{product}/restore', [ProductController::class, 'restore'])->name('products.restore');
        Route::post('stickers', [StickerController::class, 'store'])->name('stickers.store');
        Route::put('stickers/{sticker}', [StickerController::class, 'update'])->name('stickers.update');
        Route::post('stickers/{sticker}/active', [StickerController::class, 'active'])->name('stickers.active');
        Route::get('calendar', [CalendarController::class, 'index'])->name('calendar');
        Route::get('reports', [ReportController::class, 'index'])->name('reports');
        Route::get('users', [UserManagementController::class, 'index'])->name('users.index');
        // The third part keeps each limit's own count: without it they all add up under the one person.
        Route::middleware('throttle:30,1,users')->group(function () {
            Route::post('users/{user}/role', [UserManagementController::class, 'role'])->name('users.role');
            Route::post('users/{user}/disable', [UserManagementController::class, 'disable'])->name('users.disable');
            Route::post('users/{user}/enable', [UserManagementController::class, 'enable'])->name('users.enable');
            Route::post('users/{user}/verification', [UserManagementController::class, 'verification'])->name('users.verification');
        });
        Route::get('tailor/dashboard', [TailorOrderController::class, 'dashboard'])->name('tailor.dashboard');
    });
});

require __DIR__.'/settings.php';
