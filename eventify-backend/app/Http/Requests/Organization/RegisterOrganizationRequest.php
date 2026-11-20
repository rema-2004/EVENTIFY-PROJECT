<?php

namespace App\Http\Requests\Organization;

use App\Models\Organization;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Http\Exceptions\HttpResponseException;
use App\Traits\ApiResponse;

class RegisterOrganizationRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email', 'max:150', function ($attribute, $value, $fail) {
                $existing = Organization::withTrashed()->where('email', $value)->first();

                if (! $existing) {
                    return;
                }

                // A registration that never reached step 2, or a first
                // rejection, may be replaced by registering again.
                if (! $existing->trashed() && ($existing->isUnsubmitted() || $existing->canReapply())) {
                    return;
                }

                if ($existing->status === Organization::STATUS_REJECTED) {
                    $fail('This email can no longer be used to register an organization.');

                    return;
                }

                $fail('This email is already registered.');
            }],
            'type' => ['nullable', 'string', Rule::in(Organization::types())],
            'phone' => ['nullable', 'string', 'max:20'],
            'password' => ['required', 'confirmed', Password::min(8)->mixedCase()->numbers()],
            // logo / license_document are intentionally NOT required here —
            // they're added later from the organization's profile, per project decision.
        ];
    }

    /**
     * توحيد شكل استجابة الخطأ مع ApiResponse
     */
    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}