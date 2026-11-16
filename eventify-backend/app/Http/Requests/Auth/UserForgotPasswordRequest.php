<?php

namespace App\Http\Requests\Auth;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class UserForgotPasswordRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * Students may type an email OR a phone number. "login" is the
     * preferred field; "email" stays accepted for existing clients.
     */
    public function rules(): array
    {
        return [
            'login' => ['required_without:email', 'nullable', 'string', 'max:150'],
            'email' => ['required_without:login', 'nullable', 'string', 'max:150'],
        ];
    }

    public function identifier(): string
    {
        return trim((string) ($this->validated('login') ?? $this->validated('email')));
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}