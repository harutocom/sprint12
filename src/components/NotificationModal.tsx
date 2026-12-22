"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Send, Smartphone, X } from "lucide-react";

interface NotificationModalProps {
  open: boolean;
  onClose: () => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    bytes[i] = rawData.charCodeAt(i);
  }
  return bytes.buffer;
}

export function NotificationModal({ open, onClose }: NotificationModalProps) {
  const [supported, setSupported] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [vapidPublicKey, setVapidPublicKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [subscribed, setSubscribed] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [morningEnabled, setMorningEnabled] = useState(true);
  const [eveningEnabled, setEveningEnabled] = useState(true);
  const [wamEnabled, setWamEnabled] = useState(true);
  const [morningHour, setMorningHour] = useState(8);
  const [eveningHour, setEveningHour] = useState(22);
  const [wamHour, setWamHour] = useState(20);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    async function load() {
      setLoading(true);
      setMessage(null);

      const isSupported =
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      if (!isSupported) {
        if (!cancelled) {
          setSupported(false);
          setLoading(false);
        }
        return;
      }

      try {
        const configRes = await fetch("/api/push/config", {
          cache: "no-store",
        });
        const config = (await configRes.json()) as {
          configured: boolean;
          vapidPublicKey: string;
        };
        if (cancelled) return;
        setConfigured(config.configured);
        setVapidPublicKey(config.vapidPublicKey);

        const reg = await navigator.serviceWorker.register("/sw.js");
        const existing = await reg.pushManager.getSubscription();
        if (cancelled) return;

        if (existing) {
          setEndpoint(existing.endpoint);
          const subRes = await fetch(
            `/api/push/subscribe?endpoint=${encodeURIComponent(existing.endpoint)}`,
            { cache: "no-store" },
          );
          if (subRes.ok) {
            const subData = (await subRes.json()) as {
              subscribed: boolean;
              morningEnabled?: boolean;
              eveningEnabled?: boolean;
              wamEnabled?: boolean;
              morningHour?: number;
              eveningHour?: number;
              wamHour?: number;
            };
            if (!cancelled) {
              setSubscribed(subData.subscribed);
              if (typeof subData.morningEnabled === "boolean") {
                setMorningEnabled(subData.morningEnabled);
              }
              if (typeof subData.eveningEnabled === "boolean") {
                setEveningEnabled(subData.eveningEnabled);
              }
              if (typeof subData.wamEnabled === "boolean") {
                setWamEnabled(subData.wamEnabled);
              }
              if (typeof subData.morningHour === "number") {
                setMorningHour(subData.morningHour);
              }
              if (typeof subData.eveningHour === "number") {
                setEveningHour(subData.eveningHour);
              }
              if (typeof subData.wamHour === "number") {
                setWamHour(subData.wamHour);
              }
            }
          }
        } else {
          setSubscribed(false);
          setEndpoint(null);
        }
      } catch {
        if (!cancelled) {
          setMessage({
            type: "error",
            text: "通知設定の読み込みに失敗しました。",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  async function handleEnable() {
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage({
          type: "error",
          text: "通知が許可されませんでした。ブラウザ／端末設定から許可してください。",
        });
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = sub.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: json.keys,
          morningEnabled,
          eveningEnabled,
          wamEnabled,
          morningHour,
          eveningHour,
          wamHour,
        }),
      });
      if (!res.ok) throw new Error("登録に失敗しました");

      setEndpoint(sub.endpoint);
      setSubscribed(true);
      setMessage({ type: "ok", text: "この端末の通知をONにしました。" });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "通知の登録に失敗しました。",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      const targetEndpoint = sub?.endpoint ?? endpoint;
      if (sub) {
        await sub.unsubscribe();
      }
      if (targetEndpoint) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: targetEndpoint }),
        });
      }
      setSubscribed(false);
      setEndpoint(null);
      setMessage({ type: "ok", text: "この端末の通知をOFFにしました。" });
    } catch {
      setMessage({ type: "error", text: "解除に失敗しました。" });
    } finally {
      setBusy(false);
    }
  }

  async function patchSetting(payload: Record<string, boolean | number>) {
    if (!subscribed || !endpoint) return;
    setMessage(null);
    try {
      const res = await fetch("/api/push/subscribe", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, ...payload }),
      });
      if (!res.ok) throw new Error("update failed");
      setMessage({ type: "ok", text: "通知設定を保存しました。" });
    } catch {
      setMessage({ type: "error", text: "設定の更新に失敗しました。" });
    }
  }

  async function handleSendTest() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "テスト送信に失敗しました");
      }
      const result = (await res.json()) as { sent: number };
      if (result.sent > 0) {
        setMessage({
          type: "ok",
          text: "テスト通知を送信しました！数秒以内に届きます。",
        });
      } else {
        setMessage({
          type: "error",
          text: "送信できませんでした。一度OFF→ONで登録し直してください。",
        });
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "テスト送信に失敗しました。",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              リマインド通知設定
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {loading ? (
            <div className="space-y-2 py-6">
              <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : !supported ? (
            <div className="rounded-xl bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-800">
              この環境は Web Push 通知に対応していません。PCの Chrome / Safari
              や、iPhoneで「ホーム画面に追加」したアプリから開いてください。
            </div>
          ) : !configured ? (
            <div className="rounded-xl bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-800">
              サーバー側の環境変数（
              <code className="font-mono">VAPID_PUBLIC_KEY</code>{" "}
              など）が未設定です。Vercel
              に設定・再デプロイ後、ここから通知をONにできます。
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    この端末への通知
                  </p>
                  <p className="text-xs text-slate-500">
                    {subscribed ? "通知ON（受信中）" : "通知OFF"}
                  </p>
                </div>
                {subscribed ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDisable}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <BellOff className="h-3.5 w-3.5" />
                    <span>OFFにする</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleEnable}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>ONにする</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  通知タイミング（選んだ時間帯に通知が届きます・日本時間）
                </p>

                {/* Morning */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      朝の確認
                    </p>
                    <p className="text-xs text-slate-500">今日の戦術件数</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <select
                      aria-label="朝の確認の時刻"
                      value={morningHour}
                      onChange={(e) => {
                        const h = Number(e.target.value);
                        setMorningHour(h);
                        void patchSetting({ morningHour: h });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 tabular-nums outline-none focus:border-indigo-500"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="checkbox"
                      aria-label="朝の確認をON"
                      checked={morningEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setMorningEnabled(next);
                        void patchSetting({ morningEnabled: next });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </div>
                </div>

                {/* Evening */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      夜の振り返り
                    </p>
                    <p className="text-xs text-slate-500">
                      チェック＆ジャーナル
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <select
                      aria-label="夜の振り返りの時刻"
                      value={eveningHour}
                      onChange={(e) => {
                        const h = Number(e.target.value);
                        setEveningHour(h);
                        void patchSetting({ eveningHour: h });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 tabular-nums outline-none focus:border-indigo-500"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="checkbox"
                      aria-label="夜の振り返りをON"
                      checked={eveningEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setEveningEnabled(next);
                        void patchSetting({ eveningEnabled: next });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </div>
                </div>

                {/* Sunday WAM */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      日曜WAM
                    </p>
                    <p className="text-xs text-slate-500">
                      今週スコア確認＆来週計画
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <select
                      aria-label="日曜WAMの時刻"
                      value={wamHour}
                      onChange={(e) => {
                        const h = Number(e.target.value);
                        setWamHour(h);
                        void patchSetting({ wamHour: h });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 tabular-nums outline-none focus:border-indigo-500"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {formatHour(h)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="checkbox"
                      aria-label="日曜WAMをON"
                      checked={wamEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setWamEnabled(next);
                        void patchSetting({ wamEnabled: next });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </div>
                </div>
              </div>

              {subscribed && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendTest}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>テスト通知を送る</span>
                </button>
              )}
            </>
          )}

          {message && (
            <p
              className={`rounded-xl px-3 py-2 text-xs font-medium ${
                message.type === "ok"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {message.text}
            </p>
          )}

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
            <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              iPhone の場合は Safari の共有メニュー →「ホーム画面に追加」したアイコンから開くと通知をONにできます。
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
