<?php

namespace App\Http\Requests\Organization;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class RejectApplicantRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        // Organization auth and event ownership are checked in the
        // controller (auth:organization middleware + ownership check).
        return true;
    }

    public function rules(): array
    {
        return [
            'reason' => ['nullable', 'string', 'max:1000'],
        ];
    }


    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}