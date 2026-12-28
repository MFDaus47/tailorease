<?php

namespace App\Models;

use App\Support\AuthMail;
use App\Support\OrderStatus;
use Carbon\CarbonInterface;
use Database\Factories\UserFactory;
use Illuminate\Auth\MustVerifyEmail as MustVerifyEmailTrait;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Fortify\TwoFactorAuthenticatable;
use MongoDB\Laravel\Auth\User as Authenticatable;

/**
 * @property string $id
 * @property string $name
 * @property string $email
 * @property string $role
 * @property string|null $phone
 * @property string|null $organisation
 * @property bool|null $email_notifications
 * @property bool|null $whatsapp_notifications
 * @property CarbonInterface|null $email_verified_at
 * @property CarbonInterface|null $deleted_at
 * @property CarbonInterface|null $disabled_at
 * @property CarbonInterface|null $privacy_consented_at
 * @property string|null $privacy_version
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'phone', 'organisation', 'email_notifications', 'whatsapp_notifications', 'password', 'role', 'privacy_consented_at', 'privacy_version'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, MustVerifyEmailTrait, Notifiable, TwoFactorAuthenticatable;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'role' => 'customer',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'deleted_at' => 'datetime',
            'disabled_at' => 'datetime',
            'privacy_consented_at' => 'datetime',
            'email_notifications' => 'boolean',
            'whatsapp_notifications' => 'boolean',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    public function sendEmailVerificationNotification(): void
    {
        AuthMail::sendVerification($this);
    }

    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        AuthMail::sendReset($this, $token);
    }

    /** @return HasMany<Order, $this> */
    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'customer_id');
    }

    /** A disabled account keeps its data but cannot sign in. */
    public function isDisabled(): bool
    {
        return $this->disabled_at !== null;
    }

    /** Is there another tailor who can still sign in? The shop must always have one. */
    public function hasOtherActiveTailor(): bool
    {
        return static::query()
            ->where('role', 'tailor')
            ->where('_id', '!=', $this->getKey())
            ->whereNull('disabled_at')
            ->whereNull('deleted_at')
            ->exists();
    }

    public function isDeleted(): bool
    {
        return $this->deleted_at !== null;
    }

    /**
     * Why this account cannot be deleted right now, or null when it can. Orders, payments and
     * messages belong to the shop's books, so deleting never removes them. An order still in
     * progress needs its customer, and the shop needs one tailor.
     */
    public function deletionBlockedReason(): ?string
    {
        $active = $this->orders()->get(['status'])
            ->contains(fn (Order $order) => OrderStatus::isActive((string) $order->status));

        if ($active) {
            return 'You still have an order in progress. You can delete your account once every order is completed or rejected.';
        }

        if ($this->role === 'tailor' && ! static::query()->where('role', 'tailor')->where('_id', '!=', $this->getKey())->exists()) {
            return 'You are the only tailor. Make someone else a tailor before deleting this account.';
        }

        return null;
    }

    public function isTailor(): bool
    {
        return $this->role === 'tailor';
    }

    /**
     * Turns the account into an anonymous record. The row stays so that orders, payments and
     * messages still point at somebody, but nothing personal is left and nobody can sign in to it.
     * The role drops to customer so a deleted tailor is no longer counted or notified.
     */
    public function anonymise(): void
    {
        $this->forceFill([
            'name' => $this->role === 'tailor' ? 'Deleted tailor' : 'Deleted customer',
            'email' => 'deleted+'.$this->getKey().'@invalid',
            'password' => Hash::make(Str::random(64)),
            'role' => 'customer',
            'phone' => null,
            'organisation' => null,
            'address' => null,
            'email_verified_at' => null,
            'remember_token' => null,
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
            'deleted_at' => now(),
        ])->save();

        // Passkey sign-in is gone, but someone who used it may still have one stored.
        DB::table('passkeys')->where('user_id', (string) $this->getKey())->delete();
        AppNotification::query()->where('user_id', (string) $this->getKey())->delete();
    }
}
