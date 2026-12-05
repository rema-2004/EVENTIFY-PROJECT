<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->string('name', 150);
            $table->string('type', 30);
            // Set for a one-event report; null means "all included events".
            $table->foreignId('event_id')->nullable()->constrained()->nullOnDelete();
            $table->string('period_type', 20);
            // The period resolved to fixed dates (Asia/Amman) when the report was made.
            $table->date('start_date');
            $table->date('end_date');
            // The file the frontend builds from the snapshot: pdf or excel.
            $table->string('format', 10);
            // Frozen numbers: they never change after the report is generated.
            $table->json('data');
            $table->timestamp('generated_at');
            $table->timestamps();

            $table->index(['organization_id', 'created_at']);
            $table->index(['organization_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
    }
};