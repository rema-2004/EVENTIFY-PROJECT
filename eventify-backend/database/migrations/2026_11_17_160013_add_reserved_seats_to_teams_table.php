<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('teams', function (Blueprint $table) {
            // Seats of the event capacity an APPROVED team keeps for itself
            // after a member leaves, so a replacement always finds a place.
            // Released when registration closes.
            $table->unsignedSmallInteger('reserved_seats')->default(0)->after('max_members');
        });
    }

    public function down(): void
    {
        Schema::table('teams', function (Blueprint $table) {
            $table->dropColumn('reserved_seats');
        });
    }
};