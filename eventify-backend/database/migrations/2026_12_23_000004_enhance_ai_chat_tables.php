<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_conversations', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->change();
            $table->unsignedBigInteger('organization_id')->nullable()->after('user_id')->index();
        });

        Schema::table('ai_memories', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->change();
            $table->unsignedBigInteger('organization_id')->nullable()->after('user_id')->index();
        });

        Schema::table('ai_messages', function (Blueprint $table) {
            $table->longText('image_data')->nullable()->after('reply_to');
        });
    }

    public function down(): void
    {
        Schema::table('ai_messages', function (Blueprint $table) {
            $table->dropColumn('image_data');
        });

        Schema::table('ai_memories', function (Blueprint $table) {
            $table->dropColumn('organization_id');
        });

        Schema::table('ai_conversations', function (Blueprint $table) {
            $table->dropColumn('organization_id');
        });
    }
};
