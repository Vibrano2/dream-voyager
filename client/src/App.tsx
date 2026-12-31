import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import TopBar from './components/layout/TopBar';
import Footer from './components/layout/Footer';
import ChatWidget from './components/common/ChatWidget';
import ScrollToTop from './components/common/ScrollToTop';
import { AuthProvider } from './features/auth/context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import ConsentBanner from './components/common/ConsentBanner';
import RouteMeta from './components/common/RouteMeta';
import { captureAttribution } from './lib/attribution';

// Pages
import Home from './pages/Home';
const Login = lazy(() => import('./features/auth/pages/Login'));
const Signup = lazy(() => import('./features/auth/pages/Signup'));
const ForgotPassword = lazy(() => import('./features/auth/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./features/auth/pages/ResetPassword'));
const VerifyEmail = lazy(() => import('./features/auth/pages/VerifyEmail'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Destinations = lazy(() => import('./pages/Destinations'));
const Packages = lazy(() => import('./pages/Packages'));
const Services = lazy(() => import('./pages/Services'));
const About = lazy(() => import('./pages/About'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogDetail = lazy(() => import('./pages/BlogDetail'));
const Flights = lazy(() => import('./pages/Flights'));
const Hotels = lazy(() => import('./pages/Hotels'));
const Visa = lazy(() => import('./pages/Visa'));
const StudyVisa = lazy(() => import('./pages/StudyVisa'));
const Honeymoon = lazy(() => import('./pages/Honeymoon'));
const Corporate = lazy(() => import('./pages/Corporate'));
const MyBookings = lazy(() => import('./features/bookings/pages/MyBookings'));
const Payment = lazy(() => import('./pages/Payment'));
const PaymentCallback = lazy(() => import('./pages/PaymentCallback'));
const BookingConfirmation = lazy(() => import('./features/bookings/pages/BookingConfirmation'));
const Book = lazy(() => import('./features/bookings/pages/Book'));
const AdminLayout = lazy(() => import('./features/admin/layouts/AdminLayout'));
const AdminLogin = lazy(() => import('./features/admin/pages/AdminLogin'));
const AdminDashboard = lazy(() => import('./features/admin/pages/Dashboard'));
const AdminBookings = lazy(() => import('./features/admin/pages/Bookings'));
const AdminPackages = lazy(() => import('./features/admin/pages/Packages'));
const AdminUsers = lazy(() => import('./features/admin/pages/Users'));
const AdminBlogs = lazy(() => import('./features/admin/pages/Blogs'));
const AdminSettings = lazy(() => import('./features/admin/pages/Settings'));
const AdminInquiries = lazy(() => import('./features/admin/pages/Inquiries'));
const AdminAdmins = lazy(() => import('./features/admin/pages/Admins'));
const Support = lazy(() => import('./pages/Support'));
const Insurance = lazy(() => import('./pages/Insurance'));
const Privacy = lazy(() => import('./pages/legal/Privacy'));
const Terms = lazy(() => import('./pages/legal/Terms'));
const Cookies = lazy(() => import('./pages/legal/Cookies'));
const Refund = lazy(() => import('./pages/legal/Refund'));

function App() {
  useEffect(() => { captureAttribution(); }, []);
  return (
    <AuthProvider>
      <LanguageProvider>
        <Router>
          <ScrollToTop />
          <RouteMeta />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[70] focus:bg-slate-900 focus:text-white focus:px-4 focus:py-3 focus:rounded-lg focus:font-semibold"
          >
            Skip to content
          </a>
          <div className="min-h-screen bg-brand-skyblue flex flex-col">
            <TopBar />
            <main id="main-content" className="flex-1 bg-white">
              <Suspense fallback={<div className="p-10 text-center">Loading...</div>}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/my-bookings" element={<MyBookings />} />
                <Route path="/payment/:bookingId" element={<Payment />} />
                <Route path="/payment/callback" element={<PaymentCallback />} />
                <Route path="/booking/confirm/:bookingId" element={<BookingConfirmation />} />

                {/* Admin Routes */}
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="bookings" element={<AdminBookings />} />
                  <Route path="packages" element={<AdminPackages />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="blogs" element={<AdminBlogs />} />
                  <Route path="settings" element={<AdminSettings />} />
                  <Route path="inquiries" element={<AdminInquiries />} />
                  <Route path="admins" element={<AdminAdmins />} />
                </Route>

                <Route path="/destinations" element={<Destinations />} />
                <Route path="/packages" element={<Packages />} />
                <Route path="/services" element={<Services />} />
                <Route path="/flights" element={<Flights />} />
                <Route path="/visa" element={<Visa />} />
                <Route path="/study-visa" element={<StudyVisa />} />
                <Route path="/hotels" element={<Hotels />} />
                <Route path="/honeymoon" element={<Honeymoon />} />
                <Route path="/corporate" element={<Corporate />} />

                <Route path="/about" element={<About />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:id" element={<BlogDetail />} />
                <Route path="/book" element={<Book />} />
                <Route path="/support" element={<Support />} />
                <Route path="/insurance" element={<Insurance />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/cookies" element={<Cookies />} />
                <Route path="/refund" element={<Refund />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
            </main>
            <Footer />
            <ChatWidget />
            <ConsentBanner />
          </div>
        </Router>
      </LanguageProvider>
    </AuthProvider>
  );
}

export default App;
