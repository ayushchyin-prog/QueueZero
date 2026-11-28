import { useAuth } from '../context/AuthContext';
import { MainLayout } from '../layouts/MainLayout';
import { Badge, Card } from '../components/ui/Primitives';

export function ProfilePage() {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <MainLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Campus Profile</h1>
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{user.name}</h2>
              <p className="text-sm text-slate-500">{user.email}</p>
            </div>
            <Badge variant="brand">{user.role}</Badge>
          </div>
          {user.studentProfile && (
            <div className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Roll Number</p>
                <p className="font-mono font-bold text-slate-900">
                  {user.studentProfile.rollNumber}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="font-semibold text-slate-900">
                  {user.studentProfile.department}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Year</p>
                <p className="font-semibold text-slate-900">Year {user.studentProfile.year}</p>
              </div>
            </div>
          )}
          {user.staffProfile && (
            <div className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Employee Code</p>
                <p className="font-mono font-bold text-slate-900">
                  {user.staffProfile.employeeCode}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Designation</p>
                <p className="font-semibold text-slate-900">
                  {user.staffProfile.designation}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Assigned Canteen</p>
                <p className="font-semibold text-slate-900">
                  {user.staffProfile.canteenName || 'Main Campus Canteen'}
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </MainLayout>
  );
}
