<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Student\StoreCourseRequest;
use App\Http\Requests\Student\UpdateCourseRequest;
use App\Http\Resources\CourseResource;
use App\Models\Course;
use App\Traits\ApiResponse;
use App\Traits\ResolvesStudent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CourseController extends Controller
{
    use ApiResponse;
    use ResolvesStudent;

    /**
     * GET /api/v1/my/courses
     * The logged-in student's own courses, newest first.
     */
    public function index(): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        $courses = $user->courses()->latest('id')->paginate(15);

        $courses->through(fn (Course $course) => new CourseResource($course));

        return $this->successWithPagination($courses, 'Your courses retrieved');
    }

    /**
     * POST /api/v1/my/courses
     * Plain JSON, or multipart when the certificate file (field "certificate")
     * is sent together with the course.
     */
    public function store(StoreCourseRequest $request): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        $course = $user->courses()->create(Arr::except($request->validated(), ['certificate']));

        if ($request->hasFile('certificate')) {
            $this->saveCertificate($course, $request->file('certificate'));
        }

        return $this->success(new CourseResource($course), 'Course added', 201);
    }

    /**
     * PATCH /api/v1/my/courses/{course}
     * Partial update — only the fields sent are changed.
     */
    public function update(UpdateCourseRequest $request, Course $course): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if ($course->user_id !== $user->id) {
            return $this->error('Forbidden. This course does not belong to you.', 403);
        }

        $course->update($request->validated());

        return $this->success(new CourseResource($course), 'Course updated');
    }

    /**
     * DELETE /api/v1/my/courses/{course}
     */
    public function destroy(Course $course): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if ($course->user_id !== $user->id) {
            return $this->error('Forbidden. This course does not belong to you.', 403);
        }

        $course->delete();

        return $this->success(null, 'Course deleted successfully');
    }

    /**
     * POST /api/v1/my/courses/{course}/certificate   (multipart, field "certificate")
     * PDF or image, up to 2 MB. A new file replaces the old one.
     */
    public function uploadCertificate(Request $request, Course $course): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if ($course->user_id !== $user->id) {
            return $this->error('Forbidden. This course does not belong to you.', 403);
        }

        $validator = Validator::make($request->all(), [
            'certificate' => [
                'required',
                'file',
                'mimes:pdf,jpg,jpeg,png,webp',
                'max:' . Course::CERTIFICATE_MAX_KB,
            ],
        ], [
            'certificate.required' => 'Please choose the certificate file.',
            'certificate.mimes' => 'The certificate must be a PDF, JPG, PNG or WEBP file.',
            'certificate.max' => 'The certificate must not be larger than 2 MB.',
        ]);

        if ($validator->fails()) {
            return $this->validationError($validator->errors());
        }

        $this->saveCertificate($course, $request->file('certificate'));

        return $this->success(new CourseResource($course), 'Certificate saved successfully');
    }

    /**
     * GET /api/v1/my/courses/{course}/certificate   (only the owner downloads it)
     */
    public function downloadCertificate(Course $course): StreamedResponse|JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if ($course->user_id !== $user->id) {
            return $this->error('Forbidden. This course does not belong to you.', 403);
        }

        $disk = Storage::disk(Course::CERTIFICATE_DISK);

        if (! $course->hasCertificate() || ! $disk->exists($course->certificate_path)) {
            return $this->error('This course has no certificate file.', 404);
        }

        return $disk->download(
            $course->certificate_path,
            $course->certificate_original_name ?: 'certificate',
            ['Content-Type' => $course->certificate_mime ?: 'application/octet-stream']
        );
    }

    /**
     * DELETE /api/v1/my/courses/{course}/certificate   (the course stays)
     */
    public function deleteCertificate(Course $course): JsonResponse
    {
        $user = $this->student();

        if (! $user) {
            return $this->notStudent();
        }

        if ($course->user_id !== $user->id) {
            return $this->error('Forbidden. This course does not belong to you.', 403);
        }

        $course->deleteCertificateFile();

        $course->forceFill([
            'certificate_path' => null,
            'certificate_original_name' => null,
            'certificate_mime' => null,
        ])->save();

        return $this->success(new CourseResource($course), 'Certificate removed');
    }

    /** Stores the file privately, saves its details and removes the old file. */
    private function saveCertificate(Course $course, UploadedFile $file): void
    {
        $old = $course->certificate_path;

        $course->forceFill([
            'certificate_path' => $file->store(Course::CERTIFICATE_FOLDER, Course::CERTIFICATE_DISK),
            'certificate_original_name' => $file->getClientOriginalName(),
            'certificate_mime' => $file->getMimeType(),
        ])->save();

        if ($old) {
            try {
                Storage::disk(Course::CERTIFICATE_DISK)->delete($old);
            } catch (\Throwable) {
                // The new file is saved; a missing old one is not a problem.
            }
        }
    }

    private function notStudent(): JsonResponse
    {
        return $this->error('Only student accounts can manage courses.', 403);
    }
}