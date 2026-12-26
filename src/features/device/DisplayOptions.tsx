import { TEXT_SIZES, useDisplayPreferences, type TextSize } from './display-preferences'

/** Pilihan tampilan untuk perangkat ini: ukuran teks dan animasi. */
export function DisplayOptions() {
  const [{ textSize, lessMotion }, change] = useDisplayPreferences()
  return <div className="device-display">
    <fieldset>
      <legend>Ukuran teks</legend>
      {(Object.entries(TEXT_SIZES) as [TextSize, string][]).map(([id, label]) => <label key={id}>
        <input type="radio" name="ukuran-teks" checked={textSize === id} onChange={() => change({ textSize: id })} /> {label}
      </label>)}
    </fieldset>
    <label>
      <input type="checkbox" checked={lessMotion} onChange={event => change({ lessMotion: event.target.checked })} />
      <span>Kurangi animasi<small>Membuat HP lama terasa lebih ringan.</small></span>
    </label>
    <p className="help">Berlaku di perangkat ini untuk semua akun.</p>
  </div>
}
