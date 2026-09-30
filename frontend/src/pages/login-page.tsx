import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { useLogin } from '@/features/auth/hooks';
import { loginSchema, type LoginValues } from '@/features/auth/schemas';
import { toAppError } from '@/lib/api/errors';

export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const login = useLogin();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const next = params.get('next');
  const target = next && next.startsWith('/') ? next : '/';
  const error = login.error ? toAppError(login.error).message : null;

  function submit(values: LoginValues): void {
    login.mutate(values, { onSuccess: () => navigate(target, { replace: true }) });
  }

  function fillDemo(role: 'user' | 'admin'): void {
    setValue('email', role === 'admin' ? 'admin@example.com' : 'demo@example.com');
    setValue('password', role === 'admin' ? 'admin1234' : 'demo1234');
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="eyebrow">Welcome back</p>
        <h1 className="mt-2 text-4xl">Sign in to keep your time.</h1>
        <p className="mt-3 text-sm text-muted">
          New here?{' '}
          <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
        <p className="text-xs font-medium text-muted">Try a demo account</p>
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => fillDemo('user')}>
            Demo user
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => fillDemo('admin')}>
            Admin
          </Button>
        </div>
      </div>

      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" {...register('password')} />
        </Field>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
          {login.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Sign in <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="text-center text-xs text-muted">
        Sessions use an httpOnly refresh cookie; the access token stays in memory.
      </p>
    </div>
  );
}
