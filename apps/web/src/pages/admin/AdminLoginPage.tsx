import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, ShieldCheck } from 'lucide-react';
import { MainLayout } from '../../layouts/MainLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../api/client';
import { Card } from '../../components/ui/Primitives';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

const schema = z.object({
  username: z.string().trim().min(1, 'Admin username is required'),
  password: z.string().min(1, 'Password is required'),
});

type FormData = z.infer<typeof schema>;

export function AdminLoginPage() {
  const { adminLogin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormData) => {
    setServerError('');
    try {
      const user = await adminLogin(values.username, values.password);
      showToast(`Welcome, ${user.name}! Admin Portal unlocked.`, 'success');
      navigate('/admin');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Invalid admin credentials.'));
    }
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-md py-10">
        <Card className="overflow-hidden border-2 border-slate-900/15 shadow-xl">
          <div className="bg-slate-900 px-6 py-5 text-white flex items-center gap-3">
            <div className="rounded-xl bg-brand-600 p-2.5">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                Admin & Canteen Manager Portal
              </h1>
              <p className="text-xs text-slate-400">
                Restricted access — authorized canteen management only
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {serverError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <Input
                label="Admin Username"
                type="text"
                autoComplete="username"
                placeholder="Enter admin username"
                error={errors.username?.message}
                {...register('username')}
              />
              <Input
                label="Admin Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter password"
                error={errors.password?.message}
                {...register('password')}
              />
              <Button type="submit" variant="secondary" className="w-full" size="lg" loading={isSubmitting}>
                <Lock className="h-4 w-4" />
                Enter Admin Portal
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="mt-5 border-t border-slate-200 pt-4">
                <p className="text-xs text-slate-500">
                  Local demo manager: manager@campus.edu
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2 w-full"
                  onClick={() => {
                    setValue('username', 'manager@campus.edu');
                    setValue('password', 'CampusDevPassword!2026');
                    setServerError('');
                  }}
                >
                  Fill Demo Manager Login
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>
    </MainLayout>
  );
}
