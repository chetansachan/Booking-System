import { Link } from 'react-router-dom';
import { CalendarCheck, Github, Heart } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-surface/50">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Link to="/" className="inline-flex items-center gap-2 font-display text-lg font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-ink">
              <CalendarCheck className="h-4 w-4" />
            </span>
            Booking Platform
          </Link>
          <p className="max-w-xs text-sm text-muted">
            A reference booking product with real concurrency guarantees, transactional events and a
            considered motion layer.
          </p>
        </div>
        <div>
          <p className="eyebrow mb-3">Product</p>
          <ul className="space-y-2 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/resources">Browse resources</Link></li>
            <li><Link className="hover:text-ink" to="/me/bookings">My bookings</Link></li>
            <li><Link className="hover:text-ink" to="/register">Create an account</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-3">Demo accounts</p>
          <ul className="space-y-2 text-sm text-muted">
            <li><span className="text-ink">demo@example.com</span> / demo1234</li>
            <li><span className="text-ink">admin@example.com</span> / admin1234</li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-3">Built with</p>
          <p className="text-sm text-muted">React, TypeScript, TanStack Query, GSAP and a test-first NestJS backend.</p>
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted">
            Made with <Heart className="h-3.5 w-3.5 text-danger" /> and
            <Github className="h-3.5 w-3.5" /> tests
          </p>
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-muted">
        © {new Date().getFullYear()} Booking Platform. Demo data resets when the backend restarts.
      </div>
    </footer>
  );
}
