<?php

use App\Models\Order;
use App\Models\Product;
use App\Models\Sticker;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\DemoSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;

function inProduction(): void
{
    app()->detectEnvironment(fn () => 'production');
}

test('seeding in production creates no users, only the catalog', function () {
    inProduction();

    Artisan::call('db:seed', ['--force' => true]);

    expect(User::query()->count())->toBe(0)
        ->and(Product::query()->count())->toBeGreaterThan(0)
        ->and(Sticker::query()->count())->toBeGreaterThan(0);
});

test('seeding locally also creates the demo accounts, and none is a real address', function () {
    Artisan::call('db:seed');

    $emails = User::query()->pluck('email')->all();

    expect($emails)->toContain('tailor@tailorease.test')->toContain('customer@tailorease.test')
        ->and($emails)->each->toEndWith('.test')
        ->and(User::query()->where('email', 'tailor@tailorease.test')->value('role'))->toBe('tailor');
});

test('the demo seeder gives the demo customer one order per stage and does not repeat them', function () {
    Artisan::call('db:seed');
    Artisan::call('db:seed');

    expect(Order::query()->count())->toBe(8)
        ->and(Order::query()->pluck('status')->unique()->count())->toBe(8);
});

test('the demo seeder refuses to run in production', function () {
    inProduction();

    expect(fn () => (new DemoSeeder)->run())->toThrow(RuntimeException::class, 'production');
    expect(User::query()->count())->toBe(0);
});

test('the catalog seeder can be run again without making copies', function () {
    (new CatalogSeeder)->run();
    $counts = [Product::query()->count(), Sticker::query()->count()];

    (new CatalogSeeder)->run();

    expect([Product::query()->count(), Sticker::query()->count()])->toBe($counts);
});

test('no seeded product depends on a picture hosted somewhere else', function () {
    (new CatalogSeeder)->run();

    expect(Product::query()->pluck('image_path')->all())->each->not->toMatch('#^https?://#i');
});

test('tailor:create makes a verified tailor from a prompted password', function () {
    $this->artisan('tailor:create', ['email' => 'owner@example.com', '--name' => 'Shop Owner'])
        ->expectsQuestion('Password', 'a-long-enough-pass')
        ->expectsQuestion('Confirm password', 'a-long-enough-pass')
        ->assertSuccessful();

    $user = User::query()->where('email', 'owner@example.com')->firstOrFail();

    expect($user->role)->toBe('tailor')
        ->and($user->name)->toBe('Shop Owner')
        ->and($user->email_verified_at)->not->toBeNull()
        ->and(Hash::check('a-long-enough-pass', $user->password))->toBeTrue();
});

test('tailor:create asks for a name when none is given', function () {
    $this->artisan('tailor:create', ['email' => 'owner@example.com'])
        ->expectsQuestion('Name', 'Shop Owner')
        ->expectsQuestion('Password', 'a-long-enough-pass')
        ->expectsQuestion('Confirm password', 'a-long-enough-pass')
        ->assertSuccessful();

    expect(User::query()->where('email', 'owner@example.com')->value('name'))->toBe('Shop Owner');
});

test('tailor:create refuses a bad email, a weak password or one that does not match', function (string $email, string $password, string $confirm) {
    $this->artisan('tailor:create', ['email' => $email, '--name' => 'Shop Owner'])
        ->expectsQuestion('Password', $password)
        ->expectsQuestion('Confirm password', $confirm)
        ->assertFailed();

    expect(User::query()->count())->toBe(0);
})->with([
    'not an email' => ['owner', 'a-long-enough-pass', 'a-long-enough-pass'],
    'too short' => ['owner@example.com', 'short', 'short'],
    'different' => ['owner@example.com', 'a-long-enough-pass', 'another-long-pass'],
]);

test('tailor:create will not overwrite an account that exists, unless asked to promote it', function () {
    $customer = User::factory()->create(['email' => 'owner@example.com']);
    $password = $customer->password;

    // It refuses before asking for a password.
    $this->artisan('tailor:create', ['email' => 'owner@example.com', '--name' => 'X'])->assertFailed();

    expect($customer->fresh()->role)->toBe('customer');

    $this->artisan('tailor:create', ['email' => 'owner@example.com', '--promote' => true])->assertSuccessful();

    expect($customer->fresh()->role)->toBe('tailor')->and($customer->fresh()->password)->toBe($password);
});

test('tailor:create will not promote a deleted account', function () {
    $user = User::factory()->create(['email' => 'owner@example.com']);
    $user->anonymise();

    $this->artisan('tailor:create', ['email' => 'deleted+'.$user->id.'@invalid', '--promote' => true])->assertFailed();

    expect($user->fresh()->role)->toBe('customer');
});
