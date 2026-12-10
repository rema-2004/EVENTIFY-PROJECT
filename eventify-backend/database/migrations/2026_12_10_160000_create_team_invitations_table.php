<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A team leader invites a student to the team. The student accepts or
     * rejects; the leader can cancel while it is pending.
     * Also: one published vacancy per team (role, skills, short description).
     */
    public function up(): void
    {
        Schema::create('team_invitations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('team_id')->constrained('teams')->onDelete('cascade');
            $table->foreignId('invited_user_id')->constrained('users')->onDelete('cascade');
            $table->foreignId('invited_by')->constrained('users')->onDelete('cascade');
            $table->enum('status', ['pending', 'accepted', 'rejected', 'cancelled'])->default('pending');
            $table->timestamp('responded_at')->nullable();
            $table->timestamps();

            $table->index(['team_id', 'status']);
            $table->index(['invited_user_id', 'status']);
        });

        Schema::table('teams', function (Blueprint $table) {
            $table->string('vacancy_role', 100)->nullable()->after('is_recruiting');
            $table->json('vacancy_skills')->nullable()->after('vacancy_role');
            $table->string('vacancy_description', 500)->nullable()->after('vacancy_skills');
        });
    }

    public function down(): void
    {
        Schema::table('teams', function (Blueprint $table) {
            $table->dropColumn(['vacancy_role', 'vacancy_skills', 'vacancy_description']);
        });

        Schema::dropIfExists('team_invitations');
    }
};