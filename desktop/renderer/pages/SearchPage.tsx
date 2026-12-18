import { useState, useRef, useCallback, useEffect } from 'react';
import { useAppContext } from '../context';
import { normalizeSuggestions } from '../utils';

export function SearchPage() {
    const { data, playTracks, refresh } = useAppContext();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<Array<{ id: string; source: string; title: string; artist: string; duration?: number; artwork?: string; videoId?: string }>>([]);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [suggestIndex, setSuggestIndex] = useState(-1);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleInput = useCallback((value: string) => {
        setQuery(value);
        clearTimeout(suggestTimer.current ?? undefined);
        if (value.trim().length < 2) { setSuggestions([]); setSuggestIndex(-1); return; }
        suggestTimer.current = setTimeout(async () => {
            try {
                const local = data.tracks
                    .filter(t => t.title.toLowerCase().includes(value.toLowerCase()))
                    .slice(0, 4).map(t => t.title);
                const remote = await window.mochi.suggest(value.trim());
                setSuggestions(normalizeSuggestions([...local, ...remote]));
            } catch { /* keep local */ }
        }, 200);
    }, [data.tracks]);

    const handleSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const q = query.trim();
        if (!q) return;
        setSearching(true);
        setSearchError('');
        try {
            const r = await window.mochi.search(q);
            setResults(r as any);
            // Search results are added to the library by the main process; refresh local data
            await refresh();
        } catch (err) {
            setSearchError((err as Error).message);
            setResults([]);
        } finally { setSearching(false); }
    }, [query, refresh]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Escape') { setSuggestions([]); setSuggestIndex(-1); return; }
        if (!suggestions.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); setSuggestIndex(i => Math.min(i + 1, suggestions.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setSuggestIndex(i => Math.max(i - 1, -1)); }
        else if (e.key === 'Enter' && suggestIndex >= 0) {
            e.preventDefault();
            const chosen = suggestions[suggestIndex];
            setQuery(chosen);
            setSuggestions([]);
            setSuggestIndex(-1);
            // Trigger search with chosen suggestion
            setSearching(true);
            window.mochi.search(chosen).then(r => { setResults(r as any); setSearching(false); }).catch(e2 => { setSearchError((e2 as Error).message); setSearching(false); });
        }
    }, [suggestions, suggestIndex]);

    useEffect(() => { return () => clearTimeout(suggestTimer.current ?? undefined); }, []);

    const handleSuggestionClick = (text: string) => {
        setQuery(text);
        setSuggestions([]);
        setSuggestIndex(-1);
        setSearching(true);
        window.mochi.search(text)
            .then(r => { setResults(r as any); setSearching(false); })
            .catch(e => { setSearchError((e as Error).message); setSearching(false); });
    };

    return (
        <div className="page">
            <header className="hero hero--search">
                <div className="hero__glow" />
                <div className="hero__content">
                    <span className="eyebrow">Temukan</span>
                    <h1>Cari musik</h1>
                </div>
            </header>

            <form className="search-form" onSubmit={handleSubmit}>
                <div className="search-field">
                    <input ref={inputRef} type="search" maxLength={200}
                           placeholder="Lagu, artis, atau album"
                           value={query}
                           onChange={e => handleInput(e.target.value)}
                           onKeyDown={handleKeyDown}
                           onBlur={() => setTimeout(() => setSuggestions([]), 150)}
                           aria-label="Cari musik"
                           role="combobox"
                           aria-expanded={suggestions.length > 0}
                           aria-controls="suggestions-list"
                           autoComplete="off" />
                    {suggestions.length > 0 && (
                        <ul id="suggestions-list" className="suggestions-list" role="listbox">
                            {suggestions.map((s, i) => (
                                <li key={s} role="option" aria-selected={i === suggestIndex}
                                    className={`suggestion-item${i === suggestIndex ? ' suggestion-item--active' : ''}`}>
                                    <button type="button" className="suggestion-btn"
                                            onMouseDown={e => e.preventDefault()}
                                            onClick={() => handleSuggestionClick(s)}>
                                        {s}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                <button type="submit" className="btn btn--primary" disabled={searching || !query.trim()}>
                    {searching ? 'Mencari…' : 'Cari'}
                </button>
            </form>

            {searchError && <p className="error-text" role="alert">{searchError}</p>}

            {searching && <p className="muted" role="status">Mencari di YouTube…</p>}

            {!searching && !searchError && results.length > 0 && (
                <div className="card-list">
                    {results.map((track, i) => (
                        <div key={track.id} className="track-row" style={{ cursor: 'pointer' }}
                             onClick={() => playTracks(results as any, i)}>
                            <div className="track-row__art">
                                {track.artwork ? <img src={track.artwork} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} /> : '♪'}
                            </div>
                            <div className="track-row__info">
                                <strong>{track.title}</strong>
                                <small>{track.artist || 'Artis tidak diketahui'}</small>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {!searching && results.length === 0 && !searchError && query.trim() === '' && (
                <p className="muted">Hasil berasal dari YouTube. Koneksi internet diperlukan; gangguan layanan ditampilkan, bukan diganti data contoh.</p>
            )}

            {!searching && results.length === 0 && searchError === '' && query.trim() !== '' && (
                <p className="muted">Tidak ada hasil untuk "{query}".</p>
            )}
        </div>
    );
}
