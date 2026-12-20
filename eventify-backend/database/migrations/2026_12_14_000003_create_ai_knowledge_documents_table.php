<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_knowledge_documents', function (Blueprint $table) {
            $table->id();
            $table->string('doc_key', 80)->unique();
            $table->string('title', 200);
            $table->string('category', 60)->default('general');
            $table->string('source', 120)->default('seed');
            $table->longText('content');
            $table->unsignedInteger('chunk_count')->default(1);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_knowledge_documents');
    }
};
