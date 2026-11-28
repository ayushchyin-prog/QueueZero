import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Printer,
  QrCode,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { apiClient, getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Order } from '../../types';
import { formatCurrency } from '../../utils/format';
import { StaffLayout } from '../../layouts/StaffLayout';
import { Badge, Card } from '../../components/ui/Primitives';
import { Button } from '../../components/ui/Button';

export function PickupVerifyPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [inputVal, setInputVal] = useState(searchParams.get('token') || '');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verifiedData, setVerifiedData] = useState<{
    token: { tokenCode: string };
    order: Order;
  } | null>(null);
  const [collectedSuccess, setCollectedSuccess] = useState(false);

  const [scanningCamera, setScanningCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const orderMenuUrl = `${window.location.origin}/menu`;

  const { data: staffData } = useQuery<{ orders: Order[] }>({
    queryKey: ['staff-orders', 'READY'],
    queryFn: async () => (await apiClient.get('/staff/orders', { params: { status: 'READY' } })).data.data,
    refetchInterval: 10000,
  });

  const readyOrders = staffData?.orders ?? [];

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCamera(false);
  };

  useEffect(() => () => stopCamera(), []);

  const runCheck = async (rawValue: string) => {
    if (!rawValue.trim()) return;
    setChecking(true);
    setErrorMsg('');
    setVerifiedData(null);
    setCollectedSuccess(false);

    try {
      const isJson = rawValue.trim().startsWith('{');
      const res = await apiClient.post('/staff/orders/verify-pickup', {
        ...(isJson ? { qrPayload: rawValue.trim() } : { tokenCode: rawValue.trim() }),
        confirmCollection: false,
      });
      setVerifiedData(res.data.data);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to verify token.'));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const initial = searchParams.get('token');
    if (initial) void runCheck(initial);
  }, [searchParams]);

  const startCameraScan = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Camera is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanningCamera(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        showToast('Live QR auto-detect requires Chrome/Edge. You can also select a token below.', 'info');
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const val = codes[0].rawValue;
            setInputVal(val);
            stopCamera();
            void runCheck(val);
            return;
          }
        } catch {
          // ignore frame detection errors
        }
        requestAnimationFrame(() => void tick());
      };
      requestAnimationFrame(() => void tick());
    } catch {
      showToast('Unable to access camera. Check browser permissions.', 'error');
      stopCamera();
    }
  };

  const handleConfirmPickup = async () => {
    if (!verifiedData) return;
    setChecking(true);
    setErrorMsg('');
    try {
      const isCashPending =
        verifiedData.order.payment?.method === 'CASH' &&
        verifiedData.order.payment?.status === 'PENDING';

      await apiClient.post('/staff/orders/verify-pickup', {
        tokenCode: verifiedData.token.tokenCode,
        confirmCollection: true,
        collectCash: isCashPending,
      });

      setCollectedSuccess(true);
      void queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
      showToast(`Token ${verifiedData.token.tokenCode} marked COLLECTED`, 'success');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Failed to confirm pickup.'));
    } finally {
      setChecking(false);
    }
  };

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <QrCode className="h-6 w-6 text-brand-600" />
            QR Pickup Verification &amp; Order QR
          </h1>
          <p className="text-sm text-slate-500">
            Verify student pickup QR tokens or share the canteen QR code for students to scan and order
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3 items-start">
          {/* Left 2 cols: Verification & Ready Tokens */}
          <div className="lg:col-span-2 space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-semibold text-slate-700">
                  Token Code or Scanned QR Payload
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => (scanningCamera ? stopCamera() : void startCameraScan())}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {scanningCamera ? 'Stop Camera' : 'Scan with Camera'}
                </Button>
              </div>

              {scanningCamera && (
                <div className="rounded-xl overflow-hidden border border-slate-300 bg-black">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-h-60 object-cover"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  placeholder='Enter A102 or paste {"v":1,"t":"A102","s":"..."}'
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-brand-600 focus:outline-none"
                />
                <Button loading={checking} onClick={() => void runCheck(inputVal)}>
                  Verify
                </Button>
              </div>
            </Card>

            {errorMsg && (
              <Card className="p-5 border-2 border-rose-300 bg-rose-50 flex items-start gap-3">
                <ShieldAlert className="h-6 w-6 text-rose-600 shrink-0" />
                <div>
                  <p className="font-bold text-rose-900">Verification Blocked</p>
                  <p className="text-sm text-rose-700 mt-0.5">{errorMsg}</p>
                </div>
              </Card>
            )}

            {verifiedData && (
              <Card
                className={`p-6 space-y-4 border-2 ${
                  collectedSuccess
                    ? 'border-slate-300 bg-slate-50'
                    : 'border-emerald-400 bg-emerald-50/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                    <span className="text-base font-extrabold uppercase tracking-wide">
                      {collectedSuccess ? 'COLLECTED' : '✓ VERIFIED'}
                    </span>
                  </div>
                  <Badge variant={collectedSuccess ? 'neutral' : 'success'}>
                    TOKEN {verifiedData.token.tokenCode}
                  </Badge>
                </div>

                <div className="rounded-xl bg-white p-4 border border-slate-200 space-y-2">
                  <p className="text-xs text-slate-500">
                    Order {verifiedData.order.orderNumber} •{' '}
                    {verifiedData.order.counter?.name || 'Counter 1'}
                  </p>
                  <ul className="space-y-1 text-base font-bold text-slate-900">
                    {verifiedData.order.items.map((item) => (
                      <li key={item.id}>
                        {item.quantity} × {item.itemName}
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-sm">
                    <span className="text-slate-600">
                      Payment: {verifiedData.order.payment?.method} (
                      {verifiedData.order.payment?.status})
                    </span>
                    <span className="font-extrabold text-slate-900">
                      {formatCurrency(verifiedData.order.totalAmount)}
                    </span>
                  </div>
                </div>

                {!collectedSuccess ? (
                  <Button
                    size="lg"
                    className="w-full"
                    loading={checking}
                    onClick={() => void handleConfirmPickup()}
                  >
                    {verifiedData.order.payment?.method === 'CASH' &&
                    verifiedData.order.payment?.status === 'PENDING'
                      ? `Collect ${formatCurrency(verifiedData.order.totalAmount)} Cash & CONFIRM PICKUP`
                      : 'CONFIRM PICKUP'}
                  </Button>
                ) : (
                  <p className="text-center text-xs font-semibold text-slate-600">
                    Order handover complete. This token is now marked used and cannot be reused.
                  </p>
                )}
              </Card>
            )}

            {/* Ready Orders with QR Codes */}
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                  Ready for Pickup ({readyOrders.length})
                </h2>
                <Badge variant="success">Click to Verify</Badge>
              </div>
              {readyOrders.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No orders currently waiting at the pickup counter.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {readyOrders.map((order) => {
                    const tokenCode = order.token?.tokenCode || '';
                    const qrPayload = order.token
                      ? JSON.stringify({
                          v: 1,
                          t: order.token.tokenCode,
                          s: order.token.qrSignature,
                        })
                      : tokenCode;
                    return (
                      <div
                        key={order.id}
                        className="rounded-xl border border-slate-200 p-3 flex items-center gap-3 bg-slate-50/60"
                      >
                        <div className="rounded-lg bg-white p-1.5 border border-slate-200 shrink-0">
                          <QRCodeSVG value={qrPayload} size={64} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-mono text-base font-extrabold text-brand-600">
                            {tokenCode}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {order.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setInputVal(qrPayload);
                              void runCheck(qrPayload);
                            }}
                            className="mt-1 text-xs font-bold text-slate-900 hover:text-brand-600"
                          >
                            Verify &amp; Handover →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Right Col: Counter QR Code for Users to Order */}
          <Card className="overflow-hidden border-2 border-slate-900/15">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center gap-2.5">
              <Smartphone className="h-5 w-5 text-brand-400" />
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider">
                  Scan to Order QR
                </h2>
                <p className="text-[11px] text-slate-400">
                  For students at canteen tables &amp; counters
                </p>
              </div>
            </div>
            <div className="p-6 flex flex-col items-center text-center space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-inner">
                <QRCodeSVG value={orderMenuUrl} size={184} level="M" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  CampusBite Live Menu &amp; Pre-Order
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Students scan this QR code with their phone camera to browse menu items, place an order, and receive a digital token.
                </p>
                <p className="mt-2 font-mono text-[11px] text-slate-600 bg-slate-100 rounded-lg px-2.5 py-1 break-all">
                  {orderMenuUrl}
                </p>
              </div>
              <div className="flex w-full gap-2">
                <Link to="/menu" className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Menu
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print QR
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </StaffLayout>
  );
}
