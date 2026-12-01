<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->timestampTz('tanggal_tampil')->nullable()->after('is_published');
        });

        Schema::table('exams', function (Blueprint $table) {
            $table->unsignedTinyInteger('kkm')->nullable()->after('acak_soal');
        });

        Schema::create('grades', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('attempt_id')->unique()->constrained('attempts')->cascadeOnDelete();
            $table->foreignUuid('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->foreignUuid('student_id')->constrained('students')->cascadeOnDelete();
            $table->decimal('nilai', 5, 2)->nullable();
            $table->unsignedInteger('jawaban_benar')->default(0);
            $table->unsignedInteger('jawaban_salah')->default(0);
            $table->unsignedTinyInteger('kkm')->nullable();
            $table->boolean('lulus')->nullable();
            $table->boolean('esai_pending')->default(false);
            $table->timestampTz('dinilai_at')->nullable();
            $table->timestampsTz();
            $table->index(['student_id', 'dinilai_at']);
            $table->index('exam_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('grades');

        Schema::table('exams', function (Blueprint $table) {
            $table->dropColumn('kkm');
        });

        Schema::table('materials', function (Blueprint $table) {
            $table->dropColumn('tanggal_tampil');
        });
    }
};
