<?php

namespace App\Http\Requests\Organization;

use App\Models\Competition;
use App\Models\Event;
use App\Traits\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

class UpdateEventRequest extends FormRequest
{
    use ApiResponse;

    public function authorize(): bool
    {
        // Another organization's event is refused before its fields are
        // judged, so the answer is 403 and not a list of field errors.
        $event = $this->route('event');

        return ! $event instanceof Event
            || $event->organization_id === Auth::guard('organization')->id();
    }

    protected function failedAuthorization()
    {
        throw new HttpResponseException(
            $this->error('Forbidden. This event does not belong to your organization.', 403)
        );
    }

    public function rules(): array
    {
        $status = $this->route('event')?->status;

        // Sent for review: by the Submit button on a draft, or because the
        // event is already waiting for review / was rejected (saving it
        // sends it to review again).
        $isSubmit = $this->input('action') === 'submit'
            || in_array($status, [Event::STATUS_PENDING_REVIEW, Event::STATUS_REJECTED], true);

        // A published event must keep its location and dates, but it is not
        // sent to review again, so the competition rules are not re-checked.
        $keepsDetails = $isSubmit || $status === Event::STATUS_PUBLISHED;

        // A partial update may send only some fields, so the competition
        // rules are judged on the EFFECTIVE values: what this request
        // sends, falling back on what is already stored.
        $isCompetition = $this->effectiveType() === Event::TYPE_COMPETITION;
        $participationType = $this->effectiveCompetitionValue('participation_type');
        $teamsAllowed = in_array($participationType, [
            Competition::PARTICIPATION_TEAM,
            Competition::PARTICIPATION_BOTH,
        ], true);

        $requireParticipation = $isSubmit && $isCompetition && $participationType === null;
        $requireMin = $isSubmit && $isCompetition && $teamsAllowed
            && $this->effectiveCompetitionValue('min_team_size') === null;
        $requireMax = $isSubmit && $isCompetition && $teamsAllowed
            && $this->effectiveCompetitionValue('max_team_size') === null;

        return [
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'type' => ['sometimes', 'required', 'string', Rule::in([
                Event::TYPE_COMPETITION,
                Event::TYPE_WORKSHOP,
                Event::TYPE_EVENT,
                Event::TYPE_COURSE,
            ])],
            'description' => ['sometimes', 'required', 'string'],
            'location' => [$this->detail('location', $keepsDetails), 'string', 'max:255'],
            'requirements' => ['nullable', 'string'],

            // When the event is being sent for review, its dates cannot be
            // in the past. A published (live/ended) event keeps its dates,
            // so the past-date rule is not re-applied to edits of it.
            'start_date' => [
                $this->detail('start_date', $keepsDetails),
                'date',
                Rule::when($isSubmit && $this->filled('start_date'), ['after_or_equal:today']),
            ],
            'end_date' => [$this->detail('end_date', $keepsDetails), 'date', 'after_or_equal:start_date'],
            'registration_start_date' => [$this->detail('registration_start_date', $keepsDetails), 'date'],
            'registration_deadline' => [
                'nullable',
                'date',
                // Registration must close by the time the event starts.
                // Only enforced when start_date is present (drafts may omit it).
                Rule::when($this->filled('start_date'), ['before_or_equal:start_date']),
                Rule::when($isSubmit && $this->filled('registration_deadline'), ['after_or_equal:today']),
            ],

            // Most people the event can take. Required once the event is sent for
            // review or published; a draft may leave it empty.
            'capacity' => [$this->detail('capacity', $keepsDetails), 'integer', 'min:1', 'max:100000'],

            'cover_image' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:5120'],

            'team_size' => ['nullable', 'string', 'max:100'],
            'prize' => ['nullable', 'string', 'max:255'],

            'participation_type' => [
                $requireParticipation ? 'required' : 'nullable',
                'string',
                Rule::in([
                    Competition::PARTICIPATION_SOLO,
                    Competition::PARTICIPATION_TEAM,
                    Competition::PARTICIPATION_BOTH,
                ]),
            ],
            'min_team_size' => [
                $requireMin ? 'required' : 'nullable',
                'integer',
                'min:2',
                'max:50',
                'prohibited_if:participation_type,solo',
            ],
            'max_team_size' => [
                $requireMax ? 'required' : 'nullable',
                'integer',
                'min:2',
                'max:50',
                'prohibited_if:participation_type,solo',
                Rule::when($this->filled('min_team_size'), ['gte:min_team_size']),
            ],

            'action' => ['sometimes', 'string', Rule::in(['draft', 'submit'])],
        ];
    }

    /**
     * Checks that need the stored values too, so they run only after the
     * basic rules passed.
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $this->checkDatesAgainstStoredOnes($validator);

                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $this->checkNoPastDatesOnSubmit($validator);

                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                if ($this->effectiveType() !== Event::TYPE_COMPETITION) {
                    return;
                }

                $participationType = $this->effectiveCompetitionValue('participation_type');

                // A solo-only competition cannot carry a team size, even
                // when the type was set to solo by an earlier request.
                if ($participationType === Competition::PARTICIPATION_SOLO) {
                    foreach (['min_team_size', 'max_team_size'] as $field) {
                        if ($this->filled($field)) {
                            $validator->errors()->add(
                                $field,
                                'A solo-only competition cannot have a team size.'
                            );
                        }
                    }

                    return;
                }

                $min = $this->effectiveCompetitionValue('min_team_size');
                $max = $this->effectiveCompetitionValue('max_team_size');

                if ($min !== null && $max !== null && (int) $max < (int) $min) {
                    $validator->errors()->add(
                        'max_team_size',
                        'The maximum team size must be at least the minimum team size.'
                    );
                }
            },
        ];
    }

    /**
     * A detail the event must have once it is sent for review or published.
     * If this request sends it, it cannot be blank; if it does not send it,
     * the stored value is enough (an edit form may send only what changed).
     */
    private function detail(string $field, bool $mustHave): string
    {
        if (! $mustHave) {
            return 'nullable';
        }

        if ($this->has($field)) {
            return 'required';
        }

        $stored = $this->route('event')?->{$field};

        return ($stored === null || $stored === '') ? 'required' : 'nullable';
    }

    /**
     * The date rules above only compare dates that are sent together. When
     * a request sends just one of them (extending the deadline, say), it is
     * compared with the one already stored.
     */
    private function checkDatesAgainstStoredOnes(Validator $validator): void
    {
        // A date sent as a plain day ("2027-01-10") is compared by day.
        // One sent with a time is compared to the second, so an event
        // cannot end at 10:00 on the day it starts at 15:00.
        $moment = function (string $field): ?array {
            $sent = $this->has($field);
            $value = $sent ? $this->input($field) : $this->route('event')?->{$field};

            if ($value === null || $value === '') {
                return null;
            }

            return [
                'at' => Carbon::parse($value),
                'timed' => $sent && ! preg_match('/^\d{4}-\d{2}-\d{2}$/', trim((string) $value)),
            ];
        };

        $isBefore = fn (array $a, array $b): bool => ($a['timed'] || $b['timed'])
            ? $a['at']->lt($b['at'])
            : $a['at']->toDateString() < $b['at']->toDateString();

        $start = $moment('start_date');
        $end = $moment('end_date');
        $deadline = $moment('registration_deadline');
        $opens = $moment('registration_start_date');

        if ($opens !== null && $deadline !== null && $isBefore($deadline, $opens)) {
            $validator->errors()->add(
                'registration_start_date',
                'The registration start date cannot be after the registration deadline.'
            );
        }

        if ($opens !== null && $start !== null && $isBefore($start, $opens)) {
            $validator->errors()->add(
                'registration_start_date',
                'The registration start date cannot be after the start date.'
            );
        }

        if ($start !== null && $end !== null && $isBefore($end, $start)) {
            $validator->errors()->add('end_date', 'The end date cannot be before the start date.');
        }

        if ($start !== null && $deadline !== null && $isBefore($start, $deadline)) {
            $validator->errors()->add(
                'registration_deadline',
                'The registration deadline cannot be after the start date.'
            );
        }
    }

    /**
     * On submit, the effective start date and registration deadline cannot
     * be in the past — even when this request did not send them and they
     * come from the stored event (the org must fix them before resubmitting).
     */
    private function checkNoPastDatesOnSubmit(Validator $validator): void
    {
        $status = $this->route('event')?->status;

        $isSubmit = $this->input('action') === 'submit'
            || in_array($status, [Event::STATUS_PENDING_REVIEW, Event::STATUS_REJECTED], true);

        if (! $isSubmit) {
            return;
        }

        $start = $this->has('start_date')
            ? $this->input('start_date')
            : $this->route('event')?->start_date;

        if ($start !== null && $start !== '' && Carbon::parse($start)->lt(Carbon::today())) {
            $validator->errors()->add('start_date', 'The start date must be today or later.');
        }

        $deadline = $this->has('registration_deadline')
            ? $this->input('registration_deadline')
            : $this->route('event')?->registration_deadline;

        if ($deadline !== null && $deadline !== '' && Carbon::parse($deadline)->lt(Carbon::today())) {
            $validator->errors()->add('registration_deadline', 'The registration deadline must be today or later.');
        }
    }

    private function effectiveType(): ?string
    {
        return $this->has('type')
            ? $this->input('type')
            : $this->route('event')?->type;
    }

    private function effectiveCompetitionValue(string $field): mixed
    {
        if ($this->has($field)) {
            return $this->input($field);
        }

        return $this->route('event')?->competition?->{$field};
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(
            $this->validationError($validator->errors(), 'Validation failed. Please check your inputs.')
        );
    }
}