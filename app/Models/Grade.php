<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['attempt_id', 'exam_id', 'student_id', 'nilai', 'jawaban_benar', 'jawaban_salah', 'kkm', 'lulus', 'esai_pending', 'nilai_esai', 'catatan_esai', 'dinilai_at'])]
class Grade extends DomainModel
{
    protected function casts(): array
    {
        return [
            'nilai' => 'decimal:2',
            'nilai_esai' => 'decimal:2',
            'kkm' => 'integer',
            'lulus' => 'boolean',
            'esai_pending' => 'boolean',
            'dinilai_at' => 'datetime',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(Attempt::class);
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }
}
