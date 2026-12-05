<?php

namespace App\Http\Requests\Organization;

use App\Models\Report;
use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

class StoreReportRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $organizationId = Auth::guard('organization')->id();
        $custom = $this->input('period_type') === Report::PERIOD_CUSTOM;

        return [
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', Rule::in(Report::TYPES)],
            // The event slug. Needed for the event performance report; the
            // other types may use it to look at one event only.
            'event' => [
                Rule::requiredIf(fn () => $this->input('type') === Report::TYPE_EVENT_PERFORMANCE),
                'nullable',
                'string',
                Rule::exists('events', 'slug')->where(
                    fn ($query) => $query->where('organization_id', $organizationId)->whereNull('deleted_at')
                ),
            ],
            'period_type' => ['required', Rule::in(Report::PERIOD_TYPES)],
            'start_date' => $custom ? ['required', 'date_format:Y-m-d'] : ['nullable'],
            'end_date' => $custom ? ['required', 'date_format:Y-m-d', 'after:start_date'] : ['nullable'],
            'format' => ['required', Rule::in(Report::FORMATS)],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'The report name is required.',
            'event.required' => 'Choose the event for the event performance report.',
            'event.exists' => 'This event was not found in your organization.',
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