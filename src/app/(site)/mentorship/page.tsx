"use client";
import { useState } from "react";

const initial = [
 {id:1,name:"Demo Mentor A",department:"Computer Science",topic:"Programming",date:"2026-11-30",time:"10:00"},
 {id:2,name:"Demo Mentor B",department:"Business Administration",topic:"Career guidance",date:"2026-11-30",time:"11:00"},
 {id:3,name:"Demo Mentor C",department:"Computer Science",topic:"Programming",date:"2026-11-30",time:"12:00"},
 {id:4,name:"Demo Mentor A",department:"Computer Science",topic:"Programming",date:"2026-12-01",time:"10:00"},
 {id:5,name:"Demo Mentor C",department:"Computer Science",topic:"Programming",date:"2026-12-01",time:"11:00"},
 {id:6,name:"Demo Mentor B",department:"Business Administration",topic:"Career guidance",date:"2026-12-01",time:"12:00"},
];
type Slot = typeof initial[number];
type Booking = {slot:Slot; student:string; topic:string; status:"Confirmed"|"Completed"|"Cancelled"};
const panel="rounded-2xl border border-current/15 p-5 sm:p-7";
const field="w-full rounded-xl border border-current/25 bg-transparent px-3 py-3";
const primary="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const secondary="rounded-xl border border-current/25 px-4 py-2 font-medium";
export default function MentorshipPage(){
 const [view,setView]=useState("Student");
 const [slots,setSlots]=useState(initial);
 const [bookings,setBookings]=useState<Booking[]>([]);
 const [student,setStudent]=useState("Demo Student");
 const [topic,setTopic]=useState("Programming");
 const [date,setDate]=useState("2026-11-30");
 const [time,setTime]=useState("10:00");
 const [alternatives,setAlternatives]=useState<Slot[]>([]);
 const [message,setMessage]=useState("");
 const [mentor,setMentor]=useState("Demo Mentor A");
 const [newDate,setNewDate]=useState("2026-12-02");
 const [newTime,setNewTime]=useState("10:00");
 const free=slots.filter(s=>!bookings.some(b=>b.slot.id===s.id&&b.status!=="Cancelled"));
 function book(s:Slot){
  if(!free.some(f=>f.id===s.id)||!student.trim())return;
  setBookings(prev=>[...prev,{slot:s,student:student.trim(),topic,status:"Confirmed"}]);
  setAlternatives([]);setMessage("Session confirmed with "+s.name+". A simulated notification is now visible in the mentor workspace.");
 }
 function request(){
  const exact=free.find(s=>s.topic===topic&&s.date===date&&s.time===time);
  if(exact){book(exact);return;}
  const next=free.filter(s=>s.topic===topic&&s.date+"T"+s.time>date+"T"+time).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,3);
  setAlternatives(next);setMessage(next.length?"No mentor available at your preferred time. Choose an alternative below.":"No later matching slots are available. Try an earlier date or another topic.");
 }
 function change(i:number,status:Booking["status"]){setBookings(prev=>prev.map((b,j)=>j===i?{...b,status}:b));}
 function addSlot(){
  const source=initial.find(s=>s.name===mentor)!;
  if(slots.some(s=>s.name===mentor&&s.date===newDate&&s.time===newTime)){setMessage("This mentor already has that slot.");return;}
  setSlots(prev=>[...prev,{...source,id:Math.max(...prev.map(s=>s.id))+1,date:newDate,time:newTime}]);setMessage("Demo availability added.");
 }
 return <main className="mx-auto max-w-5xl space-y-6 px-4 py-12">
 <header className="space-y-3"><span className="rounded-full bg-blue-700/10 px-3 py-1 text-sm font-semibold">DSA preview · Demo data only</span><h1 className="text-4xl font-bold sm:text-5xl">Mentorship</h1><p className="max-w-2xl text-lg opacity-80">Connect with experienced senior students for personalised, one-to-one academic and career guidance.</p><p className="text-sm opacity-70">Interactive demonstration. No real bookings, accounts or notifications are created. Data resets on refresh. All times are Pakistan time; sessions last 30 minutes.</p></header>
 <nav aria-label="Demo role" className="flex flex-wrap gap-2">{["Student","Mentor","Admin / DSA"].map(v=><button key={v} type="button" aria-pressed={view===v} onClick={()=>{setView(v);setMessage("");}} className={view===v?primary:secondary}>{v}</button>)}</nav>
 {message&&<p role="status" className="rounded-xl border border-blue-500/40 p-4">{message}</p>}
 {view==="Student"&&<><section className={panel}><h2 className="mb-4 text-2xl font-bold">Apply for a one-to-one session</h2><form className="grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();request();}}><label>Demo student name<input className={field} value={student} required maxLength={80} onChange={e=>{setStudent(e.target.value);setAlternatives([]);}}/></label><label>Guidance topic<select className={field} value={topic} onChange={e=>{setTopic(e.target.value);setAlternatives([]);}}>{["Programming","Career guidance"].map(t=><option key={t}>{t}</option>)}</select></label><label>Preferred date<input className={field} type="date" required value={date} onChange={e=>{setDate(e.target.value);setAlternatives([]);}}/></label><label>Preferred time<input className={field} type="time" required value={time} onChange={e=>{setTime(e.target.value);setAlternatives([]);}}/></label><button className={primary}>Find my mentor</button></form>
 {alternatives.length>0&&<div className="mt-6 space-y-3"><h3 className="font-bold">Alternative available slots</h3>{alternatives.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-current/15 p-3"><span>{s.date} · {s.time} · {s.name}</span><button className={secondary} onClick={()=>book(s)}>Book this slot</button></div>)}</div>}</section><section className={panel}><h2 className="mb-4 text-xl font-bold">My sessions (demo)</h2>{bookings.length===0&&<p>No sessions booked yet.</p>}{bookings.map((b,i)=><article key={i} className="mb-3 rounded-xl border border-current/15 p-4"><p className="font-bold">{b.slot.name} · {b.status}</p><p>{b.topic} · {b.slot.date} at {b.slot.time}</p><p className="text-sm opacity-70">Demo venue: Student Affairs Office</p>{b.status==="Confirmed"&&<button className={secondary} onClick={()=>change(i,"Cancelled")}>Cancel session</button>}</article>)}</section></>}
 {view==="Mentor"&&<section className={panel}><h2 className="text-2xl font-bold">Mentor workspace</h2><label className="mt-4 block">Preview mentor<select className={field} value={mentor} onChange={e=>setMentor(e.target.value)}>{Array.from(new Set(initial.map(s=>s.name))).map(n=><option key={n}>{n}</option>)}</select></label><h3 className="mt-5 font-semibold">Assigned sessions / simulated notifications</h3>{!bookings.some(b=>b.slot.name===mentor)&&<p className="mt-2">No assignments yet.</p>}{bookings.map((b,i)=>b.slot.name===mentor&&<article key={i} className="mt-3 rounded-xl border border-current/15 p-4"><p>{b.student} · {b.topic} · {b.status}</p><p>{b.slot.date} at {b.slot.time}</p>{b.status==="Confirmed"&&<button className={secondary} onClick={()=>change(i,"Completed")}>Mark completed</button>}</article>)}<h3 className="mt-6 font-semibold">Available slots</h3>{free.filter(s=>s.name===mentor).map(s=><p key={s.id}>{s.date} · {s.time}</p>)}</section>}
 {view==="Admin / DSA"&&<section className={panel}><h2 className="text-2xl font-bold">Mentorship administration</h2><div className="my-4 grid grid-cols-3 gap-2">{[["Mentors",3],["Available",free.length],["Bookings",bookings.filter(b=>b.status==="Confirmed").length]].map(([label,count])=><div key={label} className="rounded-xl border border-current/15 p-3"><strong className="text-2xl">{count}</strong><p className="text-sm">{label}</p></div>)}</div><h3 className="font-semibold">Add mentor availability</h3><form className="my-4 grid gap-3 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();addSlot();}}><label>Mentor<select className={field} value={mentor} onChange={e=>setMentor(e.target.value)}>{Array.from(new Set(initial.map(s=>s.name))).map(n=><option key={n}>{n}</option>)}</select></label><label>Date<input className={field} required type="date" value={newDate} onChange={e=>setNewDate(e.target.value)}/></label><label>Time<input className={field} required type="time" step={1800} value={newTime} onChange={e=>setNewTime(e.target.value)}/></label><button className={primary}>Add demo slot</button></form><h3 className="font-semibold">All sessions</h3>{bookings.length===0&&<p>No bookings yet.</p>}{bookings.map((b,i)=><article key={i} className="mt-3 rounded-xl border border-current/15 p-4"><p>{b.student} → {b.slot.name} · {b.status}</p><p>{b.slot.date} at {b.slot.time}</p>{b.status==="Confirmed"&&<button className={secondary} onClick={()=>change(i,"Cancelled")}>Cancel booking</button>}</article>)}</section>}
 </main>;
}
