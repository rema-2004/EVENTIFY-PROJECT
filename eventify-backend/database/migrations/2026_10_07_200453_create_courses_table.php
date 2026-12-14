<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A course the student has completed or is taking — one factor
     * in Rafeeq's matching score (alongside skills and submissions).
     * It may carry the certificate file the student uploaded.
     */
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');

            $table->string('title', 150);
            $table->string('provider', 100)->nullable();
            $table->date('completed_at')->nullable();

            // The certificate file (PDF or image) is private: it is kept
            // outside the public folder and only the student can download it.
            $table->string('certificate_path', 255)->nullable();
            $table->string('certificate_original_name', 255)->nullable();
            $table->string('certificate_mime', 100)->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('courses');
    }
};