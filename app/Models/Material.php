<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['teacher_id', 'subject_id', 'class_id', 'judul', 'deskripsi', 'tipe', 'file_url', 'is_published', 'tanggal_tampil'])]
class Material extends DomainModel
{
    protected function casts(): array
    {
        return ['is_published' => 'boolean', 'tanggal_tampil' => 'datetime'];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Teacher::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }
}
