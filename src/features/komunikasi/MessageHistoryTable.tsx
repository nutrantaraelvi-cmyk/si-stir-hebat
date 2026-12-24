import type { PesanKomunikasi, PenerimaKomunikasi } from './api'
import { formatSchoolDateTime } from '../../utils/date'

type Props = { teacher: boolean; messages: PesanKomunikasi[]; recipientIndex: Map<string, PenerimaKomunikasi> }

export function MessageHistoryTable({ teacher, messages: visibleMessages, recipientIndex }: Props) {
  return <div className="table-scroll" role="region" aria-label="Tabel riwayat komunikasi yang dapat digeser" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">{teacher ? 'Wali' : 'Guru'}</th>
              <th scope="col">{teacher ? 'Murid' : 'Murid'}</th>
              <th scope="col">Pesan</th>
              <th scope="col">Waktu</th>
            </tr>
          </thead>
          <tbody>
            {visibleMessages.map((message) => {
              const meta = recipientIndex.get(`${message.assignment_id}:${message.student_id}:${message.parent_profile_id}`)
              return <tr key={message.id}>
                <td>{teacher ? meta?.parent_name ?? 'Wali terhubung' : meta?.teacher_name ?? 'Guru terhubung'}</td>
                <td>{meta?.student_name ?? 'Murid terhubung'}</td>
                <td>{message.body}</td>
                <td><time dateTime={message.created_at}>{formatSchoolDateTime(message.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</time></td>
              </tr>
            })}
          </tbody>
        </table>
  </div>
}
