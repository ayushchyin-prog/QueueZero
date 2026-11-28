import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  ChefHat,
  Clock,
  Monitor,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { MainLayout } from '../layouts/MainLayout';
import { Button } from '../components/ui/Button';
import { Badge, Card } from '../components/ui/Primitives';

export function LandingPage() {
  return (
    <MainLayout>
      <div className="space-y-16 pb-8">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-12 sm:px-12 sm:py-16 text-white shadow-xl">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <Badge variant="brand" className="mb-4">
                <Sparkles className="h-3.5 w-3.5" />
                Smart Campus Canteen Pre-Order & Token System
              </Badge>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Order Before You Reach the Canteen.
              </h1>
              <p className="mt-4 text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                Skip crowded break-time queues. Pre-order from your classroom, get an instant
                digital token & QR code, track kitchen prep live, and walk straight to pickup.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/menu">
                  <Button size="lg">
                    Browse Live Menu
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="border border-slate-600 !bg-slate-800 !text-white hover:!bg-slate-700"
                  >
                    Student / Staff Login
                  </Button>
                </Link>
                <Link to="/now-serving">
                  <Button
                    variant="ghost"
                    size="lg"
                    className="border border-slate-700/70 !text-slate-100 hover:!bg-slate-800"
                  >
                    <Monitor className="h-4 w-4" />
                    Now Serving Display
                  </Button>
                </Link>
              </div>
            </motion.div>

            {/* Live token & queue preview card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="mx-auto w-full max-w-md"
            >
              <div className="rounded-2xl border border-slate-700/80 bg-slate-800/90 p-6 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-700 pb-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-slate-400">
                      Digital Token
                    </p>
                    <p className="font-mono text-3xl font-extrabold text-brand-400">
                      A102
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-bold text-emerald-300">
                    PREPARING
                  </span>
                </div>
                <div className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between text-slate-300">
                    <span>2 × Masala Dosa</span>
                    <span className="font-semibold">₹120</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>1 × Adrak Masala Tea</span>
                    <span className="font-semibold">₹20</span>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-900/90 p-3.5 text-xs">
                  <div>
                    <p className="text-slate-400">Orders Ahead</p>
                    <p className="mt-0.5 text-base font-bold text-white">2 Orders</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Estimated Wait</p>
                    <p className="mt-0.5 text-base font-bold text-brand-400">~8 mins</p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* How it works */}
        <section>
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              How CampusBite Eliminates Canteen Crowds
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Built for short 15-minute college breaks with real-time WebSocket updates.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Clock,
                title: '1. Pre-Order in Class',
                desc: 'Browse live menu availability, pick a 15-min pickup slot, and check out in seconds.',
              },
              {
                icon: QrCode,
                title: '2. Get Digital QR Token',
                desc: 'Receive a unique sequential token (e.g., A102) and tamper-proof QR code.',
              },
              {
                icon: ChefHat,
                title: '3. Track Kitchen Live',
                desc: 'Watch RECEIVED → PREPARING → READY stages update live without refreshing.',
              },
              {
                icon: Bell,
                title: '4. Walk Up & Collect',
                desc: 'Get notified when ready, verify your token on Now Serving, scan QR, and go.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.title} className="p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Key Safeguards */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700 shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Server-Verified Prices, Slot Caps & One-Time QR Security
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Every order total is recalculated server-side, pickup slots prevent overbooking,
                and QR tokens block duplicate pickups automatically.
              </p>
            </div>
          </div>
          <Link to="/menu" className="shrink-0">
            <Button>Explore Menu</Button>
          </Link>
        </section>

        <footer className="border-t border-slate-200 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <p>CampusBite — Smart Campus Canteen Pre-Order &amp; Token System</p>
          <div className="flex items-center gap-4">
            <Link to="/register" className="hover:text-slate-900">
              Create Student Account
            </Link>
            <Link to="/login" className="hover:text-slate-900">
              Student Login
            </Link>
            <Link to="/admin/login" className="hover:text-slate-900">
              Admin Portal
            </Link>
          </div>
        </footer>
      </div>
    </MainLayout>
  );
}
