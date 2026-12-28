<?php

namespace App\Actions\Fortify;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Models\User;
use App\Support\Privacy;
use Illuminate\Support\Facades\Validator;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules, ProfileValidationRules;

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, mixed>  $input
     */
    public function create(array $input): User
    {
        $input = $this->tidyProfileInput($input);

        Validator::make($input, [
            ...$this->profileRules(),
            'password' => $this->passwordRules(),
            'consent' => ['accepted'],
        ], [
            'email.unique' => 'This email address already has an account. Log in instead.',
            'password.confirmed' => 'The two passwords are not the same.',
            'consent.accepted' => 'Tick this box to create an account.',
        ])->validate();

        return User::create([
            'name' => $input['name'],
            'email' => $input['email'],
            'phone' => $input['phone'],
            'organisation' => $input['organisation'],
            'password' => $input['password'],
            'privacy_consented_at' => now(),
            'privacy_version' => Privacy::VERSION,
        ]);
    }
}
