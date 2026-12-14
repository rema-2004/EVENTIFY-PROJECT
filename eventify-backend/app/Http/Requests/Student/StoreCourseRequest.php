<?php

namespace App\Http\Requests\Student;

use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use App\Models\Course;
use Illuminate\Http\Exceptions\HttpResponseException;

class StoreCourseRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        // Login is enforced by the auth:sanctum middleware on the route.
        // Ownership only matters for update/delete (checked in the controller).
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:150'],
            'provider' => ['nullable', 'string', 'max:100'],
            // Empty = still in progress. A completion date can't be in the future.
            'completed_at' => ['nullable', 'date', 'before_or_equal:today'],
            // The certificate (PDF or image), sent as multipart. Optional.
            'certificate' => [
                'nullable',
                'file',
                'mimes:pdf,jpg,jpeg,png,webp',
                'max:' . Course::CERTIFICATE_MAX_KB,
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'completed_at.before_or_equal' => 'The completion date cannot be in the future.',
            'certificate.mimes' => 'The certificate must be a PDF, JPG, PNG or WEBP file.',
            'certificate.max' => 'The certificate must not be larger than 2 MB.',
            'certificate.file' => 'The certificate must be a file.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}