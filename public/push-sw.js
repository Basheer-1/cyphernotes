/* SMIUNotes opt-in Web Push. Do not cache private notes or authentication data. */
self.addEventListener("push", function(event) {
  let payload={};
  try { payload=event.data ? event.data.json() : {}; } catch {}
  const title=typeof payload.title==="string" ? payload.title.slice(0,120) : "SMIUNotes";
  const body=typeof payload.body==="string" ? payload.body.slice(0,240) : "You have a new notification.";
  const url=typeof payload.url==="string" && /^\/(?!\/)[a-zA-Z0-9_/-]{1,190}$/.test(payload.url)
    ? payload.url : "/notifications";
  event.waitUntil(self.registration.showNotification(title,{
    body,
    icon:"/android-chrome-192x192.png",
    badge:"/favicon-32x32.png",
    tag:typeof payload.tag==="string" ? payload.tag.slice(0,128) : undefined,
    data:{url},
  }));
});
self.addEventListener("notificationclick",function(event){
  event.notification.close();
  const path=event.notification.data?.url || "/notifications";
  const url=new URL(path,self.location.origin).href;
  event.waitUntil((async function(){
    const all=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const existing=all.find(c=>c.url.startsWith(self.location.origin) && "focus" in c);
    if(existing){await existing.navigate(url);return existing.focus();}
    return self.clients.openWindow(url);
  })());
});