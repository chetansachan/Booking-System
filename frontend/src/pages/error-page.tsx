import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorPage() {
  const location = useLocation();
  const message = (location.state as { message?: string } | null)?.message;

  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-20 text-center">
      <div className="max-w-lg">
        <p className="eyebrow">Something went wrong</p>
        <h1 className="mt-3 text-4xl">The page hit an unexpected error.</h1>
        <p className="mt-3 text-muted">{message ?? 'Retry, or head back to availability.'}</p>
        <div className="mt-7 flex justify-center gap-3">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" /> Reload
          </Button>
          <Link to="/">
            <Button variant="outline"><ArrowLeft className="h-4 w-4" /> Home</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
