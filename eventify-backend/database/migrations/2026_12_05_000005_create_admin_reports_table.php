<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Platform reports made by admins. Shared between all admins.
        Schema::create('admin_reports', function (Blueprint $table) {
            $table->id();
            // The admin who made it. The name is kept too, so it still
            // shows after that account is removed.
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('created_by_name', 150)->nullable();
            $table->string('name', 150);
            $table->string('type', 30);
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

            $table->index('created_at');
            $table->index('type');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_reports');
    }
};