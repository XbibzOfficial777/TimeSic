import type { Page } from '../context';

interface Props {
    active: Page;
    onNavigate: (p: Page) => void;
}

const navItems: Array<{ id: Page; label: string; icon: string }> = [
    { id: 'home', label: 'Beranda', icon: 'home' },
    { id: 'search', label: 'Cari', icon: 'search' },
    { id: 'library', label: 'Koleksi', icon: 'library' },
    { id: 'settings', label: 'Pengaturan', icon: 'settings' },
];

export function NavigationBar({ active, onNavigate }: Props) {
    return (
        <nav className="navbar" role="navigation" aria-label="Navigasi utama">
            {navItems.map(item => (
                <button
                    key={item.id}
                    className={`nav-btn${active === item.id ? ' nav-btn--active' : ''}`}
                    onClick={() => onNavigate(item.id)}
                    aria-current={active === item.id ? 'page' : undefined}
                >
                    <span className="nav-btn__icon">{svgIcon(item.icon)}</span>
                    <span className="nav-btn__label">{item.label}</span>
                </button>
            ))}
        </nav>
    );
}

function svgIcon(name: string) {
    const icons: Record<string, string> = {
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
        search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
        library: '<rect x="3" y="3" width="4" height="18" rx="1"/><rect x="10" y="3" width="4" height="18" rx="1"/><path d="m17 3 4 17"/>',
        settings: '<path d="m9 3-1 3-3 1-2 3 2 2-1 3 3 2 1 3h4l1-3 3-1 2-3-2-2 1-3-3-2-1-3Z"/><circle cx="10.5" cy="11.5" r="3"/>',
    };
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
             dangerouslySetInnerHTML={{ __html: icons[name] ?? icons.home }} />
    );
}
