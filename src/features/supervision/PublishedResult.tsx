import { followUp } from './supervision-labels'
import { indicators, type Session } from './supervision-model'

export function PublishedResult({ session }: { session: Session }) {
  return <article className="announcement-editor">
    <h2>{session.focus}</h2>
    <p>{session.scheduled_on} · {session.teachers?.name ?? 'Guru'}</p>
    <h3>Observasi</h3>
    <dl>{Object.entries(indicators).map(([key, label]) => <div key={key}>
      <dt>{label}</dt><dd>{session[key as keyof typeof indicators]} dari 4</dd>
    </div>)}</dl>
    <p className="announcement-body">{session.observation_notes}</p>
    <h3>Refleksi dan umpan balik</h3>
    <p className="announcement-body">{session.reflection}</p>
    <p className="announcement-body">{session.feedback}</p>
    <h3>Tindak lanjut</h3>
    <p className="announcement-body">{session.follow_up_plan}</p>
    <p>Target {session.target_on} · {followUp[session.follow_up_status]}</p>
    <p className="announcement-body">{session.follow_up_evaluation}</p>
  </article>
}
