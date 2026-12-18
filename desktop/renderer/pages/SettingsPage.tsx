import { useEffect, useRef, useState, useCallback } from 'react';
import { useAppContext } from '../context';
import { frequencies } from '../hooks/usePlayback';

export function SettingsPage() {
    const { data, saveSettings, importFiles, playback } = useAppContext();
    const [eqValues, setEqValues] = useState<number[]>(() => [...(data.settings?.eq ?? [0, 0, 0, 0, 0, 0])]);
    const [versionInfo, setVersionInfo] = useState<{ version: string; platform: string } | null>(null);
    const [diagLog, setDiagLog] = useState<string[]>([]);
    const [diagAudioState, setDiagAudioState] = useState('—');
    const [diagAudioLevel, setDiagAudioLevel] = useState('0.00000');

    useEffect(() => {
        window.mochi.version().then(setVersionInfo).catch(() => {});
    }, []);

    // Poll audio diagnostics — RMS measured after decode and equalizer, before the device
    useEffect(() => {
        const el = document.getElementById('mochi-audio') as HTMLAudioElement | null;
        const interval = setInterval(() => {
            if (el) setDiagAudioState(el.paused ? 'Jeda' : 'Berjalan');
            setDiagAudioLevel((playback?.signalLevel() ?? 0).toFixed(5));
        }, 250);
        return () => clearInterval(interval);
    }, [playback]);

    // Diagnostics log
    useEffect(() => {
        const timer = setInterval(async () => {
            try {
                const items = await window.mochi.diagnostics();
                setDiagLog(items.slice(-5).map(d => `[${d.at}] ${d.where}: ${d.message}`));
            } catch {}
        }, 2000);
        return () => clearInterval(timer);
    }, []);

    const handleVolume = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const v = parseFloat(e.target.value);
        saveSettings({ volume: v }).catch(() => {});
    }, [saveSettings]);

    const handleEqChange = (index: number, value: number) => {
        setEqValues(prev => { const next = [...prev]; next[index] = value; return next; });
    };

    const handleEqApply = useCallback(() => {
        saveSettings({ eq: eqValues }).catch(() => {});
    }, [eqValues, saveSettings]);

    const resetEq = useCallback(() => {
        const zero = [0, 0, 0, 0, 0, 0];
        setEqValues(zero);
        saveSettings({ eq: zero }).catch(() => {});
    }, [saveSettings]);

    return (
        <div className="page">
            <header className="page-heading"><h1>Pengaturan</h1></header>

            {/* Volume */}
            <section className="setting-card">
                <h2>Volume</h2>
                <p>Atur tingkat volume global aplikasi.</p>
                <div className="volume-control">
                    <span className="volume-label">♫</span>
                    <input type="range" min="0" max="1" step="0.01"
                           value={data.settings.volume}
                           onChange={handleVolume}
                           className="volume-slider"
                           id="settings-volume-slider"
                           aria-label="Volume" />
                    <span className="volume-value">{Math.round(data.settings.volume * 100)}%</span>
                </div>
            </section>

            {/* Equalizer */}
            <section className="setting-card">
                <h2>Equalizer</h2>
                <p>Enam pita audio. Perubahan langsung diterapkan pada suara yang sedang diputar.</p>
                <div className="equalizer">
                    {frequencies.map((freq, i) => (
                        <label key={i} className="eq-band">
                            <span className="eq-band__label">{freq < 1000 ? `${freq} Hz` : `${freq / 1000} kHz`}</span>
                            <input type="range" min="-12" max="12" step="1"
                                   value={eqValues[i] ?? 0}
                                   onChange={e => handleEqChange(i, parseInt(e.target.value))}
                                   className="eq-slider"
                                   id={`eq-${i}`}
                                   aria-label={`Equalizer ${freq} Hz`} />
                            <output className="eq-value" htmlFor={`eq-${i}`}>
                                {(eqValues[i] ?? 0) > 0 ? `+${eqValues[i]}` : eqValues[i] ?? 0} dB
                            </output>
                        </label>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button className="btn btn--ghost" onClick={resetEq}>Reset</button>
                    <button className="btn btn--primary" onClick={handleEqApply}>Terapkan</button>
                </div>
            </section>

            {/* Diagnostics */}
            <section className="setting-card">
                <h2>Diagnostik audio</h2>
                <p>Level mengukur sampel PCM setelah decoding dan equalizer, sebelum dikirim ke perangkat audio.</p>
                <dl className="diag-grid">
                    <dt>Status</dt><dd id="audio-state">{diagAudioState}</dd>
                    <dt>Level PCM</dt><dd id="audio-level">{diagAudioLevel}</dd>
                </dl>
                {diagLog.length > 0 && (
                    <details style={{ marginTop: 12 }}>
                        <summary style={{ fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>Lihat log error</summary>
                        <pre className="diag-log">{diagLog.join('\n')}</pre>
                    </details>
                )}
            </section>

            {/* About */}
            <section className="setting-card">
                <h2>Tentang Mochi Bibz</h2>
                <p>Audio lokal, YouTube streaming, dan lirik LRCLIB. Koleksi tersimpan di profil aplikasi pada komputer ini.</p>
                {versionInfo && (
                    <p className="version-info">v{versionInfo.version} · {versionInfo.platform}</p>
                )}
                <button className="btn btn--ghost mt-2" onClick={importFiles}>Tambah musik</button>
            </section>
        </div>
    );
}
