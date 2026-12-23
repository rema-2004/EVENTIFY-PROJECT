<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AiAssistantController;
use App\Http\Controllers\Api\V1\OrgAuthController;
use App\Http\Controllers\Api\V1\EventController;
use App\Http\Controllers\Api\V1\EventShareController;
use App\Http\Controllers\Api\V1\EventRegistrationController;
use App\Http\Controllers\Api\V1\TeamController;
use App\Http\Controllers\Api\V1\TeamMembershipController;
use App\Http\Controllers\Api\V1\TeamInvitationController;
use App\Http\Controllers\Api\V1\CourseController;
use App\Http\Controllers\Api\V1\ChallengeSubmissionController;
use App\Http\Controllers\Api\V1\SavedOpportunityController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\ProfileFilesController;
use App\Http\Controllers\Api\V1\Admin\OrganizationManagementController;
use App\Http\Controllers\Api\V1\Admin\EventManagementController;
use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\UserManagementController;
use App\Http\Controllers\Api\V1\Admin\ReportManagementController;
use App\Http\Controllers\Api\V1\Admin\AdminDashboardController;
use App\Http\Controllers\Api\V1\Admin\AiHubController;
use App\Http\Controllers\Api\V1\Organization\EventController as OrgEventController;
use App\Http\Controllers\Api\V1\Organization\ApplicantController;
use App\Http\Controllers\Api\V1\Organization\TeamReviewController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\OrganizationDirectoryController;
use App\Http\Controllers\Api\V1\PostController;
use App\Http\Controllers\Api\V1\SavedPostController;
use App\Http\Controllers\Api\V1\Organization\DashboardController;
use App\Http\Controllers\Api\V1\Organization\ProfileController as OrgProfileController;
use App\Http\Controllers\Api\V1\Organization\OrgFilesController;
use App\Http\Controllers\Api\V1\Organization\VerificationController;
use App\Http\Controllers\Api\V1\Organization\ReportController;
use App\Http\Controllers\Api\V1\Organization\PostController as OrgPostController;
use App\Http\Middleware\EnsureFullOrganizationToken;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Eventify API Routes - v1
|--------------------------------------------------------------------------
|
| All routes are versioned under /api/v1/ from day one.
| This lets us introduce /api/v2/... later without breaking the React app.
|
*/

Route::prefix('v1')->group(function () {

    // — Public auth routes ——————————————————————————————————————————
    Route::middleware('throttle:auth')->group(function () {
        // User Auth
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/auth/google', [AuthController::class, 'google']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
        Route::post('/email/confirm', [ProfileController::class, 'confirmEmail']);

        // Organization Auth
        Route::post('/org/register', [OrgAuthController::class, 'register']);
        Route::post('/org/login', [OrgAuthController::class, 'login']);
        Route::post('/org/forgot-password', [OrgAuthController::class, 'forgotPassword']);
        Route::post('/org/reset-password', [OrgAuthController::class, 'resetPassword']);
        Route::post('/org/email/confirm', [OrgProfileController::class, 'confirmEmail']);
    });

    // — Protected User routes (require Bearer token) ————————————————
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);

        // Password changes and account deletion (rate limited: password guessing)
        Route::middleware('throttle:auth')->group(function () {
            Route::delete('/profile', [ProfileController::class, 'destroy']);
            Route::patch('/password', [ProfileController::class, 'changePassword']);
        });

        // Profile updates, pictures and CV (a normal per-user throttle, so
        // several students on the same network can still save their profile)
        Route::middleware('throttle:30,1')->group(function () {
            Route::patch('/profile', [ProfileController::class, 'update']);
            Route::post('/profile/avatar', [ProfileFilesController::class, 'uploadAvatar']);
            Route::delete('/profile/avatar', [ProfileFilesController::class, 'deleteAvatar']);
            Route::post('/profile/cover', [ProfileFilesController::class, 'uploadCover']);
            Route::delete('/profile/cover', [ProfileFilesController::class, 'deleteCover']);
            Route::post('/profile/cv', [ProfileFilesController::class, 'uploadCv']);
            Route::get('/profile/cv', [ProfileFilesController::class, 'downloadCv']);
            Route::delete('/profile/cv', [ProfileFilesController::class, 'deleteCv']);
        });

        // Event registration
        Route::post('/events/{event}/register', [EventRegistrationController::class, 'register']);
        Route::delete('/events/{event}/register', [EventRegistrationController::class, 'cancel']);
        Route::get('/my/registrations', [EventRegistrationController::class, 'myRegistrations']);

        // Teams (competitions only)
        Route::get('/events/{event}/teams', [TeamController::class, 'index']);
        Route::post('/events/{event}/teams', [TeamController::class, 'store']);
        Route::get('/teams/{team}', [TeamController::class, 'show']);
        Route::post('/teams/{team}/submit', [TeamController::class, 'submit']);
        Route::patch('/teams/{team}/leader', [TeamController::class, 'transferLeadership']);
        Route::patch('/teams/{team}/recruiting', [TeamController::class, 'setRecruiting']);
        Route::put('/teams/{team}/vacancy', [TeamController::class, 'setVacancy']);
        Route::delete('/teams/{team}/vacancy', [TeamController::class, 'clearVacancy']);

        // Team invitations (the leader invites students by name or email)
        Route::get('/teams/{team}/candidates', [TeamInvitationController::class, 'candidates']);
        Route::get('/teams/{team}/invitations', [TeamInvitationController::class, 'index']);
        Route::post('/teams/{team}/invitations', [TeamInvitationController::class, 'store']);
        Route::delete('/teams/{team}/invitations/{invitation}', [TeamInvitationController::class, 'cancel']);
        Route::get('/my/invitations', [TeamInvitationController::class, 'mine']);
        Route::post('/invitations/{invitation}/accept', [TeamInvitationController::class, 'accept']);
        Route::post('/invitations/{invitation}/reject', [TeamInvitationController::class, 'reject']);

        // Team membership (join requests)
        Route::post('/teams/{team}/join', [TeamMembershipController::class, 'join']);
        Route::delete('/teams/{team}/join', [TeamMembershipController::class, 'cancelJoin']);
        Route::get('/teams/{team}/requests', [TeamMembershipController::class, 'requests']);
        Route::patch('/teams/{team}/requests/{member}', [TeamMembershipController::class, 'respond']);

        // Public page of an approved organization (signed-in students)
        Route::get('/organizations/{slug}', [OrganizationDirectoryController::class, 'show']);
        Route::get('/organizations/{slug}/posts', [PostController::class, 'forOrganization']);

        // Posts of approved organizations (the students' feed)
        Route::get('/posts', [PostController::class, 'index']);
        Route::get('/posts/{post}', [PostController::class, 'show']);
        Route::post('/posts/{post}/save', [SavedPostController::class, 'store']);
        Route::delete('/posts/{post}/save', [SavedPostController::class, 'destroy']);
        Route::get('/my/saved-posts', [SavedPostController::class, 'index']);

        // Student's notifications
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
        Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);

        // Student's own courses
        Route::get('/my/courses', [CourseController::class, 'index']);
        Route::post('/my/courses', [CourseController::class, 'store']);
        Route::patch('/my/courses/{course}', [CourseController::class, 'update']);
        Route::delete('/my/courses/{course}', [CourseController::class, 'destroy']);

        // The certificate file of a course (private: only its owner sees it)
        Route::middleware('throttle:30,1')->group(function () {
            Route::post('/my/courses/{course}/certificate', [CourseController::class, 'uploadCertificate']);
            Route::get('/my/courses/{course}/certificate', [CourseController::class, 'downloadCertificate']);
            Route::delete('/my/courses/{course}/certificate', [CourseController::class, 'deleteCertificate']);
        });

        // Student's own challenge submissions
        Route::get('/my/challenge-submissions', [ChallengeSubmissionController::class, 'index']);
        Route::post('/my/challenge-submissions', [ChallengeSubmissionController::class, 'store']);
        Route::patch('/my/challenge-submissions/{challengeSubmission}', [ChallengeSubmissionController::class, 'update']);
        Route::delete('/my/challenge-submissions/{challengeSubmission}', [ChallengeSubmissionController::class, 'destroy']);

        // Student's saved opportunities (bookmarked events)
        Route::get('/my/saved-opportunities', [SavedOpportunityController::class, 'index']);
        Route::post('/events/{event}/save', [SavedOpportunityController::class, 'store']);
        Route::delete('/events/{event}/save', [SavedOpportunityController::class, 'destroy']);

        // Rafeeq AI Agent, Short-Term + Long-Term Memory, and Pipecat Voice
        Route::prefix('ai')->group(function () {
            Route::get('/conversations', [AiAssistantController::class, 'conversations']);
            Route::patch('/conversations/{conversation}/pin', [AiAssistantController::class, 'togglePin']);
            Route::delete('/conversations/{conversation}', [AiAssistantController::class, 'deleteConversation']);
            Route::delete('/conversations', [AiAssistantController::class, 'clearConversations']);
            Route::get('/memories', [AiAssistantController::class, 'listMemories']);
            Route::post('/memories', [AiAssistantController::class, 'storeMemory']);
            Route::delete('/memories/{memory}', [AiAssistantController::class, 'deleteMemory']);
            Route::post('/chat', [AiAssistantController::class, 'chat']);
            Route::post('/chat/stream', [AiAssistantController::class, 'chatStream']);
            Route::post('/voice/chat', [AiAssistantController::class, 'voiceChat']);
            Route::post('/voice/transcribe', [AiAssistantController::class, 'transcribe']);
        });
    });

    // — Public Events routes (no auth required) ——————————————————————
    Route::get('/events', [EventController::class, 'index']);
    Route::get('/events/{event}', [EventController::class, 'show']);
    Route::post('/events/{event}/share', [EventShareController::class, 'store'])->middleware('throttle:5,1');

    // — Step 2 of organization sign-up (the registration token works only here) —
    Route::middleware(['auth:organization', 'throttle:30,1'])->group(function () {
        Route::post('/org/verification', [VerificationController::class, 'store']);
    });

    // — Protected Organization routes (require Organization Bearer token) ———
    Route::middleware(['auth:organization', EnsureFullOrganizationToken::class])->group(function () {
        Route::post('/org/logout', [OrgAuthController::class, 'logout']);
        Route::get('/org/me', [OrgAuthController::class, 'me']);

        // Organization dashboard (overview numbers for the logged-in organization)
        Route::get('/org/dashboard', [DashboardController::class, 'index']);

        // Organization's own profile and password
        Route::middleware('throttle:auth')->group(function () {
            Route::patch('/org/profile', [OrgProfileController::class, 'update']);
            Route::patch('/org/password', [OrgProfileController::class, 'changePassword']);
        });

        // Organization logo (public) and license document (private, locked after approval)
        Route::middleware('throttle:30,1')->group(function () {
            Route::post('/org/profile/logo', [OrgFilesController::class, 'uploadLogo']);
            Route::delete('/org/profile/logo', [OrgFilesController::class, 'deleteLogo']);
            Route::post('/org/profile/license', [OrgFilesController::class, 'uploadLicense']);
            Route::get('/org/profile/license', [OrgFilesController::class, 'downloadLicense']);
        });

        // Organization's own events
        Route::get('/org/events', [OrgEventController::class, 'index']);
        Route::get('/org/events/{event}', [OrgEventController::class, 'show']);
        Route::post('/org/events', [OrgEventController::class, 'store']);
        Route::patch('/org/events/{event}', [OrgEventController::class, 'update']);
        Route::delete('/org/events/{event}', [OrgEventController::class, 'destroy']);

        // Organization's own posts (published at once, no admin review)
        Route::get('/org/posts', [OrgPostController::class, 'index']);
        Route::get('/org/posts/linkable-events', [OrgPostController::class, 'linkableEvents']);
        Route::post('/org/posts', [OrgPostController::class, 'store']);
        Route::get('/org/posts/{post}', [OrgPostController::class, 'show']);
        Route::patch('/org/posts/{post}', [OrgPostController::class, 'update']);
        Route::delete('/org/posts/{post}', [OrgPostController::class, 'destroy']);
        Route::post('/org/posts/{post}/image', [OrgPostController::class, 'uploadImage'])->middleware('throttle:30,1');
        Route::delete('/org/posts/{post}/image', [OrgPostController::class, 'deleteImage']);

        // Applicants of the organization's events (review registrations)
        Route::get('/org/events/{event}/registrations', [ApplicantController::class, 'index']);
        Route::patch('/org/events/{event}/registrations/{registration}/approve', [ApplicantController::class, 'approve']);
        Route::patch('/org/events/{event}/registrations/{registration}/reject', [ApplicantController::class, 'reject']);

        // Download the CV of a student who applied to the organization's event
        Route::get('/org/events/{event}/applicants/{user}/cv', [ApplicantController::class, 'downloadCv']);

        // Teams of the organization's competitions (review whole teams)
        Route::get('/org/events/{event}/teams', [TeamReviewController::class, 'index']);
        Route::patch('/org/events/{event}/teams/{team}/approve', [TeamReviewController::class, 'approve']);
        Route::patch('/org/events/{event}/teams/{team}/reject', [TeamReviewController::class, 'reject']);

        // Organization's notifications
        Route::get('/org/notifications', [NotificationController::class, 'index']);
        Route::patch('/org/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
        Route::patch('/org/notifications/{id}/read', [NotificationController::class, 'markAsRead']);

        // Rafeeq AI Agent for Organization accounts
        Route::prefix('org/ai')->group(function () {
            Route::get('/conversations', [AiAssistantController::class, 'conversations']);
            Route::patch('/conversations/{conversation}/pin', [AiAssistantController::class, 'togglePin']);
            Route::delete('/conversations/{conversation}', [AiAssistantController::class, 'deleteConversation']);
            Route::delete('/conversations', [AiAssistantController::class, 'clearConversations']);
            Route::get('/memories', [AiAssistantController::class, 'listMemories']);
            Route::post('/memories', [AiAssistantController::class, 'storeMemory']);
            Route::delete('/memories/{memory}', [AiAssistantController::class, 'deleteMemory']);
            Route::post('/chat', [AiAssistantController::class, 'chat']);
            Route::post('/chat/stream', [AiAssistantController::class, 'chatStream']);
            Route::post('/voice/chat', [AiAssistantController::class, 'voiceChat']);
            Route::post('/voice/transcribe', [AiAssistantController::class, 'transcribe']);
        });

        // Organization reports center (options must come before {report})
        Route::get('/org/reports', [ReportController::class, 'index']);
        Route::get('/org/reports/options', [ReportController::class, 'options']);
        Route::post('/org/reports', [ReportController::class, 'store'])->middleware('throttle:30,1');
        Route::get('/org/reports/{report}', [ReportController::class, 'show']);
        Route::patch('/org/reports/{report}', [ReportController::class, 'update']);
        Route::delete('/org/reports/{report}', [ReportController::class, 'destroy']);
    });

    // — Protected Admin routes (require Bearer token + role=admin) ————————
    // Uses the SAME auth:sanctum guard as regular users (admin is a role
    // on the users table, not a separate account type), plus the
    // 'is.admin' middleware which blocks anyone who isn't role=admin.
    Route::prefix('admin')->middleware(['auth:sanctum', 'is.admin'])->group(function () {
        Route::get('/organizations', [OrganizationManagementController::class, 'index']);
        Route::get('/organizations/{organization}', [OrganizationManagementController::class, 'show']);
        Route::get('/organizations/{organization}/license', [OrganizationManagementController::class, 'downloadLicense']);
        Route::patch('/organizations/{organization}/approve', [OrganizationManagementController::class, 'approve']);
        Route::patch('/organizations/{organization}/reject', [OrganizationManagementController::class, 'reject']);
        Route::patch('/organizations/{organization}/suspend', [OrganizationManagementController::class, 'suspend']);
        Route::patch('/organizations/{organization}/activate', [OrganizationManagementController::class, 'activate']);
        Route::delete('/organizations/{organization}', [OrganizationManagementController::class, 'destroy']);

        // Events review
        Route::get('/events', [EventManagementController::class, 'index']);
        Route::get('/events/{event}/registrations', [EventManagementController::class, 'registrations']);
        Route::get('/events/{event}', [EventManagementController::class, 'show']);
        Route::patch('/events/{event}/approve', [EventManagementController::class, 'approve']);
        Route::patch('/events/{event}/reject', [EventManagementController::class, 'reject']);

        // Dashboard (overview and analytics)
        Route::get('/dashboard', [AdminDashboardController::class, 'index']);

        // Admin's notifications (verification requests, events to review)
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
        Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);

        // Users management (students)
        Route::get('/users', [UserManagementController::class, 'index']);
        Route::patch('/users/{user}/suspend', [UserManagementController::class, 'suspend']);
        Route::patch('/users/{user}/ban', [UserManagementController::class, 'ban']);
        Route::patch('/users/{user}/activate', [UserManagementController::class, 'activate']);
        Route::delete('/users/{user}', [UserManagementController::class, 'destroy']);

        // Audit log (read-only)
        Route::get('/audit-logs', [AuditLogController::class, 'index']);
        Route::get('/audit-logs/summary', [AuditLogController::class, 'summary']);
        Route::get('/audit-logs/export', [AuditLogController::class, 'export']);

        // Platform reports (options must come before {adminReport})
        Route::get('/reports', [ReportManagementController::class, 'index']);
        Route::get('/reports/options', [ReportManagementController::class, 'options']);
        Route::post('/reports', [ReportManagementController::class, 'store'])->middleware('throttle:30,1');
        Route::get('/reports/{adminReport}', [ReportManagementController::class, 'show']);
        Route::patch('/reports/{adminReport}', [ReportManagementController::class, 'update']);
        Route::delete('/reports/{adminReport}', [ReportManagementController::class, 'destroy']);

        // Admin AI HUB (OpenAI, Gemini, Ollama) & RAG Knowledge Management
        Route::prefix('ai-hub')->group(function () {
            Route::get('/providers', [AiHubController::class, 'index']);
            Route::put('/providers', [AiHubController::class, 'save']);
            Route::post('/providers/{providerId}/models', [AiHubController::class, 'syncModels']);
            Route::post('/test', [AiHubController::class, 'testConnection']);
            Route::get('/documents', [AiHubController::class, 'listDocuments']);
            Route::post('/documents', [AiHubController::class, 'uploadDocument']);
            Route::delete('/documents/{document}', [AiHubController::class, 'deleteDocument']);
        });
    });

});