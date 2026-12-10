<?php

namespace App\Http\Requests\Organization;

use App\Models\Event;
use App\Models\Post;
use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

/** Create (POST) and edit (PATCH) share these rules; an edit sends only what changed. */
class PostRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $required = $this->isMethod('post') ? 'required' : 'sometimes';
        $organizationId = Auth::guard('organization')->id();

        return [
            'title' => [$required, 'string', 'max:200'],
            'body' => [$required, 'string', 'max:5000'],
            'details' => ['nullable', 'string', 'max:10000'],
            'type' => ['sometimes', 'string', Rule::in(Post::types())],
            // Only a published event of the same organization can be linked.
            'event_id' => [
                'nullable',
                'integer',
                Rule::exists('events', 'id')
                    ->where('organization_id', $organizationId)
                    ->where('status', Event::STATUS_PUBLISHED)
                    ->whereNull('deleted_at'),
            ],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ];
    }

    public function messages(): array
    {
        return [
            'title.required' => 'The post needs a title.',
            'body.required' => 'The post needs some text.',
            'type.in' => 'Unknown post type.',
            'event_id.exists' => 'Choose one of your published events.',
            'image.image' => 'The file must be an image.',
            'image.mimes' => 'The image must be a JPG, PNG or WEBP file.',
            'image.max' => 'The image must not be larger than 5 MB.',
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}