import { useState } from 'react';
import { Outlet, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { LayoutDashboard, Package, Users, CalendarDays, LogOut, Settings, FileText, Inbox, ShieldCheck, Lock, Menu, X } from 'lucide-react';
import { useAuth, hasAdminScope } from '../../auth/context/AuthContext';

const AdminLayout = () => {
    const { user, logout, loading } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    // Show loading state while checking authentication
    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-slate-600">Loading...</p>
                </div>
            </div>
        );
    }

    // Redirect to admin login if not authenticated
    if (!user) {
        return <Navigate to="/admin/login" replace />;
    }

    // Redirect to home if not admin
    if (user.role !== 'admin') {
        return <Navigate to="/" replace />;
    }

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    // Each section names the scope it needs; the server enforces the
    // same mapping on every API call. Nav only shows allowed sections.
    const allNavItems = [
        { icon: LayoutDashboard, label: 'Dashboard', path: '/admin', scopes: ['analytics', 'finance'] },
        { icon: CalendarDays, label: 'Bookings', path: '/admin/bookings', scopes: ['bookings'] },
        { icon: Package, label: 'Packages', path: '/admin/packages', scopes: ['catalogue'] },
        { icon: Users, label: 'Users', path: '/admin/users', scopes: ['users'] },
        { icon: FileText, label: 'Blogs', path: '/admin/blogs', scopes: ['catalogue'] },
        { icon: Inbox, label: 'Inquiries', path: '/admin/inquiries', scopes: ['support'] },
        { icon: ShieldCheck, label: 'Admins', path: '/admin/admins', scopes: ['super'] },
        { icon: Settings, label: 'Settings', path: '/admin/settings', scopes: ['settings'] },
    ];
    const navItems = allNavItems.filter((item) => hasAdminScope(user, ...item.scopes));
    const currentSection = allNavItems.find((item) => item.path === location.pathname);
    const sectionAllowed = !currentSection || hasAdminScope(user, ...currentSection.scopes);

    // Landing on /admin without dashboard scope: go to first allowed section.
    if (location.pathname === '/admin' && !sectionAllowed && navItems.length > 0) {
        return <Navigate to={navItems[0].path} replace />;
    }

    return (
        <div className="flex h-screen bg-slate-50">
            {/* Sidebar: hidden on small screens, mobile nav is in the header */}
            <aside className="hidden md:flex w-64 shrink-0 bg-slate-900 text-slate-300 flex-col">
                <div className="p-6 border-b border-slate-800">
                    <div className="flex items-center gap-2 mb-8 px-2">
                        <img loading="lazy" decoding="async"
                            src="/logo-small.webp"
                            alt="Dream Voyager"
                            className="h-8 w-auto"
                        />
                        <span className="font-heading font-bold text-lg text-slate-800">
                            Dream Admin
                        </span>
                    </div>
                </div>

                <nav className="flex-1 p-4 space-y-2">
                    {navItems.map((item) => (
                        <Link
                            key={item.path}
                            to={item.path}
                            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${location.pathname === item.path
                                ? 'bg-brand-skyblue text-white font-medium'
                                : 'hover:bg-slate-800 hover:text-white'
                                }`}
                        >
                            <item.icon size={20} />
                            {item.label}
                        </Link>
                    ))}
                </nav>

                <div className="p-4 border-t border-slate-800">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 px-4 py-3 text-red-400 hover:bg-slate-800 hover:text-red-300 rounded-lg w-full transition-colors"
                    >
                        <LogOut size={20} />
                        Sign Out
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 min-w-0 overflow-y-auto">
                <header className="bg-white shadow-sm border-b border-gray-100 p-4 sticky top-0 z-10">
                    <div className="flex flex-wrap justify-between items-center gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <button
                                type="button"
                                className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700"
                                aria-label={mobileNavOpen ? 'Close admin menu' : 'Open admin menu'}
                                aria-expanded={mobileNavOpen}
                                onClick={() => setMobileNavOpen(!mobileNavOpen)}
                            >
                                {mobileNavOpen ? <X size={24} /> : <Menu size={24} />}
                            </button>
                            <h2 className="font-bold text-xl text-slate-800 capitalize">
                                {location.pathname.split('/').pop() || 'Dashboard'}
                            </h2>
                        </div>
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="text-right min-w-0">
                                <p className="text-sm font-semibold text-slate-800">{user.full_name || 'Admin User'}</p>
                                <p className="text-xs text-slate-500 break-all">{user.email}</p>
                            </div>
                            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-full flex items-center justify-center text-white font-bold shadow-lg">
                                {user.full_name?.charAt(0) || 'A'}
                            </div>
                        </div>
                    </div>
                </header>
                {mobileNavOpen && (
                    <nav aria-label="Admin" className="md:hidden bg-slate-900 text-slate-300 overflow-x-auto">
                        <div className="flex items-center gap-1 px-3 py-2 w-max max-w-none">
                            {navItems.map((item) => (
                                <Link
                                    key={item.path}
                                    to={item.path}
                                    onClick={() => setMobileNavOpen(false)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-lg whitespace-nowrap ${location.pathname === item.path ? 'bg-brand-skyblue text-white font-medium' : 'hover:bg-slate-800 hover:text-white'}`}
                                >
                                    <item.icon size={18} />
                                    {item.label}
                                </Link>
                            ))}
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex items-center gap-2 px-3 py-2 rounded-lg whitespace-nowrap text-red-400 hover:bg-slate-800"
                            >
                                <LogOut size={18} />
                                Sign Out
                            </button>
                        </div>
                    </nav>
                )}
                <div className="p-4 sm:p-6">
                    {sectionAllowed ? (
                        <Outlet />
                    ) : (
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-10 text-center">
                            <Lock className="mx-auto mb-4 text-slate-400" size={40} />
                            <h3 className="font-bold text-lg text-slate-800 mb-2">No access to this section</h3>
                            <p className="text-sm text-slate-500">
                                Your admin scopes ({(user.scopes || []).join(', ') || 'none'}) don't
                                include {currentSection?.label}. Ask a super admin to allocate it
                                in Admin → Admins.
                            </p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

export default AdminLayout;
