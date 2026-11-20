<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->string('representative_name')->nullable()->after('phone');
            $table->string('representative_title')->nullable()->after('representative_name');
            $table->string('representative_phone', 30)->nullable()->after('representative_title');

            // Set when the organization sends its verification request (step 2).
            // Null while pending means the registration was never completed.
            $table->timestamp('verification_submitted_at')->nullable()->after('verified_at');
            $table->timestamp('authority_confirmed_at')->nullable()->after('verification_submitted_at');
            $table->timestamp('accuracy_confirmed_at')->nullable()->after('authority_confirmed_at');

            // How many times an admin rejected this email. Two rejections block it.
            $table->unsignedTinyInteger('rejection_count')->default(0)->after('accuracy_confirmed_at');
        });

        Schema::create('organization_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->string('kind')->default('verification');
            $table->string('path');
            $table->string('original_name');
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('organization_documents');

        Schema::table('organizations', function (Blueprint $table) {
            $table->dropColumn([
                'representative_name', 'representative_title', 'representative_phone',
                'verification_submitted_at', 'authority_confirmed_at', 'accuracy_confirmed_at',
                'rejection_count',
            ]);
        });
    }
};