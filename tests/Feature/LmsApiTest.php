<?php

use App\Models\Assignment;
use App\Models\Exam;
use App\Models\Material;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Submission;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);

test('student dashboard counts only visible materials and available exams', function () {
    $teacherUser = User::factory()->create(['role' => 'guru']);
    $teacher = Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru Dashboard']);
    $class = SchoolClass::query()->create(['nama' => 'XI Dashboard', 'tingkat' => 11, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'DSH', 'nama' => 'Dashboard']);
    $studentUser = User::factory()->create(['role' => 'siswa']);
    $student = Student::query()->create(['user_id' => $studentUser->getKey(), 'nisn' => '9000000099', 'nama' => 'Siswa Dashboard', 'class_id' => $class->getKey()]);

    foreach ([null, now()->subDay(), now()->addWeek()] as $index => $scheduledAt) {
        Material::query()->create([
            'teacher_id' => $teacher->getKey(),
            'subject_id' => $subject->getKey(),
            'class_id' => $class->getKey(),
            'judul' => 'Materi '.$index,
            'tipe' => 'teks',
            'deskripsi' => 'Isi',
            'is_published' => true,
            'tanggal_tampil' => $scheduledAt,
        ]);
    }

    Exam::query()->create(['teacher_id' => $teacher->getKey(), 'judul' => 'Ujian Siap', 'durasi_menit' => 30, 'is_active' => true, 'is_approved' => true, 'acak_soal' => false,
        'waktu_mulai' => now()->subHour(), 'waktu_selesai' => now()->addHour()])
        ->questions()->create(['tipe' => 'pg', 'pertanyaan' => 'Soal?', 'opsi' => ['A' => 'a', 'B' => 'b'], 'kunci_jawaban' => 'A', 'bobot' => 1]);
    Exam::query()->create(['teacher_id' => $teacher->getKey(), 'judul' => 'Ujian Draf', 'durasi_menit' => 30, 'is_active' => true, 'is_approved' => false, 'acak_soal' => false]);
    Exam::query()->create(['teacher_id' => $teacher->getKey(), 'judul' => 'Ujian Nanti', 'durasi_menit' => 30, 'is_active' => true, 'is_approved' => true, 'acak_soal' => false,
        'waktu_mulai' => now()->addDay()]);

    Sanctum::actingAs($studentUser);
    $this->getJson('/api/v1/siswa/dashboard')
        ->assertOk()
        ->assertJsonPath('data.stats.materials', 2)
        ->assertJsonPath('data.stats.exams_available', 1);
});

test('teacher publishes LMS content and student submits one assignment', function () {
    Storage::fake('local');
    Storage::fake('public');
    $teacherUser = User::factory()->create(['role' => 'guru']);
    $teacher = Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru Test']);
    $class = SchoolClass::query()->create(['nama' => 'X Test', 'tingkat' => 10, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'TST', 'nama' => 'Testing']);
    $studentUser = User::factory()->create(['role' => 'siswa']);
    $student = Student::query()->create(['user_id' => $studentUser->getKey(), 'nisn' => '9000000001', 'nama' => 'Siswa Test', 'class_id' => $class->getKey()]);

    Sanctum::actingAs($teacherUser);
    $materialId = $this->postJson('/api/v1/guru/materials', [
        'judul' => 'Materi Test',
        'tipe' => 'teks',
        'deskripsi' => 'Isi materi',
        'class_id' => $class->getKey(),
        'subject_id' => $subject->getKey(),
        'is_published' => true,
    ])->assertCreated()->json('data.id');

    $assignment = Assignment::query()->create([
        'teacher_id' => $teacher->getKey(),
        'subject_id' => $subject->getKey(),
        'class_id' => $class->getKey(),
        'judul' => 'Tugas Test',
        'is_published' => true,
    ]);

    Sanctum::actingAs($studentUser);
    $this->getJson('/api/v1/siswa/materials')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/siswa/assignments/'.$assignment->getKey())->assertOk()->assertJsonPath('data.judul', 'Tugas Test');
    $this->post('/api/v1/siswa/assignments/'.$assignment->getKey().'/submissions', [
        'file' => UploadedFile::fake()->create('jawaban.pdf', 10, 'application/pdf'),
        'catatan' => 'Keterangan',
    ])->assertCreated();
    $this->postJson('/api/v1/siswa/assignments/'.$assignment->getKey().'/submissions', [
        'file_url' => 'https://example.test/second.pdf',
    ])->assertStatus(409)->assertJsonPath('code', 'ALREADY_SUBMITTED');
    $this->getJson('/api/v1/siswa/grades')->assertOk();

    Sanctum::actingAs($teacherUser);
    $this->post('/api/v1/guru/materials/'.$materialId.'/file', [
        'file' => UploadedFile::fake()->create('materi.pdf', 10, 'application/pdf'),
    ])->assertOk();
});

test('teacher submission download returns a temporary signed URL', function () {
    Storage::fake('local');
    $teacherUser = User::factory()->create(['role' => 'guru']);
    $teacher = Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru File']);
    $class = SchoolClass::query()->create(['nama' => 'X File', 'tingkat' => 10, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'FIL', 'nama' => 'File']);
    $studentUser = User::factory()->create(['role' => 'siswa']);
    $student = Student::query()->create(['user_id' => $studentUser->getKey(), 'nisn' => '9000000002', 'nama' => 'Siswa File', 'class_id' => $class->getKey()]);
    $assignment = Assignment::query()->create([
        'teacher_id' => $teacher->getKey(), 'subject_id' => $subject->getKey(), 'class_id' => $class->getKey(),
        'judul' => 'Tugas File', 'is_published' => true,
    ]);
    $path = 'tugas/'.$student->getKey().'/'.$assignment->getKey().'/jawaban.pdf';
    Storage::disk('local')->put($path, 'content');
    $submission = Submission::query()->create([
        'assignment_id' => $assignment->getKey(), 'student_id' => $student->getKey(),
        'file_path' => $path, 'file_name' => 'jawaban.pdf', 'status' => 'dikumpulkan', 'dikumpulkan_at' => now(),
    ]);

    Sanctum::actingAs($teacherUser);
    $download = $this->getJson('/api/v1/guru/submissions/'.$submission->getKey().'/download')
        ->assertOk()
        ->assertJsonPath('data.expires_at', fn ($value): bool => is_string($value))
        ->assertJsonPath('data.url', fn ($value): bool => str_contains($value, 'signature='));
    $this->get($download->json('data.url'))->assertOk();
});

test('publishing LMS content without a class and subject is rejected', function () {
    $teacherUser = User::factory()->create(['role' => 'guru']);
    Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru Scope']);
    $class = SchoolClass::query()->create(['nama' => 'XII Scope', 'tingkat' => 12, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'SCP', 'nama' => 'Scope']);

    Sanctum::actingAs($teacherUser);
    $this->postJson('/api/v1/guru/materials', [
        'judul' => 'Materi Tanpa Kelas', 'tipe' => 'teks', 'is_published' => true,
    ])->assertStatus(422)->assertJsonPath('code', 'PUBLISHED_SCOPE_REQUIRED');
    $this->postJson('/api/v1/guru/assignments', [
        'judul' => 'Tugas Tanpa Kelas', 'is_published' => true,
    ])->assertStatus(422)->assertJsonPath('code', 'PUBLISHED_SCOPE_REQUIRED');

    $materialId = $this->postJson('/api/v1/guru/materials', [
        'judul' => 'Materi Draft', 'tipe' => 'teks', 'is_published' => false,
    ])->assertCreated()->json('data.id');
    $assignmentId = $this->postJson('/api/v1/guru/assignments', [
        'judul' => 'Tugas Draft', 'is_published' => false,
    ])->assertCreated()->json('data.id');

    $this->patchJson('/api/v1/guru/materials/'.$materialId, ['is_published' => true])
        ->assertStatus(422)->assertJsonPath('code', 'PUBLISHED_SCOPE_REQUIRED');
    $this->patchJson('/api/v1/guru/assignments/'.$assignmentId, ['is_published' => true])
        ->assertStatus(422)->assertJsonPath('code', 'PUBLISHED_SCOPE_REQUIRED');

    $this->patchJson('/api/v1/guru/materials/'.$materialId, [
        'is_published' => true, 'class_id' => $class->getKey(), 'subject_id' => $subject->getKey(),
    ])->assertOk()->assertJsonPath('data.is_published', true);
    $this->patchJson('/api/v1/guru/assignments/'.$assignmentId, [
        'is_published' => true, 'class_id' => $class->getKey(), 'subject_id' => $subject->getKey(),
    ])->assertOk()->assertJsonPath('data.is_published', true);
});

test('student assignment payload includes its class name', function () {
    $teacherUser = User::factory()->create(['role' => 'guru']);
    $teacher = Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru Kelas']);
    $class = SchoolClass::query()->create(['nama' => 'XI TKJ 2', 'tingkat' => 11, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'KLS', 'nama' => 'Kelas']);
    $studentUser = User::factory()->create(['role' => 'siswa']);
    Student::query()->create(['user_id' => $studentUser->getKey(), 'nisn' => '9000000004', 'nama' => 'Siswa Kelas', 'class_id' => $class->getKey()]);
    $assignment = Assignment::query()->create([
        'teacher_id' => $teacher->getKey(), 'subject_id' => $subject->getKey(), 'class_id' => $class->getKey(),
        'judul' => 'Tugas Kelas', 'is_published' => true,
    ]);

    Sanctum::actingAs($studentUser);
    $this->getJson('/api/v1/siswa/assignments')
        ->assertOk()
        ->assertJsonPath('data.0.school_class.nama', 'XI TKJ 2');
    $this->getJson('/api/v1/siswa/assignments/'.$assignment->getKey())
        ->assertOk()
        ->assertJsonPath('data.school_class.nama', 'XI TKJ 2');
});

test('scheduled material is hidden from students until its release time', function () {
    $teacherUser = User::factory()->create(['role' => 'guru']);
    $teacher = Teacher::query()->create(['user_id' => $teacherUser->getKey(), 'nama' => 'Guru Jadwal']);
    $class = SchoolClass::query()->create(['nama' => 'XI Jadwal', 'tingkat' => 11, 'tahun_ajaran' => '2026/2027']);
    $subject = Subject::query()->create(['kode' => 'JDW', 'nama' => 'Jadwal']);
    $studentUser = User::factory()->create(['role' => 'siswa']);
    Student::query()->create(['user_id' => $studentUser->getKey(), 'nisn' => '9000000003', 'nama' => 'Siswa Jadwal', 'class_id' => $class->getKey()]);

    Sanctum::actingAs($teacherUser);
    $materialId = $this->postJson('/api/v1/guru/materials', [
        'judul' => 'Materi Terjadwal',
        'tipe' => 'teks',
        'deskripsi' => 'Belum boleh dibaca.',
        'class_id' => $class->getKey(),
        'subject_id' => $subject->getKey(),
        'is_published' => true,
        'tanggal_tampil' => now()->addDay()->toISOString(),
    ])->assertCreated()->assertJsonPath('data.judul', 'Materi Terjadwal')->json('data.id');

    Sanctum::actingAs($studentUser);
    $this->getJson('/api/v1/siswa/materials')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/v1/siswa/materials/'.$materialId)->assertNotFound();

    $this->travel(2)->days();

    $this->getJson('/api/v1/siswa/materials')->assertOk()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.school_class.nama', 'XI Jadwal');
    $this->getJson('/api/v1/siswa/materials/'.$materialId)->assertOk()
        ->assertJsonPath('data.judul', 'Materi Terjadwal')
        ->assertJsonPath('data.school_class.nama', 'XI Jadwal');
});
