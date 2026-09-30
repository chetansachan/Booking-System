import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useReveal } from '@/lib/motion/hooks';

export default function NotFoundPage() {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className="container-page grid min-h-[60vh] place-items-center py-20 text-center">
      <div className="max-w-lg">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-accent-soft text-accent">
          <Compass className="h-8 w-8" />
        </div>
        <p className="mt-6 font-display text-7xl text-accent">404</p>
        <h1 className="mt-2 text-4xl">This time slot does not exist.</h1>
        <p className="mt-3 text-muted">
          The page may have moved, or the booking link has expired. Let's get you back to
          availability.
        </p>
        <Link to="/resources" className="mt-7 inline-block">
          <Button size="lg"><ArrowLeft className="h-4 w-4" /> Browse resources</Button>
        </Link>
      </div>
    </div>
  );
}
