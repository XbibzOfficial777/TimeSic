import { useState, useEffect } from 'react';
import type { Track } from '../types';
import type { PlaybackController } from '../hooks/usePlayback';
import { timeDisplay } from '../utils';
import { useAppContext } from '../context';

interface Props {
    open: boolean;
    onClose: () => void;
    track: Track | null;
    playback: PlaybackController | null;
    queue: Track[];
    queueIndex: number;
    onToggle: () => void;
    onNext: () => void;
    onPrev: () => void;
    onSeek: (v: number) => void;
    onLike: () => void;
    onDownload: () => void;
    onShuffle: () => void;
    onRepeat: () => void;
    onVolume: (v: number) => void;
}

export function PlayerSheet({
    open, onClose, track, playback, queue, queueIndex,
    onToggle, onNext, onPrev, onSeek, onLike, onDownload,
    onShuffle, onRepeat, onVolume,
}: Props) {
    const { data, addTrackToPlaylist, createPlaylist } = useAppContext();
    const [showPlaylistDialog, setShowPlaylistDialog] = useState(false);
    const [playlistName, setPlaylistName] = useState('');

    if (!open || !track || !playback) return null;

    const isLiked = data.liked.includes(track.id);
    const audio = playback.audio;
    const playing = !audio.paused && !audio.ended;
    const downloadDisabled = !(track.source === 'youtube' && !track.downloadPath);

    const handleCreatePlaylist = async () => {
        if (!playlistName.trim()) return;
        const id = await createPlaylist(playlistName.trim());
        if (id && track) {
            await addTrackToPlaylist(id, track.id);
            setShowPlaylistDialog(false);
            setPlaylistName('');
        }
    };

    if (!open || !track) return null;

    return (
        <>
            <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
            <dialog className="player-sheet" open={open} aria-labelledby="player-title">
                <header className="sheet-header">
                    <button className="btn btn--ghost sheet-close" onClick={onClose} aria-label="Tutup pemutar">
                        {svgIcon('down')}
                    </button>
                    <span id="player-title" className="sheet-title">SEDANG DIPUTAR</span>
                    <button className="btn btn--icon" onClick={onDownload} disabled={downloadDisabled} aria-label="Unduh lagu">
                        {svgIcon('download')}
                    </button>
                </header>

                <div className="player-body">
                    <div className="player-artwork">
                        {track.artwork ? (
                            <img src={track.artwork} alt="" loading="lazy" className="artwork-img"
                                 onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                        ) : (
                            <span className="artwork-placeholder">♪</span>
                        )}
                    </div>

                    <div className="song-info">
                        <div>
                            <h1 id="full-title" className="song-title">{track.title}</h1>
                            <p id="full-artist" className="song-artist">{track.artist || 'Artis tidak diketahui'}</p>
                        </div>
                        <button className={`btn btn--heart${isLiked ? ' btn--heart--liked' : ''}`}
                                onClick={onLike} aria-pressed={isLiked} id="like-current-btn" aria-label="Sukai lagu">
                            {svgIcon('heart')}
                        </button>
                    </div>

                    <div className="seek-row">
                        <span className="time-label" id="elapsed">{timeDisplay(audio.currentTime)}</span>
                        <input type="range" min="0" max={String(audio.duration || 1)} step="0.1"
                               value={audio.currentTime}
                               onChange={e => onSeek(parseFloat(e.target.value))}
                               className="seek-slider" id="seek" aria-label="Posisi pemutaran" />
                        <span className="time-label" id="duration">{timeDisplay(audio.duration)}</span>
                    </div>

                    <div className="transport-row">
                        <button className={`btn btn--transport${playback.settings?.shuffle ? ' btn--active' : ''}`}
                                onClick={onShuffle} aria-pressed={playback.settings?.shuffle ?? false}
                                id="shuffle-btn" aria-label="Acak">
                            {svgIcon('shuffle')}
                        </button>
                        <button className="btn btn--skip" onClick={onPrev} disabled={!track || playback.loading} aria-label="Lagu sebelumnya">
                            {svgIcon('prev')}
                        </button>
                        <button className="btn btn--play-main" id="play" onClick={onToggle}
                                disabled={!track || playback.loading}
                                aria-label={playback.loading ? 'Memuat' : (playing ? 'Jeda' : 'Putar')}>
                            {svgIcon(playing ? 'pause' : 'play')}
                        </button>
                        <button className="btn btn--skip" onClick={onNext} disabled={!track || playback.loading} aria-label="Lagu berikutnya">
                            {svgIcon('next')}
                        </button>
                        <button className={`btn btn--transport${playback.settings?.repeat !== 'off' ? ' btn--active' : ''}`}
                                onClick={onRepeat} id="repeat-btn"
                                aria-label={`Ulang: ${playback.settings?.repeat ?? 'off'}`}>
                            {svgIcon('repeat')}
                        </button>
                    </div>

                    <div className="volume-control">
                        <span className="volume-label">♫</span>
                        <input type="range" min="0" max="1" step="0.01" value={audio.volume}
                               onChange={e => onVolume(parseFloat(e.target.value))}
                               className="volume-slider" id="volume-slider" aria-label="Volume" />
                        <span className="volume-value">{Math.round(audio.volume * 100)}%</span>
                    </div>

                    <p id="playback-status" className={`status-text${playback.error ? ' status-text--error' : ''}`}>
                        {playback.error
                            ? `${playback.error}${playback.diagnostic ? ' · ' + playback.diagnostic : ''}`
                            : playback.loading ? 'Menyiapkan audio…' : playing ? 'Sedang diputar' : 'Dijeda'}
                    </p>

                    <div className="player-tabs">
                        <button className="tab-btn tab-btn--active" data-tab="lyrics" onClick={() => {
                            const q = document.getElementById('queue-panel');
                            if (q) q.hidden = true;
                        }}>Lirik</button>
                        <button className="tab-btn" data-tab="queue" onClick={() => {
                            const q = document.getElementById('queue-panel');
                            if (q) q.hidden = false;
                        }}>Antrean</button>
                        <button className="btn btn--icon" onClick={() => setShowPlaylistDialog(true)} aria-label="Tambahkan ke playlist">
                            {svgIcon('plus')}
                        </button>
                    </div>

                    <div id="lyrics-panel" className="tab-panel">
                        <p className="muted" id="lyrics-status">Lirik belum dimuat.</p>
                        <div id="lyrics-lines" className="lyrics-lines"></div>
                    </div>

                    <div id="queue-panel" className="tab-panel" hidden>
                        {queue.length > 0 ? (
                            <div className="queue-list">
                                {queue.map((t, i) => (
                                    <div key={t.id} className={`queue-item${i === queueIndex ? ' queue-item--active' : ''}`}>
                                        <span className="queue-item__art">
                                            {t.artwork ? <img src={t.artwork} alt="" className="queue-item__img" /> : '♪'}
                                        </span>
                                        <span className="queue-item__info">
                                            <strong>{t.title}</strong>
                                            <small>{t.artist || ''}</small>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="muted">Antrean kosong.</p>
                        )}
                    </div>
                </div>
            </dialog>

            {showPlaylistDialog && (
                <dialog className="dialog" open>
                    <h2>Buat playlist baru</h2>
                    <label>
                        Nama playlist
                        <input type="text" maxLength={100} value={playlistName}
                               onChange={e => setPlaylistName(e.target.value)}
                               placeholder="Musik untuk hari ini" />
                    </label>
                    <div className="dialog-actions">
                        <button className="btn btn--ghost" onClick={() => setShowPlaylistDialog(false)}>Batal</button>
                        <button className="btn btn--primary" onClick={handleCreatePlaylist}>Buat</button>
                    </div>
                </dialog>
            )}
        </>
    );
}

function svgIcon(name: string) {
    const icons: Record<string, string> = {
        down: '<path d="m5 9 7 7 7-7"/>',
        download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
        heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
        shuffle: '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 6-6s4-6 6-6h3"/>',
        repeat: '<path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-3v5a2 2 0 0 1-2 2H3"/>',
        play: '<path d="m8 4 12 8-12 8Z" fill="currentColor"/>',
        pause: '<path d="M7 4v16M17 4v16" stroke-width="5" fill="none"/>',
        next: '<path d="m3 5 12 7-12 7Z" fill="currentColor"/><path d="M19 5v14" stroke-width="3"/>',
        prev: '<path d="m21 5-12 7 12 7Z" fill="currentColor"/><path d="M5 5v14" stroke-width="3"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
    };
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
             dangerouslySetInnerHTML={{ __html: icons[name] ?? icons.play }} />
    );
}
