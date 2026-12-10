<?php

namespace App\Http\Requests\Student;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class DeleteAccountRequest extends FormRequest
{
    use ApiResponse;

    /** The words the student must type to confirm. */
    public const CONFIRMATIONS = ['حذف حسابي', 'DELETE'];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Not required for accounts that signed up with Google and
            // never had a password; the controller decides.
            'password' => ['nullable', 'string'],
            'confirmation' => ['required', 'string', 'in:' . implode(',', self::CONFIRMATIONS)],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'confirmation.required' => 'Please type the confirmation words to delete your account.',
            'confirmation.in' => 'The confirmation words do not match.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}