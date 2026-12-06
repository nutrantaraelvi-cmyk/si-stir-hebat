import type { ReactNode } from 'react'
import { schoolToday } from '../../utils/date'
import { followUp } from './supervision-labels'
import { indicators, scores, type Session, type Teacher } from './supervision-model'

type Props = { current?: Session; isDraft: boolean; teachers: Teacher[]; autosaveStatus: ReactNode }

export function SupervisionStageFields({ current, isDraft, teachers, autosaveStatus }: Props) {
  return <>
            {isDraft && <>
              <label htmlFor="teacher_id">Guru</label>
              <select id="teacher_id" name="teacher_id" defaultValue="" required>
                <option value="">Pilih guru</option>
                {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
              </select>
            </>}
            {(!current || current.stage === 1) && <>
              <label htmlFor="scheduled_on">Tanggal observasi</label>
              <input id="scheduled_on" name="scheduled_on" type="date" required defaultValue={current?.scheduled_on ?? schoolToday()} />
              <label htmlFor="focus">Fokus observasi</label>
              <input id="focus" name="focus" maxLength={500} required defaultValue={current?.focus} />
              <Notes name="preparation" label="Diskusi awal dan persiapan" value={current?.preparation} />
            </>}
            {current?.stage === 2 && <>
              <p>Indikator dan skala berikut masih berupa usulan untuk ditinjau sekolah.</p>
              {autosaveStatus}
              {Object.entries(indicators).map(([key, label]) => <div key={key}>
                <label htmlFor={key}>{label}</label>
                <select name={key} id={key} defaultValue={current[key as keyof typeof indicators] ?? ''}>
                  <option value="">Belum dinilai</option>
                  {scores.map((score, index) => <option key={score} value={index + 1}>{index + 1} · {score}</option>)}
                </select>
              </div>)}
              <Notes name="observation_notes" label="Catatan observasi" value={current.observation_notes} />
            </>}
            {current?.stage === 3 && <>
              <Notes name="reflection" label="Refleksi guru" value={current.reflection} />
              <Notes name="feedback" label="Hasil diskusi dan umpan balik" value={current.feedback} />
              <Notes name="follow_up_plan" label="Rencana tindak lanjut yang disepakati" value={current.follow_up_plan} />
              <label htmlFor="target_on">Target tanggal tindak lanjut</label>
              <input name="target_on" id="target_on" type="date" min={current.scheduled_on} defaultValue={current.target_on ?? ''} />
            </>}
            {current?.stage === 4 && <>
              <p>Rencana tindak lanjut: {current.follow_up_plan}</p>
              <p>Target: {current.target_on}</p>
              <label htmlFor="follow_up_status">Status tindak lanjut</label>
              <select name="follow_up_status" id="follow_up_status" defaultValue={current.follow_up_status}>
                {Object.entries(followUp).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <Notes name="follow_up_evaluation" label="Evaluasi tindak lanjut" value={current.follow_up_evaluation} />
            </>}
  </>
}

function Notes({ name, label, value }: { name: string; label: string; value?: string }) {
  return <>
    <label htmlFor={name}>{label}</label>
    <textarea id={name} name={name} defaultValue={value} maxLength={4000} />
  </>
}
