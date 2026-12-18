import { createContext, useContext, useState, useCallback, useRef, useEffect, useReducer } from 'react';
import type { ReactNode } from 'react';
import type { LibraryData, Track, AppSettings } from './types';
import { PlaybackController } from './hooks/usePlayback';

export type Page = 'home' | 'search' | 'library' | 'settings';
export type Filter = 'all' | 'liked' | 'downloads' | 'playlists';

interface AppCtx {
    data: LibraryData;
    page: Page;
    filter: Filter;
    selectedPlaylistId: string | null;
    playback: PlaybackController | null;
    playerOpen: boolean;
    queue: Track[];
    queueIndex: number;
    navigate: (p: Page) => void;
    setFilter: (f: Filter) => void;
    setSelectedPlaylist: (id: string | null) => void;
    openPlayer: () => void;
    closePlayer: () => void;
    playTracks: (tracks: Track[], index?: number) => void;
    importFiles: () => Promise<void>;
    refresh: () => Promise<void>;
    likeTrack: (id: string) => Promise<void>;
    createPlaylist: (name: string) => Promise<string | null>;
    addTrackToPlaylist: (pid: string, tid: string) => Promise<void>;
    removeTrackFromPlaylist: (pid: string, tid: string) => Promise<void>;
    deletePlaylist: (id: string) => Promise<void>;
    saveSettings: (changes: Partial<AppSettings>) => Promise<void>;
    downloadTrack: (id: string) => Promise<void>;
}

const Ctx = createContext<AppCtx>(null!);
export const useAppContext = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
    const [data, setData] = useState<LibraryData>({
        version: 1, tracks: [], liked: [], playlists: [], history: [],
        settings: { volume: 0.7, repeat: 'off', shuffle: false, theme: 'dark', eq: [0,0,0,0,0,0], language: 'id' },
    });
    const [page, setPage] = useState<Page>('home');
    const [filter, setFilter] = useState<Filter>('all');
    const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
    const [playerOpen, setPlayerOpen] = useState(false);
    const [queue, setQueue] = useState<Track[]>([]);
    const [queueIndex, setQueueIndex] = useState(-1);

    const audioRef = useRef<HTMLAudioElement>(null);

    // Load initial library on mount (covers files passed as CLI args in main.cjs)
    useEffect(() => {
        window.mochi.library().then(setData).catch(() => {});
    }, []);

    const [playbackState, setPlaybackState] = useState<PlaybackController | null>(null);
    const [, forceRender] = useReducer((x: number) => x + 1, 0);

    // Initialize playback controller once audio element is mounted
    useEffect(() => {
        if (!audioRef.current || playbackState) return;
        const p = new PlaybackController(audioRef.current, window.mochi, data.settings);
        p.addEventListener('played', async () => {
            try { const d = await window.mochi.library(); setData(d); } catch {}
        });
        setPlaybackState(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playbackState]);

    // Re-render on controller state changes (loading, error, pause, timeupdate)
    useEffect(() => {
        if (!playbackState) return;
        const onChange = () => forceRender();
        playbackState.addEventListener('change', onChange);
        return () => playbackState.removeEventListener('change', onChange);
    }, [playbackState]);

    // Sync settings changes to playback
    useEffect(() => {
        playbackState?.updateSettings(data.settings);
    }, [data.settings, playbackState]);

    const refresh = useCallback(async () => {
        try { const d = await window.mochi.library(); setData(d); } catch {}
    }, []);

    const importFiles = useCallback(async () => {
        try {
            const r = await window.mochi.importFiles();
            setData(r.data);
            if (r.errors.length) alert(r.errors.join('\n'));
        } catch (e) { alert((e as Error).message); }
    }, []);

    const playTracks = useCallback((tracks: Track[], index = 0) => {
        setQueue(tracks);
        setQueueIndex(index);
        setPlayerOpen(true);
        // playbackState may be null on first render; fall back to audio ref
        const p = playbackState ?? (audioRef.current ? new PlaybackController(audioRef.current, window.mochi, data.settings) : null);
        p?.play(tracks, index).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playbackState, data.settings]);

    const likeTrack = useCallback(async (id: string) => {
        try { const next = await window.mochi.like(id); setData(next); } catch {}
    }, []);

    const createPlaylist = useCallback(async (name: string): Promise<string | null> => {
        try {
            const next = await window.mochi.playlist(name);
            setData(next);
            return next.playlists.at(-1)?.id ?? null;
        } catch (e) { alert((e as Error).message); return null; }
    }, []);

    const addTrackToPlaylist = useCallback(async (pid: string, tid: string) => {
        try { const next = await window.mochi.playlistAdd(pid, tid); setData(next); } catch (e) { alert((e as Error).message); }
    }, []);

    const removeTrackFromPlaylist = useCallback(async (pid: string, tid: string) => {
        try { const next = await window.mochi.playlistRemove(pid, tid); setData(next); } catch {}
    }, []);

    const deletePlaylist = useCallback(async (id: string) => {
        try {
            if (confirm('Hapus playlist ini? File musik tidak dihapus.')) {
                const next = await window.mochi.playlistDelete(id);
                setData(next);
                setSelectedPlaylistId(null);
            }
        } catch (e) { alert((e as Error).message); }
    }, []);

    const saveSettings = useCallback(async (changes: Partial<AppSettings>) => {
        try {
            const next = await window.mochi.settings(changes);
            setData(next);
        } catch (e) { alert((e as Error).message); }
    }, []);

    const downloadTrack = useCallback(async (id: string) => {
        try { const next = await window.mochi.download(id); setData(next); } catch (e) { alert((e as Error).message); }
    }, []);

    const navigate = useCallback((p: Page) => {
        setPage(p);
        if (p === 'library') { setFilter('all'); setSelectedPlaylistId(null); }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    return (
        <Ctx.Provider value={{
            data, page, filter, selectedPlaylistId,
            playback: playbackState,
            playerOpen, queue, queueIndex,
            navigate, setFilter, setSelectedPlaylist: setSelectedPlaylistId,
            openPlayer: () => setPlayerOpen(true),
            closePlayer: () => setPlayerOpen(false),
            refresh,
            playTracks, importFiles, likeTrack, createPlaylist,
            addTrackToPlaylist, removeTrackFromPlaylist, deletePlaylist,
            saveSettings, downloadTrack,
        }}>
            {children}
            <audio ref={audioRef} id="mochi-audio" preload="metadata" crossOrigin="anonymous" style={{ display: 'none' }} />
        </Ctx.Provider>
    );
}
