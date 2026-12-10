<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Posts an approved organization publishes for students (announcements,
     * deadline reminders, results...). They go live at once, no admin review.
     * A post may point to one of the organization's own events.
     * Also the students' saved posts (listed next to the saved events).
     */
    public function up(): void
    {
        Schema::create('posts', function (Blueprint $table) {
            $table->id();

            $table->foreignId('organization_id')->constrained('organizations')->onDelete('cascade');
            // The linked event; if it is ever removed the post simply loses the link.
            $table->foreignId('event_id')->nullable()->constrained('events')->nullOnDelete();

            $table->enum('type', ['general', 'new_event', 'deadline_reminder', 'results'])->default('general');
            $table->string('title', 200);
            $table->text('body');
            $table->text('details')->nullable();
            $table->string('image')->nullable();

            $table->timestamps();

            $table->index(['organization_id', 'created_at']);
            $table->index('type');
        });

        Schema::create('saved_posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->foreignId('post_id')->constrained('posts')->onDelete('cascade');
            $table->timestamps();

            $table->unique(['user_id', 'post_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('saved_posts');
        Schema::dropIfExists('posts');
    }
};