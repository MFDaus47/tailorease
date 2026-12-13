<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * How the first tailor is made on a real server, where seeding creates no users. The
 * password is prompted for, so it never lands in shell history or a config file.
 */
class CreateTailor extends Command
{
    protected $signature = 'tailor:create
        {email : The tailor\'s email address}
        {--name= : Their name; asked for when left out}
        {--promote : Make an existing account a tailor instead of creating one}';

    protected $description = 'Create a tailor account, or promote an existing account to tailor';

    public function handle(): int
    {
        $email = mb_strtolower(trim((string) $this->argument('email')));
        $existing = User::query()->where('email', $email)->first();

        if ($this->option('promote')) {
            return $this->promote($existing, $email);
        }

        if ($existing !== null) {
            $this->components->error("An account for {$email} already exists. Use --promote to make it a tailor.");

            return self::FAILURE;
        }

        $name = trim((string) ($this->option('name') ?: $this->ask('Name')));
        $input = [
            'name' => $name,
            'email' => $email,
            'password' => (string) $this->secret('Password'),
            'password_confirmation' => (string) $this->secret('Confirm password'),
        ];

        $validator = Validator::make($input, [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->components->error($message);
            }

            return self::FAILURE;
        }

        $user = new User(['name' => $name, 'email' => $email, 'password' => $input['password'], 'role' => 'tailor']);
        $user->email_verified_at = now();
        $user->save();

        $this->components->info("Tailor {$email} created.");

        return self::SUCCESS;
    }

    private function promote(?User $user, string $email): int
    {
        if ($user === null || $user->isDeleted()) {
            $this->components->error("No active account for {$email}.");

            return self::FAILURE;
        }

        $user->forceFill(['role' => 'tailor'])->save();
        $this->components->info("{$email} is now a tailor.");

        return self::SUCCESS;
    }
}
