<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per open of the event page by a signed-in student.
        Schema::create('event_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('event_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // The visit day in Asia/Amman, for filtering reports by period.
            $table->date('viewed_on');
            $table->timestamps();

            $table->index(['event_id', 'viewed_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_views');
    }
};