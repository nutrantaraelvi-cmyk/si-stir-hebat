import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../components/auth/auth-context'
import { supabase } from '../../lib/supabase'
import { fetchOwnRole } from '../../components/auth/use-own-role'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { ReferenceNotice } from '../../components/ui/ReferenceNotice'
import { createCsv, downloadCsv } from '../../utils/csv'
import { canReadAttendance, canWriteAttendance, isStudent, isTeacher } from '../../utils/permissions'
import { schoolToday } from '../../utils/date'
import { LATE_REASON_MAX, earliestEntryDate, isLateEntry, validateEntryDate } from '../../utils/late-entry'
import { attendanceLabels, attendanceSummary, keepMarks, prepareAttendanceChanges, unsavedMarks, type AttendanceChange, type AttendanceDraft, type AttendanceRecord } from './attendance-model'
import { AttendanceImport } from './AttendanceImport'
import { AttendanceReport } from './AttendanceReport'
import { OfflineAttendanceQueue } from './OfflineAttendanceQueue'
import { enqueueAttendance, isNetworkFailure } from './offline-queue'
import { AttendanceHistory, type AttendanceHistoryItem } from './AttendanceHistory'
import { AttendanceRosterTable } from './AttendanceRosterTable'
import { alasanSusulan, buatSesiAbsensi, daftarCatatanSesi, daftarSesiAbsensi, kelasPenugasanGuru, muatReferensiKelas, riwayatPerubahanAbsensi, simpanAbsensi, type AttendanceSession, type ClassChoice } from './api/student-attendance'
import '../../styles/features/attendance/Attendance.css'

type Session = AttendanceSession
type History = AttendanceHistoryItem
const noMarks: { marks: AttendanceDraft; overtaken: string[] } = { marks: {}, overtaken: [] }

export function Attendance() {
  const { session } = useAuth()
  return session ? <AttendanceWorkspace key={session.user.id} userId={session.user.id}/> : null
}

function AttendanceWorkspace({ userId }: { userId: string }) {
  const [queueVersion, setQueueVersion] = useState(0)
  const [role, setRole] = useState<string | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [classes, setClasses] = useState<ClassChoice[]>([])
  const [years, setYears] = useState<Record<string, string>>({})
  const [allowedClasses, setAllowedClasses] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [selected, setSelected] = useState('')
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [history, setHistory] = useState<History[]>([])
  const [sessionReason, setSessionReason] = useState('')
  const [recordsLoading, setRecordsLoading] = useState(false)
  const [recordsError, setRecordsError] = useState('')
  const [recordsAttempt, setRecordsAttempt] = useState(0)
  // `marks` hanya berisi tanda yang berbeda dari data tersimpan.
  const [{ marks: draft, overtaken }, setDraft] = useState(noMarks)
  const [saveError, setSaveError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmChanges, setConfirmChanges] = useState<AttendanceChange[] | null>(null)
  const [newClass, setNewClass] = useState('')
  const [pickedDate, setPickedDate] = useState('')
  const [lateReason, setLateReason] = useState('')
  const [confirmCreate, setConfirmCreate] = useState(false)
  const [referencesTruncated, setReferencesTruncated] = useState(false)
  const [historyTruncated, setHistoryTruncated] = useState(false)
  // Kosong berarti hari ini, sehingga halaman yang dibuka melewati tengah malam tidak membuat sesi kemarin.
  const heldOn = pickedDate || schoolToday()
  const late = isLateEntry(heldOn)
  const allowed = canReadAttendance(role)
  const current = sessions.find(item => item.id === selected)
  const canWrite = canWriteAttendance(role) && Boolean(current && allowedClasses.includes(current.class_id))
  const dirty = Object.keys(draft).length > 0

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setAllowedClasses([])
    setReferencesTruncated(false)
    async function load() {
      try {
        if (!supabase) throw new Error('configuration')
        const client = supabase
        const nextRole = await fetchOwnRole(client, userId)
        if (!active) return
        setRole(nextRole)
        if (!canReadAttendance(nextRole)) return
        const [sessionPage, references] = await Promise.all([daftarSesiAbsensi(client, page), muatReferensiKelas(client)])
        if (!active) return
        setClasses(references.classes)
        setReferencesTruncated(references.truncated)
        setYears(references.years)
        setSessions(sessionPage.items)
        setHasNext(sessionPage.hasMore)
        setSelected(previous => sessionPage.items.some(item => item.id === previous) ? previous : sessionPage.items[0]?.id ?? '')
        if (isTeacher(nextRole)) {
          const assignments = await kelasPenugasanGuru(client, userId)
          if (active) {
            if (assignments.truncated) setReferencesTruncated(true)
            setAllowedClasses(assignments.classIds)
          }
        }
      } catch (failure) {
        if (active) setError(typeof failure === 'object' && failure && 'code' in failure && failure.code === 'PGRST205' ? 'Layanan absensi sedang disiapkan. Hubungi pengelola aplikasi.' : 'Absensi belum dapat dimuat. Periksa koneksi atau coba lagi.')
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [userId,page,attempt])

  useEffect(() => {
    let active = true
    // Muat ulang sesi yang sama (antrean luring terkirim) tidak mencabut tabel yang sedang diisi guru.
    setRecords(previous => previous[0]?.session_id === selected ? previous : [])
    setHistory([]); setSessionReason(''); setRecordsError(''); setConfirmChanges(null); setHistoryTruncated(false)
    if (!selected) return
    setRecordsLoading(true)
    async function load() {
      try {
        if (!supabase) throw new Error('configuration')
        const data = await daftarCatatanSesi(supabase, selected)
        if (!active) return
        setRecords(data)
        // Konfirmasi yang dibuka selama pemuatan masih memegang revisi lama.
        setConfirmChanges(null)
        setDraft(previous => {
          const kept = keepMarks(data, previous.marks, userId)
          // Pemberitahuan bertahan walau daftar dimuat ulang lagi sebelum sempat dibaca.
          return { marks: kept.marks, overtaken: [...new Set([...previous.overtaken, ...kept.overtaken])] }
        })
        if (!isStudent(role) && data.length) {
          const [audit, reason] = await Promise.all([riwayatPerubahanAbsensi(supabase, data.map(record => record.id)), alasanSusulan(supabase, selected)])
          if (active) {
            setSessionReason(reason)
            setHistory(audit.items)
            setHistoryTruncated(audit.truncated)
          }
        }
      } catch { if (active) setRecordsError('Daftar hadir atau riwayat belum dapat dimuat. Silakan coba lagi.') }
      finally { if (active) setRecordsLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [selected,recordsAttempt,role,userId])

  const refreshAfterSync = useCallback(() => { setMessage(''); setSaveError(''); setRecordsAttempt(value => value + 1) }, [])
  function reloadRecords() {
    setRecords([]); setDraft(noMarks); setSaveError(''); setRecordsLoading(true); setRecordsAttempt(value => value + 1)
  }
  function discardChanges() {
    if (dirty && !window.confirm('Perubahan belum disimpan. Buang perubahan dan lanjutkan?')) return false
    setDraft(noMarks); setSaveError('')
    return true
  }
  function askSave() {
    const prepared = prepareAttendanceChanges(records,draft)
    setSaveError(prepared.error)
    if (!prepared.error) setConfirmChanges(prepared.changes)
  }
  async function save() {
    if (!supabase || !canWrite || !confirmChanges || saving) return
    setSaving(true); setSaveError(''); setMessage('')
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw new TypeError('offline')
      const data = await simpanAbsensi(supabase, selected, confirmChanges)
      setConfirmChanges(null)
      setMessage(`${data} catatan kehadiran berhasil disimpan.`)
      reloadRecords()
    } catch (failure) {
      const offline = failure instanceof TypeError || isNetworkFailure(failure as { code?: unknown; message?: unknown })
      if (offline && current) {
        try {
          enqueueAttendance(userId, { sessionId: selected, sessionLabel: `${current.held_on} · ${classLabel(current.class_id)}`, changes: confirmChanges })
          setConfirmChanges(null)
          setQueueVersion(value => value + 1)
          setMessage(`${confirmChanges.length} perubahan disimpan di perangkat dan belum tersinkron. Data akan dikirim otomatis saat koneksi kembali.`)
          return
        } catch (queueFailure) {
          setConfirmChanges(null)
          setSaveError(queueFailure instanceof Error ? queueFailure.message : 'Absensi belum tersimpan di perangkat.')
          return
        }
      }
      setConfirmChanges(null)
      const conflict = typeof failure === 'object' && failure && 'code' in failure && failure.code === '40001'
      // Daftar dimuat ulang tanpa membuang tanda; hanya siswa yang diubah orang lain yang dilepas.
      if (conflict) setRecordsAttempt(value => value + 1)
      setSaveError(conflict ? 'Data telah diubah pada sesi lain, jadi belum ada yang tersimpan. Daftar dimuat ulang; periksa tanda Anda, lalu simpan lagi.' : 'Absensi belum tersimpan. Periksa izin penugasan, status, dan alasan koreksi, lalu coba lagi.')
    } finally { setSaving(false) }
  }
  function askCreate() {
    const invalid = validateEntryDate(heldOn, lateReason)
    setSaveError(invalid)
    if (!invalid) setConfirmCreate(true)
  }
  async function createSession() {
    if (!supabase || !isTeacher(role) || !allowedClasses.includes(newClass) || saving || !discardChanges()) return
    setSaving(true); setSaveError(''); setMessage('')
    try {
      const sessionId = await buatSesiAbsensi(supabase, newClass, heldOn, late ? lateReason.trim() : '')
      setConfirmCreate(false); setSelected(sessionId); setPage(0); setAttempt(value => value+1)
      setPickedDate(''); setLateReason('')
      setMessage('Sesi ' + (late ? `susulan ${heldOn}` : 'hari ini') + ' dibuat. Seluruh peserta masih berstatus belum diisi.')
    } catch (failure) {
      setConfirmCreate(false)
      setSaveError(typeof failure === 'object' && failure && 'code' in failure && failure.code === '23505' ? 'Sesi kelas pada tanggal itu sudah ada. Pilih sesi tersebut pada daftar.' : 'Sesi belum dapat dibuat. Pastikan kelas memiliki siswa aktif, tanggalnya masuk kalender tahun ajaran, dan penugasan Anda masih berlaku.')
    } finally { setSaving(false) }
  }
  function classLabel(id: string) {
    const classroom = classes.find(item => item.id===id)
    return classroom ? `${classroom.name} · ${years[classroom.academic_year_id] ?? ''}` : 'Kelas tidak tersedia'
  }
  function exportRecords() {
    if(!current) return
    downloadCsv(`absensi-${current?.held_on ?? 'kelas'}.csv`,createCsv(['Kelas','Tanggal','Kode siswa','Nama','Status'],records.map(record => [classLabel(current!.class_id),current!.held_on,record.student_code,record.student_name,record.status ? attendanceLabels[record.status] : 'Belum diisi'])))
  }
  const summary = attendanceSummary(records)
  const overtakenNames = records.filter(record => overtaken.includes(record.id)).map(record => record.student_name)

  return <section className="board attendance"><div className="board-heading"><div><div className="eyebrow">KEHADIRAN SEKOLAH</div><h1>Absensi</h1><p>Sesi harian kelas dan catatan kehadiran yang dapat Anda akses.</p></div><Link to="/dashboard">Dashboard</Link></div>
    {message && <p className="status" role="status">{message}</p>}
    <ReferenceNotice truncated={referencesTruncated}/>
    {canWriteAttendance(role) && <OfflineAttendanceQueue userId={userId} version={queueVersion} onSynced={refreshAfterSync}/>}
    {saveError && <ErrorNotice>{saveError}</ErrorNotice>}
    {overtakenNames.length > 0 && <ErrorNotice>Tanda untuk {overtakenNames.join(', ')} tidak dipakai karena catatannya baru diubah pengguna lain. Periksa status terbarunya, lalu tandai lagi bila masih perlu.</ErrorNotice>}
    {loading ? <LoadingState/> : error ? <ErrorNotice onRetry={() => setAttempt(value => value+1)}>{error}</ErrorNotice> : !allowed ? <EmptyState>Anda belum memiliki akses absensi. Akses orang tua menunggu relasi wali yang terverifikasi.</EmptyState> : <>
      <AttendanceReport classes={classes.map(item=>({id:item.id,label:classLabel(item.id)}))}/>
      {isTeacher(role) && <div className="announcement-editor"><h2>Mulai absensi</h2><p>Peserta mengikuti anggota kelas aktif saat sesi dibuat; tidak ada status hadir otomatis. Bila internet mati, sesi bisa disusulkan sampai 3 hari dengan alasan.</p>
        <label htmlFor="attendance-date">Tanggal sesi</label><input id="attendance-date" type="date" min={earliestEntryDate()} max={schoolToday()} value={heldOn} disabled={saving || confirmCreate} onChange={event=>setPickedDate(event.target.value)}/>
        {late && <><label htmlFor="attendance-late-reason">Alasan susulan</label><textarea id="attendance-late-reason" rows={2} maxLength={LATE_REASON_MAX} value={lateReason} disabled={saving || confirmCreate} onChange={event=>setLateReason(event.target.value)} placeholder="Contoh: internet sekolah mati seharian."/></>}
        <label htmlFor="attendance-class">Kelas penugasan</label><select id="attendance-class" value={newClass} disabled={saving || confirmCreate || dirty} onChange={event=>setNewClass(event.target.value)}><option value="">Pilih kelas</option>{classes.filter(item=>item.is_active && allowedClasses.includes(item.id)).map(item=><option key={item.id} value={item.id}>{classLabel(item.id)}</option>)}</select>
        {!allowedClasses.length && <p className="help">Belum ada penugasan aktif yang terhubung dengan akun Anda.</p>}
        {confirmCreate ? <div role="alertdialog" aria-modal="false" aria-labelledby="create-attendance"><h3 id="create-attendance">{late ? `Buat sesi susulan ${heldOn} dengan peserta aktif kelas ini?` : 'Buat sesi dengan peserta aktif kelas ini?'}</h3><button className="button" disabled={saving} onClick={()=>void createSession()}>Ya, buat sesi</button><button className="button secondary" disabled={saving} onClick={()=>setConfirmCreate(false)}>Batal</button></div> : <button className="button" disabled={!newClass || saving || dirty} onClick={askCreate}>{late ? 'Mulai sesi susulan' : 'Mulai sesi hari ini'}</button>}
      </div>}
      {!sessions.length ? <EmptyState>Belum ada sesi absensi yang dapat ditampilkan.</EmptyState> : <><label htmlFor="attendance-session">Sesi absensi</label><select className="session-picker" id="attendance-session" value={selected} disabled={saving || Boolean(confirmChanges)} onChange={event=>{ if(discardChanges()) { setSelected(event.target.value); setMessage('') } }}>{sessions.map(item=><option key={item.id} value={item.id}>{item.held_on} · {classLabel(item.class_id)}</option>)}</select>
        <nav className="pagination" aria-label="Halaman sesi absensi"><button disabled={page===0 || saving} onClick={()=>{ if(discardChanges()) setPage(value=>value-1) }}>Sebelumnya</button><span>Halaman {page+1}</span><button disabled={!hasNext || saving} onClick={()=>{ if(discardChanges()) setPage(value=>value+1) }}>Berikutnya</button></nav>
        {recordsLoading && !records.length ? <LoadingState>Memuat daftar hadir…</LoadingState> : recordsError ? <ErrorNotice onRetry={()=>setRecordsAttempt(value=>value+1)}>{recordsError}</ErrorNotice> : !records.length ? <EmptyState>Tidak ada catatan yang dapat ditampilkan untuk akun Anda.</EmptyState> : <>
          {sessionReason && <p className="help">Sesi susulan. Alasan: {sessionReason}</p>}
          <h2>Rekap data yang dapat Anda akses</h2><div className="attendance-summary">{Object.entries(attendanceLabels).map(([key,label])=><span key={key}>{label}: <strong>{summary[key as keyof typeof attendanceLabels]}</strong></span>)}<span>Belum diisi: <strong>{summary.unmarked}</strong></span></div>
          <div className="actions"><button className="refresh-button" onClick={exportRecords} disabled={saving}>Ekspor data tersimpan (CSV)</button><button className="refresh-button" disabled={saving} onClick={()=>{ if(discardChanges()) reloadRecords() }}>Muat ulang absensi</button></div>
          <AttendanceRosterTable heldOn={current?.held_on} records={records} draft={draft} canWrite={canWrite} locked={saving || Boolean(confirmChanges)} onDraft={next=>{ const marks=unsavedMarks(records,next); setDraft(previous=>({marks,overtaken:previous.overtaken.filter(id=>!marks[id])})) }}/>
          {canWrite && (confirmChanges ? <div className="confirm-panel" role="alertdialog" aria-modal="false" aria-labelledby="save-attendance"><h3 id="save-attendance">Simpan {confirmChanges.length} perubahan?</h3><p>Perubahan dan pelakunya akan tercatat. Jika satu catatan gagal, seluruh perubahan ini tidak disimpan.</p><div className="actions"><button className="button" disabled={saving} onClick={()=>void save()}>{saving ? 'Menyimpan…' : 'Ya, simpan absensi'}</button><button className="button secondary" disabled={saving} onClick={()=>setConfirmChanges(null)}>Batal</button></div></div> : <button className="button" disabled={saving || !dirty} onClick={askSave}>Simpan absensi</button>)}
          {!isStudent(role) && current && <AttendanceImport key={`${selected}:${recordsAttempt}`} sessionId={selected} sessionLabel={`${current.held_on} · ${classLabel(current.class_id)}`} sessionDate={current.held_on} records={records} canWrite={canWrite} hasDraftChanges={dirty} busy={saving} onBusyChange={setSaving} onImported={count=>{setMessage(`${count} catatan kehadiran berhasil diimpor.`);reloadRecords()}}/>}
          {!isStudent(role) && <AttendanceHistory history={history} records={records} truncated={historyTruncated}/>}
        </>}
      </>}
    </>}
  </section>
}
