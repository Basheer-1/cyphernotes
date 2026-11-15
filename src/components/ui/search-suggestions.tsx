"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Suggestion={label:string;value:string;href?:string};
type Kind="notes"|"contributors"|"supporters";
export function SearchSuggestions({
  kind,name="q",initialValue="",placeholder,className="",id,
}:{
  kind:Kind;name?:string;initialValue?:string;placeholder:string;
  className?:string;id?:string;
}) {
  const [value,setValue]=useState(initialValue);
  const [options,setOptions]=useState<Suggestion[]>([]);
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState(-1);
  const listId=useId();
  const router=useRouter();
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!open || value.trim().length<2){return;}
    const controller=new AbortController();
    const timeout=setTimeout(()=>{
      fetch(`/api/search-suggestions?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(value.trim())}`,{
        signal:controller.signal,cache:"no-store",
      }).then(res=>res.ok?res.json():[]).then((next:Suggestion[])=>{
        if (!controller.signal.aborted) setOptions(Array.isArray(next)?next.slice(0,8):[]);
      }).catch(()=>{if(!controller.signal.aborted)setOptions([]);});
    },180);
    return ()=>{clearTimeout(timeout);controller.abort();};
  },[kind,value,open]);
  const visible=open && value.trim().length>=2 && options.length>0;
  const choose=(item:Suggestion)=>{
    setValue(item.value);
    setOpen(false);
    setActive(-1);
    if(item.href) router.push(item.href);
    else input.current?.focus();
  };
  return <div className="relative min-w-0 flex-1">
    <input ref={input} id={id} name={name} type="search" role="combobox" maxLength={100}
      value={value} autoComplete="off" aria-autocomplete="list"
      aria-expanded={visible} aria-controls={visible ? listId : undefined} aria-activedescendant={
        visible && active>=0 ? `${listId}-${active}` : undefined}
      placeholder={placeholder} className={className}
      onChange={e=>{setValue(e.target.value);setOptions([]);setOpen(true);setActive(-1);}}
      onFocus={()=>setOpen(true)}
      onBlur={()=>setTimeout(()=>setOpen(false),100)}
      onKeyDown={e=>{
        if(e.key==="Escape"){setOpen(false);setActive(-1);}
        if(e.key==="ArrowDown" && visible){e.preventDefault();setActive(x=>(x+1)%options.length);}
        if(e.key==="ArrowUp" && visible){e.preventDefault();setActive(x=>x<=0?options.length-1:x-1);}
        if(e.key==="Enter" && visible && active>=0){e.preventDefault();choose(options[active]);}
      }}/>
    {visible && <div id={listId} role="listbox" aria-label="Search suggestions"
      className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-auto rounded-xl border border-line bg-surface-solid p-1 shadow-xl">
      {options.map((option,i)=><button type="button" role="option"
        aria-selected={active===i} id={`${listId}-${i}`} key={i}
        onMouseDown={e=>e.preventDefault()} onClick={()=>choose(option)}
        className={`block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-accent/10 focus:bg-accent/10 ${active===i?"bg-accent/10":""}`}>
        {option.label}
      </button>)}
    </div>}
  </div>;
}

