<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('grades', function (Blueprint $table) {
            // Nilai soal esai (0-100) yang diberikan guru. NULL berarti soal
            // esai belum dikoreksi sehingga esai_pending tetap true.
            $table->decimal('nilai_esai', 5, 2)->nullable()->after('esai_pending');
            $table->text('catatan_esai')->nullable()->after('nilai_esai');
        });
    }

    public function down(): void
    {
        Schema::table('grades', function (Blueprint $table) {
            $table->dropColumn(['nilai_esai', 'catatan_esai']);
        });
    }
};
