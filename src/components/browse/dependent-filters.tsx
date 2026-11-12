"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { Filters } from "@/lib/browse/filters";
import type { NoteFilterFacet } from "@/lib/browse/data";

type Department = { id: string; name: string };
type Field = "department" | "semester" | "subject" | "lecturer";
type Options = Pick<Filters, Field>;
const fields: Field[] = ["department", "semester", "subject", "lecturer"];
const empty: Options = { department: "", semester: "", subject: "", lecturer: "" };
const fieldClass = "mt-2 w-full rounded-xl border border-line bg-surface-solid px-3 py-3 text-foreground disabled:opacity-55";

function matches(row: NoteFilterFacet, f: Options, except?: Field) {
  return (!f.department || except === "department" || row.department_id === f.department)
    && (!f.semester || except === "semester" || row.semester === Number(f.semester))
    && (!f.subject || except === "subject" || row.subject_id === f.subject)
    && (!f.lecturer || except === "lecturer" || row.lecturer_name?.toLocaleLowerCase() === f.lecturer.toLocaleLowerCase());
}
function reconcile(changed: Field, incoming: Options, facets: NoteFilterFacet[]): Options {
  const chosen = { ...empty };
  // Keep the field just changed; retain other selections only if still compatible.
  for (const field of [changed, ...fields.filter((f) => f !== changed)]) {
    const value = incoming[field];
    if (!value) continue;
    const candidate = { ...chosen, [field]: value };
    if (facets.some((row) => matches(row, candidate))) chosen[field] = value;
  }
  return chosen;
}

/** Match partial words and minor spelling errors without a network search. */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length-b.length)>2) return 3;
  let previous=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    for(let j=1;j<=b.length;j++){
      next[j]=Math.min(next[j-1]+1,previous[j]+1,
        previous[j-1]+(a[i-1]===b[j-1]?0:1));
    }
    previous=next;
  }
  return previous[b.length];
}
function related(phrase: string, query: string): boolean {
  const text=phrase.toLocaleLowerCase();
  if(text.includes(query)) return true;
  const words=text.split(/[^a-z0-9]+/).filter(Boolean);
  return query.split(/\s+/).every((term)=>words.some((word)=>
    word.startsWith(term) || (term.length>=4 &&
      editDistance(word,term)<= (term.length>=7?2:1))
  ));
}

export function DependentFilters({
  filters,
  departments,
  facets,
}: {
  filters: Filters;
  departments: Department[];
  facets: NoteFilterFacet[];
}) {
  const [selections, setSelections] = useState<Options>(() => {
    let state = { ...empty };
    for (const field of fields) {
      if (!filters[field]) continue;
      state = reconcile(field, { ...state, [field]: filters[field] }, facets);
    }
    return state;
  });
  const [q, setQ] = useState(filters.q);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sort, setSort] = useState(filters.sort);
  const change = (field: Field, value: string) => {
    setSelections((old) => reconcile(field, { ...old, [field]: value }, facets));
    setShowSuggestions(false);
  };

  const options = useMemo(() => {
    const relevant = (field: Field) => facets.filter((row) => matches(row, selections, field));
    const deptIds = new Set(relevant("department").map((row) => row.department_id));
    const semesters = [...new Set(relevant("semester").map((row) => row.semester))].sort((a,b) => a-b);
    const subjectIds = new Map(facets.map((row) => [row.subject_id, row]));
    const ids = new Set(relevant("subject").map((row) => row.subject_id));
    const subjects = [...ids].map((id) => subjectIds.get(id)!).sort((a,b) =>
      a.subject_code.localeCompare(b.subject_code, undefined, {numeric: true}) ||
      a.subject_name.localeCompare(b.subject_name));
    const lecturers = [...new Set(relevant("lecturer").map((row) => row.lecturer_name).filter((name): name is string => !!name))]
      .sort((a,b) => a.localeCompare(b));
    return {
      departments: departments.filter((d) => deptIds.has(d.id)).sort((a,b)=>a.name.localeCompare(b.name)),
      semesters, subjects, lecturers,
    };
  }, [facets, selections, departments]);

  const suggestions = useMemo(() => {
    const term = q.trim().toLocaleLowerCase();
    if (term.length < 2) return [] as Array<{type: Field; value: string; label: string}>;
    const found: Array<{type: Field; value: string; label: string}> = [];
    for (const d of departments)
      if (facets.some((row)=>row.department_id===d.id) && related(d.name,term))
        found.push({type:"department",value:d.id,label:`Department · ${d.name}`});
    const seen = new Set<string>();
    for (const f of facets) {
      if (!seen.has(f.subject_id) && related(`${f.subject_code} ${f.subject_name}`,term)) {
        found.push({type:"subject",value:f.subject_id,label:`Subject · ${f.subject_code} — ${f.subject_name}`});
        seen.add(f.subject_id);
      }
    }
    for (const lecturer of [...new Set(facets.map((f)=>f.lecturer_name).filter((n):n is string=>!!n))])
      if (related(lecturer,term))
        found.push({type:"lecturer",value:lecturer,label:`Lecturer · ${lecturer}`});
    return found.slice(0,8);
  }, [q, departments, facets]);

  const chooseSuggestion = (item: (typeof suggestions)[number]) => {
    change(item.type,item.value);
    setQ("");
    setShowSuggestions(false);
  };

  return (
    <form action="/browse" method="get"
      className="glass-panel mb-8 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3"
      role="search" aria-label="Filter published notes">
      <label className="relative text-sm">
        Search notes
        <input className={fieldClass} type="search" name="q" value={q}
          onChange={(event) => {setQ(event.target.value);setShowSuggestions(true);}}
          onFocus={()=>setShowSuggestions(true)}
          onKeyDown={(event)=>{if(event.key==="Escape")setShowSuggestions(false);}}
          maxLength={100} autoComplete="off" aria-autocomplete="list"
          aria-controls="browse-search-suggestions"
          placeholder="Title, department, subject or lecturer"/>
        {showSuggestions && suggestions.length>0 && (
          <div id="browse-search-suggestions" role="listbox"
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-xl border border-line bg-surface-solid p-1 shadow-xl">
            {suggestions.map((item,i)=><button
              key={item.type+item.value+i} role="option" aria-selected="false"
              type="button" onClick={()=>chooseSuggestion(item)}
              className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-accent/10 focus:bg-accent/10">
              {item.label}
            </button>)}
          </div>
        )}
      </label>
      <label className="text-sm">
        Department
        <select className={fieldClass} name="department" value={selections.department}
          disabled={options.departments.length===0}
          onChange={(event)=>change("department",event.target.value)}>
          <option value="">All departments</option>
          {options.departments.map((d)=><option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="text-sm">
        Semester
        <select className={fieldClass} name="semester" value={selections.semester}
          disabled={options.semesters.length===0}
          onChange={(event)=>change("semester",event.target.value)}>
          <option value="">All semesters</option>
          {options.semesters.map((s)=><option key={s} value={s}>Semester {s}</option>)}
        </select>
      </label>
      <label className="text-sm">
        Subject
        <select className={fieldClass} name="subject" value={selections.subject}
          disabled={options.subjects.length===0}
          onChange={(event)=>change("subject",event.target.value)}>
          <option value="">All subjects</option>
          {options.subjects.map((s)=><option key={s.subject_id} value={s.subject_id}>
            {s.subject_code} — {s.subject_name} ({departments.find((d)=>d.id===s.department_id)?.name ?? "Department"}, Sem {s.semester})
          </option>)}
        </select>
      </label>
      <label className="text-sm">
        Lecturer
        <select className={fieldClass} name="lecturer" value={selections.lecturer}
          disabled={options.lecturers.length===0}
          onChange={(event)=>change("lecturer",event.target.value)}>
          <option value="">All lecturers</option>
          {options.lecturers.map((name)=><option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label className="text-sm">
        Sort by
        <select className={fieldClass} name="sort" value={sort} onChange={(event)=>setSort(event.target.value as Filters["sort"])}>
          <option value="course">Course code A–Z</option>
          <option value="relevance">Best match</option>
          <option value="recent">Recently updated</option>
          <option value="title">Title A–Z</option>
        </select>
      </label>
      <div className="flex items-end gap-5">
        <button type="submit" className="min-h-12 rounded-xl bg-accent-fill px-6 py-3 font-semibold text-white">Search</button>
        <Link href="/browse" className="py-3 text-sm text-accent">Clear filters</Link>
      </div>
    </form>
  );
}
