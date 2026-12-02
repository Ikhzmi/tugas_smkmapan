<?php

namespace App\Services;

use App\Models\Answer;
use App\Models\Attempt;
use App\Models\Exam;
use App\Models\ExamCode;
use App\Models\ExamEvent;
use App\Models\ExamUnlock;
use App\Models\Grade;
use App\Models\Question;
use App\Models\Student;
use Illuminate\Support\Facades\DB;

class ExamService
{
    /** @return array{status:int,message:string,code?:string,data?:mixed} */
    public function start(Exam $exam, Student $student): array
    {
        $now = now();

        if (! $exam->is_active || ! $exam->is_approved || $exam->questions()->doesntExist()) {
            return ['status' => 422, 'message' => 'Ujian belum tersedia.', 'code' => 'EXAM_NOT_AVAILABLE'];
        }

        if (! $exam->admin_override && (($exam->waktu_mulai && $now->lessThan($exam->waktu_mulai)) || ($exam->waktu_selesai && $now->greaterThan($exam->waktu_selesai)))) {
            return ['status' => 422, 'message' => 'Sesi ujian tidak sedang berlangsung.', 'code' => 'EXAM_SESSION_CLOSED'];
        }

        if ($exam->butuh_kode && ! ExamUnlock::query()->where('exam_id', $exam->getKey())->where('student_id', $student->getKey())->exists()) {
            return ['status' => 403, 'message' => 'Ujian memerlukan kode akses.', 'code' => 'EXAM_CODE_REQUIRED'];
        }

        $existing = Attempt::query()->where('exam_id', $exam->getKey())->where('student_id', $student->getKey())->latest('dimulai_at')->first();

        if ($existing?->status === 'berjalan') {
            return ['status' => 409, 'message' => 'Ujian sedang berjalan.', 'code' => 'ATTEMPT_ACTIVE', 'data' => $this->payload($existing)];
        }

        if ($existing) {
            return ['status' => 409, 'message' => 'Ujian sudah dikerjakan dan tidak dapat diulang.', 'code' => 'ATTEMPT_COMPLETED', 'data' => $this->payload($existing)];
        }

        $order = $exam->questions()->pluck('id')->all();
        if ($exam->acak_soal) {
            shuffle($order);
        }

        try {
            $attempt = DB::transaction(function () use ($exam, $student, $order, $now): Attempt {
                return Attempt::query()->create([
                    'exam_id' => $exam->getKey(),
                    'student_id' => $student->getKey(),
                    'status' => 'berjalan',
                    'dimulai_at' => $now,
                    'question_order' => $order,
                ]);
            });
        } catch (\Illuminate\Database\QueryException $exception) {
            // Dua permintaan mulai hampir bersamaan: indeks unik parsial
            // menolak attempt kedua. Kembalikan attempt yang sudah berjalan
            // alih-alih membocorkan error 500 ke aplikasi.
            $active = Attempt::query()
                ->where('exam_id', $exam->getKey())
                ->where('student_id', $student->getKey())
                ->where('status', 'berjalan')
                ->latest('dimulai_at')
                ->first();

            if ($active) {
                return ['status' => 409, 'message' => 'Ujian sedang berjalan.', 'code' => 'ATTEMPT_ACTIVE', 'data' => $this->payload($active)];
            }

            throw $exception;
        }

        return ['status' => 201, 'message' => 'Ujian dimulai.', 'data' => $this->payload($attempt)];
    }

    /** @return array<string,mixed> */
    public function payload(Attempt $attempt): array
    {
        $attempt->loadMissing(['exam', 'answers', 'grade']);
        $ids = $attempt->question_order ?: $attempt->exam->questions()->pluck('id')->all();
        $questions = Question::query()->whereIn('id', $ids)->get()->keyBy('id');
        $answers = $attempt->answers->mapWithKeys(fn (Answer $answer): array => [$answer->question_id => $answer->jawaban])->all();

        return [
            'id' => $attempt->getKey(),
            'exam_id' => $attempt->exam_id,
            'status' => $attempt->status,
            'dimulai_at' => $attempt->dimulai_at?->toISOString(),
            'dikumpulkan_at' => $attempt->dikumpulkan_at?->toISOString(),
            'nilai_akhir' => $attempt->status === 'berjalan' ? null : $attempt->nilai_akhir,
            'warnings' => $attempt->warnings,
            'alasan_berhenti' => $attempt->alasan_berhenti,
            'dihentikan_at' => $attempt->dihentikan_at?->toISOString(),
            'kkm' => $attempt->grade?->kkm ?? $attempt->exam?->kkm,
            'jawaban_benar' => $attempt->grade?->jawaban_benar,
            'jawaban_salah' => $attempt->grade?->jawaban_salah,
            'lulus' => $attempt->grade?->lulus,
            'esai_pending' => $attempt->grade?->esai_pending ?? false,
            'nilai_esai' => $attempt->grade?->nilai_esai,
            'catatan_esai' => $attempt->grade?->catatan_esai,
            'questions' => array_values(array_filter(array_map(function (string $id) use ($questions): ?array {
                $question = $questions->get($id);
                if (! $question) {
                    return null;
                }

                return [
                    'id' => $question->getKey(),
                    'tipe' => $question->tipe,
                    'pertanyaan' => $question->pertanyaan,
                    'opsi' => Question::normalizeOpsi($question->opsi),
                    'bobot' => $question->bobot,
                    'gambar_url' => $question->gambar_url,
                ];
            }, $ids))),
            // Selalu objek JSON: attempt baru tanpa jawaban tidak boleh
            // berubah menjadi [] yang membingungkan klien mobile.
            'answers' => (object) $answers,
        ];
    }

    /** @return array{status:int,message:string,code?:string,data?:mixed} */
    public function answer(Attempt $attempt, string $questionId, ?string $answer): array
    {
        if ($attempt->status !== 'berjalan') {
            return ['status' => 409, 'message' => 'Attempt sudah tidak aktif.', 'code' => 'ATTEMPT_CLOSED'];
        }

        if ($this->expired($attempt)) {
            $this->submit($attempt);

            return ['status' => 409, 'message' => 'Waktu ujian sudah habis.', 'code' => 'ATTEMPT_EXPIRED'];
        }

        if (! in_array($questionId, $attempt->question_order ?: [], true)) {
            return ['status' => 404, 'message' => 'Soal tidak ditemukan pada attempt ini.', 'code' => 'QUESTION_NOT_IN_ATTEMPT'];
        }

        $saved = Answer::query()->updateOrCreate(
            ['attempt_id' => $attempt->getKey(), 'question_id' => $questionId],
            ['jawaban' => $answer],
        );

        return ['status' => 200, 'message' => 'Jawaban tersimpan.', 'data' => ['question_id' => $saved->question_id, 'jawaban' => $saved->jawaban]];
    }

    /** @return array{status:int,message:string,code?:string,data?:mixed} */
    public function submit(Attempt $attempt): array
    {
        if ($attempt->status !== 'berjalan') {
            return ['status' => 409, 'message' => 'Attempt sudah tidak aktif.', 'code' => 'ATTEMPT_CLOSED', 'data' => $this->payload($attempt)];
        }

        $attempt->loadMissing('exam');
        $questions = Question::query()->whereIn('id', $attempt->question_order ?: [])->get()->keyBy('id');
        $answers = $attempt->answers()->get()->keyBy('question_id');

        // Essay tidak dinilai otomatis: skor langsung dihitung dari soal PG saja.
        $pgQuestions = $questions->filter(fn (Question $question): bool => $question->tipe !== 'essay');
        $essayPending = $questions->contains(fn (Question $question): bool => $question->tipe === 'essay');
        $total = (float) $pgQuestions->sum('bobot');
        $correctWeight = 0.0;
        $correctCount = 0;
        foreach ($pgQuestions as $question) {
            $answer = $answers->get($question->getKey());
            $key = trim((string) $question->kunci_jawaban);
            // Soal PG tanpa kunci tidak boleh dianggap benar hanya karena
            // jawaban siswa juga kosong.
            if ($answer && $key !== '' && strtoupper(trim((string) $answer->jawaban)) === strtoupper($key)) {
                $correctWeight += (float) $question->bobot;
                $correctCount++;
            }
        }
        $score = $total > 0 ? round(($correctWeight / $total) * 100, 2) : null;
        $wrongCount = max(0, $pgQuestions->count() - $correctCount);
        $kkm = $attempt->exam?->kkm;
        $passed = ($kkm !== null && $score !== null) ? $score >= $kkm : null;

        DB::transaction(function () use ($attempt, $score, $correctCount, $wrongCount, $kkm, $passed, $essayPending): void {
            $attempt->update(['status' => 'selesai', 'nilai_akhir' => $score, 'dikumpulkan_at' => now()]);
            Grade::query()->updateOrCreate(
                ['attempt_id' => $attempt->getKey()],
                [
                    'exam_id' => $attempt->exam_id,
                    'student_id' => $attempt->student_id,
                    'nilai' => $score,
                    'jawaban_benar' => $correctCount,
                    'jawaban_salah' => $wrongCount,
                    'kkm' => $kkm,
                    'lulus' => $passed,
                    'esai_pending' => $essayPending,
                    'dinilai_at' => now(),
                ],
            );
            $this->event($attempt, 'submitted', 'Attempt dikumpulkan.');
        });

        return ['status' => 200, 'message' => 'Ujian berhasil dikumpulkan.', 'data' => $this->payload($attempt->fresh())];
    }

    /**
     * Koreksi soal esai oleh guru. Nilai akhir dihitung ulang dari persentase
     * jawaban PG ditambah kontribusi nilai esai (rata-rata nilai esai x bobot
     * esai / total bobot seluruh soal), lalu dibandingkan dengan KKM.
     *
     * @return array{status:int,message:string,code?:string,data?:mixed}
     */
    public function gradeEssay(Attempt $attempt, ?float $essayScore, ?string $note): array
    {
        if ($attempt->status !== 'selesai') {
            return ['status' => 409, 'message' => 'Ujian belum dikumpulkan.', 'code' => 'ATTEMPT_NOT_SUBMITTED'];
        }

        $attempt->loadMissing('exam');
        $questions = Question::query()->whereIn('id', $attempt->question_order ?: [])->get();
        $essayQuestions = $questions->filter(fn (Question $question): bool => $question->tipe === 'essay');

        if ($essayQuestions->isEmpty()) {
            return ['status' => 422, 'message' => 'Ujian ini tidak memiliki soal esai.', 'code' => 'NO_ESSAY_QUESTION'];
        }

        $grade = Grade::query()->firstOrNew(['attempt_id' => $attempt->getKey()]);
        $grade->exam_id = $attempt->exam_id;
        $grade->student_id = $attempt->student_id;
        $grade->jawaban_benar ??= 0;
        $grade->jawaban_salah ??= 0;
        $grade->kkm = $grade->kkm ?? $attempt->exam?->kkm;
        $grade->nilai ??= $attempt->nilai_akhir;
        $grade->dinilai_at = now();

        $pgQuestions = $questions->filter(fn (Question $question): bool => $question->tipe !== 'essay');
        $correctWeight = 0.0;
        if ($grade->jawaban_benar !== null && $pgQuestions->isNotEmpty()) {
            $correctWeight = (float) $grade->jawaban_benar * ($pgQuestions->sum('bobot') / max(1, $pgQuestions->count()));
        }

        $essayWeight = (float) $essayQuestions->sum('bobot');
        $totalWeight = (float) $pgQuestions->sum('bobot') + $essayWeight;

        if ($essayScore === null) {
            // Guru membatalkan koreksi: kembali ke status menunggu esai.
            $grade->nilai = $pgQuestions->isEmpty() ? null : ($totalWeight > 0 ? round(($correctWeight / $totalWeight) * 100, 2) : null);
            $grade->nilai_esai = null;
            $grade->catatan_esai = $note;
            $grade->esai_pending = true;
            $grade->lulus = ($grade->kkm !== null && $grade->nilai !== null) ? $grade->nilai >= $grade->kkm : null;
        } else {
            $earned = $correctWeight + ($essayScore / 100) * $essayWeight;
            $final = $totalWeight > 0 ? round(($earned / $totalWeight) * 100, 2) : 0.0;
            $grade->nilai = $final;
            $grade->nilai_esai = $essayScore;
            $grade->catatan_esai = $note;
            $grade->esai_pending = false;
            $grade->lulus = $grade->kkm !== null ? $final >= $grade->kkm : null;
        }

        $grade->save();
        $attempt->update(['nilai_akhir' => $grade->nilai]);
        $this->event($attempt, 'graded_essay', $essayScore === null
            ? 'Koreksi esai dibatalkan, menunggu pemeriksaan ulang.'
            : 'Esai dikoreksi dengan nilai '.number_format($essayScore, 2, ',', '.').'.');

        return ['status' => 200, 'message' => 'Nilai esai disimpan.', 'data' => $this->payload($attempt->fresh())];
    }

    /** @return array{status:int,message:string,code?:string,data?:mixed} */
    public function terminate(Attempt $attempt, string $reason): array
    {
        if ($attempt->status !== 'berjalan') {
            return ['status' => 409, 'message' => 'Attempt sudah tidak aktif.', 'code' => 'ATTEMPT_CLOSED'];
        }

        $attempt->update(['status' => 'dibatalkan', 'alasan_berhenti' => $reason, 'dihentikan_at' => now()]);
        $this->event($attempt, 'terminated', $reason);

        return ['status' => 200, 'message' => 'Attempt dihentikan.', 'data' => $this->payload($attempt->fresh())];
    }

    /** @return array{status:int,message:string,code?:string,data?:mixed} */
    public function warning(Attempt $attempt): array
    {
        if ($attempt->status !== 'berjalan') {
            return ['status' => 409, 'message' => 'Attempt sudah tidak aktif.', 'code' => 'ATTEMPT_CLOSED'];
        }

        $attempt->increment('warnings');
        $attempt->refresh();
        $this->event($attempt, 'warning', 'Peringatan anti-curang ke-'.$attempt->warnings.'.');

        if ($attempt->warnings >= 3) {
            return $this->terminate($attempt, 'Ujian dihentikan setelah tiga peringatan anti-curang.');
        }

        return ['status' => 200, 'message' => 'Peringatan dicatat.', 'data' => ['warnings' => $attempt->warnings]];
    }

    public function generateCode(Exam $exam, int $length = 6): string
    {
        $characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($index = 0; $index < $length; $index++) {
            $code .= $characters[random_int(0, strlen($characters) - 1)];
        }

        ExamCode::query()->updateOrCreate(['exam_id' => $exam->getKey()], ['code' => $code, 'is_active' => true]);
        $exam->update(['butuh_kode' => true]);

        return $code;
    }

    public function unlock(Exam $exam, Student $student, string $code): bool
    {
        $examCode = ExamCode::query()->where('exam_id', $exam->getKey())->where('is_active', true)->first();
        if (! $examCode || ! hash_equals(strtoupper($examCode->code), strtoupper(trim($code)))) {
            return false;
        }

        ExamUnlock::query()->updateOrCreate(['exam_id' => $exam->getKey(), 'student_id' => $student->getKey()], ['unlocked_at' => now()]);

        return true;
    }

    private function expired(Attempt $attempt): bool
    {
        $attempt->loadMissing('exam');
        $deadline = $attempt->dimulai_at->copy()->addMinutes($attempt->exam->durasi_menit);
        if (! $attempt->exam->admin_override && $attempt->exam->waktu_selesai && $attempt->exam->waktu_selesai->lessThan($deadline)) {
            $deadline = $attempt->exam->waktu_selesai;
        }

        return now()->greaterThanOrEqualTo($deadline);
    }

    private function event(Attempt $attempt, string $type, string $message): void
    {
        $attempt->loadMissing('exam');
        ExamEvent::query()->create([
            'teacher_id' => $attempt->exam->teacher_id,
            'exam_id' => $attempt->exam_id,
            'attempt_id' => $attempt->getKey(),
            'student_id' => $attempt->student_id,
            'type' => $type,
            'message' => $message,
            'created_at' => now(),
        ]);
    }
}
