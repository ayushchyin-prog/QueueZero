import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { MainLayout } from '../layouts/MainLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';
import { Card } from '../components/ui/Primitives';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

const schema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: z.string().optional(),
  rollNumber: z.string().min(3, 'Roll number is required'),
  department: z.string().min(2, 'Department is required'),
  year: z.coerce.number().int().min(1).max(6),
});

type FormData = z.infer<typeof schema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { year: 2, department: 'CSE' },
  });

  const onSubmit = async (data: FormData) => {
    setErrorMsg('');
    try {
      await registerUser(data);
      showToast('Account created! Please sign in with your email and password.', 'success');
      navigate('/login');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Registration failed.'));
    }
  };

  return (
    <MainLayout>
      <div className="mx-auto max-w-lg py-6">
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold text-slate-900">Student Registration</h1>
          <p className="mt-1 text-sm text-slate-500">
            Create your campus dining profile for pre-ordering and digital tokens
          </p>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <Input
              label="Full Name"
              placeholder="Aarav Mehta"
              error={errors.name?.message}
              {...register('name')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Campus Email"
                type="email"
                placeholder="aarav@campus.edu"
                error={errors.email?.message}
                {...register('email')}
              />
              <Input
                label="Phone (optional)"
                placeholder="+91-9811100000"
                error={errors.phone?.message}
                {...register('phone')}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Roll Number"
                placeholder="2026CS099"
                error={errors.rollNumber?.message}
                {...register('rollNumber')}
              />
              <Input
                label="Department"
                placeholder="CSE"
                error={errors.department?.message}
                {...register('department')}
              />
              <Input
                label="Year"
                type="number"
                min={1}
                max={6}
                error={errors.year?.message}
                {...register('year')}
              />
            </div>
            <Input
              label="Password"
              type="password"
              placeholder="Minimum 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />
            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
              <UserPlus className="h-4 w-4" />
              Create Student Account
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </MainLayout>
  );
}
