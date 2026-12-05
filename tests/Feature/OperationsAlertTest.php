<?php

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Notifications\OpsAlert;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Str;

beforeEach(function () {
    config(['tailorease.shop.email' => 'owner@shop.example']);
});

function failJob(): void
{
    DB::connection('mongodb')->table('failed_jobs')->insert([
        'uuid' => (string) Str::uuid(), 'connection' => 'mongodb', 'queue' => 'default',
        'payload' => '{}', 'exception' => 'Boom', 'failed_at' => now()->toDateTimeString(),
    ]);
}

test('nothing is sent when nothing is wrong', function () {
    Notification::fake();
    Log::spy();

    $this->artisan('ops:check')->assertSuccessful();

    Notification::assertNothingSent();
    Log::shouldNotHaveReceived('critical');
});

test('a failed job is logged as critical and emailed to the shop', function () {
    Notification::fake();
    Log::spy();
    failJob();
    failJob();

    $this->artisan('ops:check')->assertSuccessful();

    Log::shouldHaveReceived('critical')->once()->with(Mockery::on(fn ($m) => str_contains($m, '2 failed job')));
    Notification::assertSentOnDemand(OpsAlert::class, fn ($n, $channels, $notifiable) => $notifiable->routes['mail'] === 'owner@shop.example');
});

test('with no shop address set the alert is only logged', function () {
    config(['tailorease.shop.email' => 'Set SHOP_EMAIL']);
    Notification::fake();
    Log::spy();
    failJob();

    $this->artisan('ops:check')->assertSuccessful();

    Log::shouldHaveReceived('critical')->once();
    Notification::assertNothingSent();
});

test('a status change and a payment decision leave a structured log line', function () {
    Log::spy();
    $tailor = User::factory()->tailor()->create();
    $order = Order::factory()->create();

    $order->transitionTo('accepted', $tailor);

    Log::shouldHaveReceived('info')->with('order.status_changed', Mockery::on(
        fn ($c) => $c['order_id'] === (string) $order->id && $c['from'] === 'pending' && $c['to'] === 'accepted' && $c['by'] === (string) $tailor->id,
    ));

    $payment = Payment::factory()->pending()->create(['order_id' => (string) $order->id, 'kind' => 'balance']);
    $this->actingAs($tailor)->post(route('payments.verify', $payment));

    Log::shouldHaveReceived('info')->with('payment.verified', Mockery::on(fn ($c) => $c['payment_id'] === (string) $payment->id && $c['by'] === (string) $tailor->id));
});

test('the check runs hourly and logs are kept 14 days', function () {
    $event = collect(Schedule::events())->first(fn ($e) => str_contains((string) $e->command, 'ops:check'));

    expect($event->expression)->toBe('0 * * * *')
        ->and(config('logging.channels.daily.days'))->toBe(14)
        ->and(config('queue.failed.driver'))->not->toBe('file');
});
