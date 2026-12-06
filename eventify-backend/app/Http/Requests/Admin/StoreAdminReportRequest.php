<?php

namespace App\Http\Requests\Admin;

use App\Models\AdminReport;
use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class StoreAdminReportRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $custom = $this->input('period_type') === AdminReport::PERIOD_CUSTOM;

        return [
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', Rule::in(AdminReport::TYPES)],
            'period_type' => ['required', Rule::in(AdminReport::PERIOD_TYPES)],
            'start_date' => $custom ? ['required', 'date_format:Y-m-d'] : ['nullable'],
            'end_date' => $custom ? ['required', 'date_format:Y-m-d', 'after:start_date'] : ['nullable'],
            'format' => ['required', Rule::in(AdminReport::FORMATS)],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'The report name is required.',
            'start_date.required' => 'The start date is required for a custom period.',
            'end_date.required' => 'The end date is required for a custom period.',
            'end_date.after' => 'The end date must be after the start date.',
            'format.in' => 'The format must be pdf or excel.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}