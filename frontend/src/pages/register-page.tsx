import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { useRegister } from '@/features/auth/hooks';
import { registerSchema, type RegisterValues } from '@/features/auth/schemas';
import { toAppError } from '@/lib/api/errors';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const signUp = useRegister();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  });

  const next = params.get('next');
  const target = next && next.startsWith('/') ? next : '/';
  const error = signUp.error ? toAppError(signUp.error).message : null;

  function submit(values: RegisterValues): void {
    signUp.mutate(
      { displayName: values.displayName, email: values.email, password: values.password },
      { onSuccess: () => navigate(target, { replace: true }) },
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="eyebrow">Create an account</p>
        <h1 className="mt-2 text-4xl">Make time for what matters.</h1>
        <p className="mt-3 text-sm text-muted">
          Already booked before?{' '}
          <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </div>

      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Your name" htmlFor="displayName" error={errors.displayName?.message}>
          <Input id="displayName" autoComplete="name" placeholder="Chetan" {...register('displayName')} />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
          </Field>
          <Field label="Confirm" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
            <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} />
          </Field>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={signUp.isPending}>
          {signUp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create account <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="text-xs leading-relaxed text-muted">
        By continuing you agree to this demo storing an in-memory session. No real emails are sent;
        confirmations are written by the notification service.
      </p>
    </div>
  );
}
