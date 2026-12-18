import type { Track } from '../types';

interface Props {
    track: Track | null;
    loading: boolean;
    error: string;
    progress: number;
    isPlaying: boolean;
    onToggle: () => void;
    onNext: () => void;
    onPrev: () => void;
    onOpenPlayer: () => void;
}

export function MiniPlayer({ track, loading, error, progress, onToggle, onNext, onPrev, onOpenPlayer, isPlaying }: Props) {
    return (
        <div className="mini-player" aria-label="Pemutar mini">
            <button className="mini-player__cover" onClick={onOpenPlayer} disabled={!track} aria-label="Buka pemutar penuh">
                <span className="mini-player__art">{track ? '♪' : '♫'}</span>
            </button>
            <div className="mini-player__info">
                <strong className="mini-player__title">{track?.title ?? 'Belum ada musik'}</strong>
                <small className="mini-player__artist">{track?.artist ?? 'Pilih lagu untuk mulai'}</small>
                {error && <span className="mini-player__error">{error}</span>}
                {!error && !track && <span className="mini-player__hint">{loading ? 'Menyiapkan…' : ''}</span>}
            </div>
            <div className="mini-player__controls">
                <button className="btn btn--icon" onClick={onPrev} disabled={!track || loading} aria-label="Lagu sebelumnya">
                    {svgIcon('prev')}
                </button>
                <button className="btn btn--play" onClick={onToggle} disabled={!track || loading} aria-label={isPlaying ? 'Jeda' : 'Putar'}>
                    {svgIcon(isPlaying ? 'pause' : 'play')}
                </button>
                <button className="btn btn--icon" onClick={onNext} disabled={!track || loading} aria-label="Lagu berikutnya">
                    {svgIcon('next')}
                </button>
            </div>
            <div className="mini-player__progress">
                <div className="mini-player__bar" style={{ '--progress': `${Math.max(0, Math.min(100, progress))}%` } as React.CSSProperties}>
                    <div className="mini-player__fill" />
                </div>
            </div>
        </div>
    );
}

function svgIcon(name: string) {
    const icons: Record<string, string> = {
        play: '<path d="m8 4 12 8-12 8Z" fill="currentColor" stroke="none"/>',
        pause: '<path d="M7 4v16M17 4v16" stroke-width="5" fill="none"/>',
        next: '<path d="m3 5 12 7-12 7Z" fill="currentColor"/><path d="M19 5v14" stroke-width="3"/>',
        prev: '<path d="m21 5-12 7 12 7Z" fill="currentColor"/><path d="M5 5v14" stroke-width="3"/>',
    };
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
             dangerouslySetInnerHTML={{ __html: icons[name] }} />
    );
}
import React from 'react';
