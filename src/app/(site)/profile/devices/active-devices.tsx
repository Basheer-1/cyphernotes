"use client";
import { useActionState } from "react";
import { removeDevice, renameDevice, type DeviceActionState } from "./actions";
import { studentLogout } from "@/app/verify/actions";

export type DeviceSession = {
  id: string; nickname: string|null; user_agent: string;
  created_at: string; last_seen: string; current: boolean;
};
const initial: DeviceActionState = {};
function deviceDescription(ua: string) {
  const os = /android/i.test(ua)?"Android phone/tablet":
    /iphone|ipad/i.test(ua)?"iPhone / iPad":
    /windows/i.test(ua)?"Windows computer":
    /macintosh|mac os/i.test(ua)?"Mac computer":
    /linux/i.test(ua)?"Linux computer":"Unknown device";
  const browser = /firefox/i.test(ua)?"Firefox":
    /edg\//i.test(ua)?"Edge":
    /opr\//i.test(ua)?"Opera":
    /chrome|chromium/i.test(ua)?"Chrome / Chromium":
    /safari/i.test(ua)?"Safari":"Browser";
  return os + " · " + browser;
}
function DeviceRow({device}:{device:DeviceSession}) {
  const [removeState,removeAction,removing]=useActionState(removeDevice,initial);
  const [renameState,renameAction,renaming]=useActionState(renameDevice,initial);
  return <li className="space-y-3 rounded-xl border border-line bg-surface-solid p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <p className="font-semibold">{device.nickname || deviceDescription(device.user_agent)} {device.current && <span className="text-xs font-medium text-accent">(This device)</span>}</p>
        <p className="text-xs text-muted">{deviceDescription(device.user_agent)}</p>
        <p className="text-xs text-muted">Last active: {new Date(device.last_seen).toLocaleString()}</p>
      </div>
      {!device.current && <form action={removeAction}>
        <input type="hidden" name="session_id" value={device.id}/>
        <button disabled={removing} type="submit" className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold text-accent disabled:opacity-50">{removing?"Removing…":"Sign out device"}</button>
      </form>}
    </div>
    <form action={renameAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="session_id" value={device.id}/>
      <label className="flex-1 text-xs font-medium text-muted">Device nickname
        <input name="nickname" maxLength={60} minLength={2} required defaultValue={device.nickname || ""}
          placeholder="e.g. My phone, Office laptop"
          className="mt-1 min-h-10 w-full rounded-lg border border-line bg-background px-3 text-sm text-foreground" />
      </label>
      <button type="submit" disabled={renaming} className="min-h-10 rounded-lg border border-line px-3 text-sm disabled:opacity-50">Save name</button>
    </form>
    {(removeState.error || removeState.success || renameState.error || renameState.success) &&
      <p role="status" className="text-xs text-muted">{removeState.error || removeState.success || renameState.error || renameState.success}</p>}
  </li>;
}
export function ActiveDevices({ devices }: {devices:DeviceSession[]}) {
  return <section className="mt-8 space-y-4 rounded-xl border border-line p-5" aria-labelledby="profile-devices">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="profile-devices" className="text-lg font-semibold">Active devices</h2>
      <p className="text-sm text-muted">{devices.length} / 4 active sessions</p>
    </div>
    <p className="text-sm text-muted">You can be signed in on up to four devices. Identify a device by its browser and operating system, or give it a custom name. Removing a device revokes its session.</p>
    {devices.length ? <ul className="space-y-3">{devices.map(device=><DeviceRow key={device.id} device={device}/>)}</ul>
      : <p className="text-sm text-muted">No active device sessions found.</p>}
    <form action={studentLogout}>
      <input type="hidden" name="all" value="true"/>
      <button className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold text-accent">Sign out of all devices</button>
    </form>
    <p className="text-xs text-muted">Each browser session counts as one slot. If you reach four, sign out an existing session before signing in on another device.</p>
  </section>;
}
