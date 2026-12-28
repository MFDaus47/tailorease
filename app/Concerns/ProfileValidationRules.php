<?php

namespace App\Concerns;

use App\Models\User;
use App\Support\Phone;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

trait ProfileValidationRules
{
    /**
     * Get the validation rules used to validate user profiles.
     *
     * @return array<string, array<int, ValidationRule|array<mixed>|string>>
     */
    protected function profileRules(?string $userId = null): array
    {
        return [
            'name' => $this->nameRules(),
            'email' => $this->emailRules($userId),
            'phone' => ['required', 'string', 'regex:'.Phone::PATTERN],
            'organisation' => ['nullable', 'string', 'max:120'],
            // Absent means unchanged, so forms that do not show the switch cannot turn mail off.
            'email_notifications' => ['sometimes', 'boolean'],
            'whatsapp_notifications' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Spaces and dashes in a phone number are not mistakes. Tidy the input before it is judged. An email address is
     * kept in small letters, because that is how signing in looks for it.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    protected function tidyProfileInput(array $input): array
    {
        if (isset($input['email']) && is_string($input['email'])) {
            $input['email'] = Str::lower($input['email']);
        }

        $input['phone'] = Phone::normalise($input['phone'] ?? null);
        $organisation = isset($input['organisation']) && is_string($input['organisation']) ? trim($input['organisation']) : null;
        $input['organisation'] = $organisation === '' ? null : $organisation;

        return $input;
    }

    /**
     * Get the validation rules used to validate user names.
     *
     * @return array<int, ValidationRule|array<mixed>|string>
     */
    protected function nameRules(): array
    {
        return ['required', 'string', 'max:255'];
    }

    /**
     * Get the validation rules used to validate user emails.
     *
     * @return array<int, ValidationRule|array<mixed>|string>
     */
    protected function emailRules(?string $userId = null): array
    {
        return [
            'required',
            'string',
            'email',
            'max:255',
            $userId === null
                ? Rule::unique(User::class)
                : Rule::unique(User::class)->ignore($userId),
        ];
    }
}
