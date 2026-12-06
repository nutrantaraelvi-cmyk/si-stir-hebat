const roles = { aplikasi: 'Aplikasi Sekolah', data: 'Data & Hak Akses', absensi: 'Absensi & QA' }
const labels = { idle: 'Menunggu tugas', working: 'Bekerja', checking: 'Memeriksa', done: 'Selesai', blocked: 'Terblokir' }
const clock = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const template = document.querySelector('#desk-template')
const desks = document.querySelector('#desks')
const feed = document.querySelector('#activity')
const filter = document.querySelector('#feed-filter')
const connection = document.querySelector('#connection')
const cards = new Map()
let current = {}
let selected = null

for (const [agent, name] of Object.entries(roles)) {
  const card = template.content.firstElementChild.cloneNode(true)
  card.classList.add(agent)
  card.querySelector('.desk-name').textContent = name
  card.querySelector('button').addEventListener('click', () => {
    selected = selected === agent ? null : agent
    render()
  })
  cards.set(agent, card)
  desks.append(card)
}

function stamp(value) {
  return `${clock.format(new Date(value))} WIB`
}

function render() {
  for (const [agent, card] of cards) {
    const latest = current[agent]?.at(-1)
    const status = latest?.status ?? 'idle'
    card.dataset.status = status
    card.querySelector('button').setAttribute('aria-pressed', String(selected === agent))
    card.querySelector('.desk-status').textContent = labels[status]
    card.querySelector('.task').textContent = latest?.task ?? 'Belum ada tugas yang dilaporkan.'
    card.querySelector('.detail').textContent = latest?.detail ?? ''
    const time = card.querySelector('time')
    time.dateTime = latest?.at ?? ''
    time.textContent = latest ? stamp(latest.at) : ''
  }

  filter.textContent = selected ? roles[selected] : 'Semua agen'
  const events = Object.entries(current)
    .filter(([agent]) => selected === null || agent === selected)
    .flatMap(([agent, entries]) => entries.map(entry => ({ ...entry, agent })))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15)

  feed.replaceChildren(...events.map(entry => {
    const row = document.createElement('li')
    const time = document.createElement('time')
    time.dateTime = entry.at
    time.textContent = stamp(entry.at)
    const role = document.createElement('strong')
    role.textContent = roles[entry.agent]
    const task = document.createElement('span')
    task.textContent = entry.task
    row.append(time, role, task)
    return row
  }))
  if (events.length === 0) {
    const row = document.createElement('li')
    row.textContent = 'Aktivitas muncul setelah agen mengirim pembaruan.'
    feed.append(row)
  }
}

render()
const events = new EventSource('/events')
events.onopen = () => {
  connection.dataset.live = 'true'
  connection.textContent = 'Terhubung langsung'
}
events.onmessage = ({ data }) => {
  current = JSON.parse(data)
  render()
}
events.onerror = () => {
  connection.dataset.live = 'false'
  connection.textContent = 'Menyambungkan kembali…'
}
