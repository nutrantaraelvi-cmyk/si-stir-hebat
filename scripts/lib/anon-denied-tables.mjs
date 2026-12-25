// Semua tabel di schema public yang harus menolak akun anonim. Dipakai
// check-supabase.mjs; tests/anon-table-check.test.mjs gagal bila sebuah migration
// menambah tabel tanpa mencatatnya di sini.
export const anonDeniedTables = [
  'profiles', 'announcements', 'school_settings', 'academic_years', 'semesters', 'subjects',
  'school_classes', 'teachers', 'students', 'class_enrollments', 'teacher_assignments',
  'attendance_sessions', 'attendance_records', 'attendance_changes', 'attendance_imports',
  'teaching_journals', 'parent_student_relationships', 'account_relationship_events',
  'teaching_modules', 'teaching_module_events', 'academic_supervisions', 'academic_supervision_events',
  'class_materials', 'task_submissions', 'task_feedback', 'task_feedback_events',
  'assessments', 'assessment_results', 'assessment_result_events',
  'lesson_schedules', 'lesson_schedule_events', 'schedule_proposals',
  'habit_records', 'habit_events', 'habit_catalog', 'guardian_absence_reports', 'notifications', 'school_documents',
  'document_categories', 'document_versions', 'document_reviews', 'school_document_events',
  'teacher_attendance', 'teacher_attendance_corrections', 'teacher_attendance_events',
  'communication_messages', 'profile_role_changes', 'account_identity_verifications', 'security_audit_events',
  'student_data_change_requests', 'student_data_change_events', 'client_errors',
  'grading_settings', 'retention_policies', 'teacher_attendance_status_types', 'teacher_document_types',
  'school_calendar_events', 'deletion_requests',
]

const probeColumns = {
  account_identity_verifications: 'profile_id',
  document_categories: 'key',
  habit_catalog: 'habit_key',
  parent_student_relationships: 'student_id',
  retention_policies: 'category',
  teacher_attendance_status_types: 'code',
}

// Kolom yang diminta ke Data API. PostgREST harus mengenalinya agar yang diuji izinnya.
export const probeColumn = table => probeColumns[table] ?? 'id'
