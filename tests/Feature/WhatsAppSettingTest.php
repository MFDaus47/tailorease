<?php

use App\Models\User;

test('the WhatsApp switch is off by default and saves from the profile page', function () {
    $user = User::factory()->create();
    $save = fn (array $extra) => $this->actingAs($user)->patch(route('profile.update'), ['name' => $user->name, 'email' => $user->email, 'phone' => $user->phone, ...$extra]);

    expect($user->fresh()->whatsapp_notifications)->not->toBeTrue();

    $save(['whatsapp_notifications' => '1'])->assertSessionHasNoErrors();
    expect($user->fresh()->whatsapp_notifications)->toBeTrue();

    $save([]);
    expect($user->fresh()->whatsapp_notifications)->toBeTrue();

    $save(['whatsapp_notifications' => '0']);
    expect($user->fresh()->whatsapp_notifications)->toBeFalse();
});
