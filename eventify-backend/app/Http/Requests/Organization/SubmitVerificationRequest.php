<?php

namespace App\Http\Requests\Organization;

use App\Models\Organization;
use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class SubmitVerificationRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $org = $this->user('organization');

        return [
            // Required here unless the organization already chose it at registration.
            'type' => [$org?->type ? 'nullable' : 'required', 'string', Rule::in(Organization::types())],
            // Students decide whether to register by reading it, so it is required.
            'description' => ['required', 'string', 'max:2000'],
            'website' => ['nullable', 'string', 'url', 'max:255'],
            'city' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'representative_name' => ['required', 'string', 'max:150'],
            'representative_title' => ['nullable', 'string', 'max:150'],
            'representative_phone' => ['required', 'string', 'max:30'],
            'document' => ['required', 'file', 'mimes:pdf', 'max:10240'],
            'confirm_authority' => ['accepted'],
            'confirm_accuracy' => ['accepted'],
        ];
    }

    public function messages(): array
    {
        return [
            'type.required' => 'Please choose the organization type.',
            'description.required' => 'The organization description is required.',
            'representative_name.required' => 'The representative name is required.',
            'representative_phone.required' => 'The representative phone is required.',
            'document.required' => 'Please attach the verification document.',
            'document.mimes' => 'The document must be a PDF file.',
            'document.max' => 'The document must not be larger than 10 MB.',
            'confirm_authority.accepted' => 'You must confirm that you are authorized to represent this organization.',
            'confirm_accuracy.accepted' => 'You must confirm that the information is accurate.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}