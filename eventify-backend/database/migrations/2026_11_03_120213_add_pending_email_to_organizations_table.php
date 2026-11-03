<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->string('pending_email', 150)->nullable()->after('email');
            $table->string('email_change_token', 64)->nullable()->after('pending_email')->index();
            $table->timestamp('email_change_expires_at')->nullable()->after('email_change_token');
        });
    }

    public function down(): void
    {
        Schema::table('organizations', function (Blueprint $table) {
            $table->dropIndex(['email_change_token']);
            $table->dropColumn(['pending_email', 'email_change_token', 'email_change_expires_at']);
        });
    }
};