<?php

namespace App\Http\Requests\Team;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class InviteMemberRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * The leader invites either by the exact email or by the id picked
     * from the candidates list (names are not unique).
     */
    public function rules(): array
    {
        return [
            'user_id' => ['required_without:email', 'nullable', 'integer'],
            'email' => ['required_without:user_id', 'nullable', 'email', 'max:255'],
        ];
    }

    public function messages(): array
    {
        return [
            'user_id.required_without' => 'Send the email of the student, or pick one from the search results.',
            'email.required_without' => 'Send the email of the student, or pick one from the search results.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}