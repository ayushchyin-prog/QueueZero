import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LogIn } from 'lucide-react';
import { MainLayout } from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';
import { Card } from '../components/ui/Primitives';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

const schema = z.object({
  email: z.string().email('Enter a valid campus email'),
  password: z.string().min(1, 'Password is required'),
});

type FormData = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const redirectByRole = (role: string) => {
    if (role === 'STUDENT') navigate('/dashboard');
    else if (role === 'STAFF') navigate('/staff');
    else navigate('/admin');
  };

  const onSubmit = async (values: FormData) => {
    setServerError('');
    try {
      const user = await login(values.email, values.password);
      showToast(`Welcome back, ${user.name}!`, 'success');
      redirectByRole(user.role);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to sign in.'));
    }
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-md py-6">
        <Card className="p-6 sm:p-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-slate-900">Sign in to CampusBite</h1>
            <p className="mt-1 text-sm text-slate-500">
              Access your student orders or staff kitchen console
            </p>
          </div>

          {serverError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Campus Email"
              type="email"
              placeholder="student1@campus.edu"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register('password')}
            />
            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
              <LogIn className="h-4 w-4" />
              Sign In
            </Button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="text-center text-xs text-slate-500">
                Local demo student: student1@campus.edu
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2 w-full"
                onClick={() => {
                  setValue('email', 'student1@campus.edu');
                  setValue('password', 'CampusDevPassword!2026');
                  setServerError('');
                }}
              >
                Fill Demo Student Login
              </Button>
            </div>
          )}

          <p className="mt-4 text-center text-xs text-slate-600">
            New student?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </MainLayout>
  );
}
