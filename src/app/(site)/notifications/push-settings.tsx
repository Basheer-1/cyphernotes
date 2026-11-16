"use client";

import {useEffect,useState} from "react";
import {registerPushOnDevice,unregisterPushOnDevice} from "./actions";

type State="checking"|"unsupported"|"off"|"on"|"busy";
function vapidBytes(base64url:string): ArrayBuffer {
  const normalized=base64url.replace(/-/g,"+").replace(/_/g,"/");
  const raw=atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,"="));
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes.buffer;
}
export function PushNotificationSettings({publicKey}:{publicKey:string|null}) {
  const [state,setState]=useState<State>("checking");
  const [message,setMessage]=useState("");
  const [isIOS,setIsIOS]=useState(false);
  useEffect(()=>{
    let active=true;

    async function check(){
      if(!("serviceWorker" in navigator) || !("PushManager" in window) ||
         !("Notification" in window) || !window.isSecureContext) {
        if(active)setState("unsupported");return;
      }
      try {
        const registration=await navigator.serviceWorker.getRegistration("/push-sw.js");
        const subscription=await registration?.pushManager.getSubscription();
        if(active)setIsIOS(/iPhone|iPad|iPod/.test(navigator.userAgent));
        if(active)setState(subscription?"on":"off");
      } catch {if(active)setState("unsupported");}
    }
    void check();
    return ()=>{active=false;};
  },[]);
  async function enable(){
    if(!publicKey)return setMessage("Push setup is not ready yet. Try again shortly.");
    setState("busy");setMessage("");
    try{
      // The browser permission prompt is only triggered after a user click.
      const permission=await Notification.requestPermission();
      if(permission!=="granted")throw Error("Push permission was not granted. Enable notifications in browser settings and try again.");
      const registration=await navigator.serviceWorker.register("/push-sw.js",{scope:"/"});
      await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      let newSubscription=false;
      if(!subscription){
        subscription=await registration.pushManager.subscribe({
          userVisibleOnly:true,applicationServerKey:vapidBytes(publicKey),
        });
        newSubscription=true;
      }
      const json=subscription.toJSON();
      if(!json.endpoint || !json.keys?.p256dh || !json.keys.auth)
        throw Error("Browser did not provide encryption keys.");
      const result=await registerPushOnDevice({
        endpoint:json.endpoint,keys:{p256dh:json.keys.p256dh,auth:json.keys.auth},
      });
      if(!result.ok){
        if(newSubscription)await subscription.unsubscribe();
        throw Error(result.error);
      }
      setState("on");
      setMessage("Phone notifications enabled for this browser. You can turn them off anytime.");
    }catch(e){setState("off");setMessage(e instanceof Error?e.message:"Could not enable push notifications.");}
  }
  async function disable(){
    setState("busy");setMessage("");
    try{
      const registration=await navigator.serviceWorker.getRegistration("/push-sw.js");
      const sub=await registration?.pushManager.getSubscription();
      if(sub){
        const result=await unregisterPushOnDevice(sub.endpoint);
        if(!result.ok)throw Error(result.error);
        await sub.unsubscribe();
      }
      setState("off");setMessage("Phone notifications disabled for this browser.");
    }catch(e){setState("on");setMessage(e instanceof Error?e.message:"Could not disable push notifications.");}
  }
  return <div className="rounded-xl border border-line p-4 sm:p-5">
    <h3 className="text-base font-semibold">Phone & browser push notifications</h3>
    <p className="mt-2 text-sm leading-6 text-muted">
      University update alerts are on by default. To receive them outside the website, allow push notifications once on this device. Receive updates and important account alerts in your phone&apos;s
      notification panel, even when SMIUNotes is closed. New notes broadcasts are disabled.
    </p>
    {isIOS && <p className="mt-3 text-sm text-muted">
      iPhone/iPad: first open SMIUNotes in Safari, tap Share → Add to Home Screen,
      then open the installed app and enable notifications here.
    </p>}
    {state==="unsupported" ? (
      <p className="mt-3 text-sm text-muted">
        This browser or browsing mode does not support Web Push here. Try recent Chrome,
        Firefox, Edge, or the installed iPhone Home Screen web app.
      </p>
    ):(
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {state==="on" ? (
          <button type="button" onClick={()=>void disable()}
            className="min-h-11 rounded-xl border border-line px-5 py-2 text-sm font-semibold">
            Disable push notifications
          </button>
        ):(
          <button type="button" onClick={()=>void enable()}
            disabled={state==="checking" || state==="busy" || !publicKey}
            className="min-h-11 rounded-xl bg-accent-fill px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {state==="checking"?"Checking browser…":state==="busy"?"Working…":"Enable push notifications"}
          </button>
        )}
        <span className="text-xs text-muted">
          {state==="on"?"Enabled on this device":state==="busy"?"Updating device…":"Browser permission required"}
        </span>
      </div>
    )}
    {!publicKey && state!=="unsupported" && <p className="mt-3 text-xs text-muted">
      Push service is preparing. The website inbox will continue to work normally.
    </p>}
    {message && <p className="mt-3 text-sm text-muted" role="status">{message}</p>}
    <p className="mt-3 text-xs leading-5 text-muted">
      You control permission per device. If you log out on a shared phone, disable push first.
      Notifications never reveal protected PDFs or verification documents.
    </p>
  </div>;
}