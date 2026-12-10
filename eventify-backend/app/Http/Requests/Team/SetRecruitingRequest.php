<?php

namespace App\Http\Requests\Team;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class SetRecruitingRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'is_recruiting' => ['required', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'is_recruiting.required' => 'Please say whether the team is looking for members.',
            'is_recruiting.boolean' => 'is_recruiting must be true or false.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}