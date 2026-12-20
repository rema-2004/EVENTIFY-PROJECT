<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_provider_configs', function (Blueprint $table) {
            $table->id();
            $table->string('provider_id', 32)->unique();
            $table->string('name', 80);
            $table->boolean('enabled')->default(false);
            $table->boolean('is_default')->default(false);
            $table->text('api_key')->nullable();
            $table->string('base_url', 255)->nullable();
            $table->string('selected_model', 120);
            $table->json('available_models')->nullable();
            $table->boolean('is_local')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_provider_configs');
    }
};
