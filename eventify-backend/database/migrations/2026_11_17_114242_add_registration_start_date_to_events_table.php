<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('events', function (Blueprint $table) {
            // When registration opens. Required once an event is sent for
            // review; drafts may leave it empty.
            $table->dateTime('registration_start_date')->nullable()->after('end_date');
        });

        // Events that already exist opened for registration when they were
        // created, so that is the date they keep.
        DB::table('events')
            ->whereNull('registration_start_date')
            ->update(['registration_start_date' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->dropColumn('registration_start_date');
        });
    }
};