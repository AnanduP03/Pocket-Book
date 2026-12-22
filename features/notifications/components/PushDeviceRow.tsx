"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Smartphone } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { SettingsRow } from "@/features/settings/components/SettingsRow";
import { subscribePushAction, unsubscribePushAction } from "../actions";

type Status = "checking" | "unsupported" | "denied" | "off" | "on";

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** "Send to this device": opt-in browser push for the daily digest. */
export function PushDeviceRow({ publicKey }: { publicKey: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const done = (s: Status) => live && setStatus(s);
    if (!supported()) {
      void Promise.resolve().then(() => done("unsupported"));
    } else if (Notification.permission === "denied") {
      void Promise.resolve().then(() => done("denied"));
    } else {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => done(sub ? "on" : "off"))
        .catch(() => done("off"));
    }
    return () => {
      live = false;
    };
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const res = await subscribePushAction(sub.toJSON()).catch(() => null);
      if (!res?.ok) {
        await sub.unsubscribe().catch(() => {});
        toast.error(res?.error.message ?? "Couldn't reach the server. Try again.");
        setStatus("off");
        return;
      }
      setStatus("on");
      toast.success("This device will get a short daily digest");
    } catch {
      toast.error("This browser couldn't turn on notifications.");
      setStatus("off");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await unsubscribePushAction(sub.endpoint).catch(() => null);
        await sub.unsubscribe();
      }
      setStatus("off");
      toast.success("Notifications off for this device");
    } catch {
      toast.error("Couldn't turn notifications off. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const description =
    status === "unsupported"
      ? "This browser can't receive notifications. On iPhone, add Pocketbook to your Home Screen first."
      : status === "denied"
        ? "Notifications are blocked for Pocketbook in this browser's settings."
        : "At most one a day, 7am–10pm your time, only when something's new. Shows bill names and amounts on your lock screen.";

  return (
    <SettingsRow
      icon={<Smartphone className="h-4 w-4" />}
      label="Send to this device"
      description={description}
      trailing={
        <Switch
          checked={status === "on"}
          onCheckedChange={(v) => void (v ? enable() : disable())}
          disabled={busy || status === "checking" || status === "unsupported" || status === "denied"}
          ariaLabel="Send notifications to this device"
        />
      }
    />
  );
}
