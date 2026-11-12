import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getNoteFilterFacets } from "@/lib/browse/data";
import { getPublicCatalogue } from "@/lib/browse/data";

export async function GET(request: NextRequest) {
  const kind=request.nextUrl.searchParams.get("kind");
  const q=(request.nextUrl.searchParams.get("q")??"").trim().slice(0,100);
  const noStore={"Cache-Control":"private, no-store"};
  if (!["notes","contributors","supporters"].includes(kind??"") || q.length<2)
    return NextResponse.json([],{headers:noStore});
  try {
    if (kind==="notes") {
      const [facets,catalogue]=await Promise.all([getNoteFilterFacets(),getPublicCatalogue()]);
      const term=q.toLocaleLowerCase();
      const options:Array<{label:string;value:string;href:string}>=[];
      for (const department of catalogue.departments) {
        if (department.name.toLocaleLowerCase().includes(term) &&
            facets.some(f=>f.department_id===department.id))
          options.push({label:`Department · ${department.name}`,value:department.name,
            href:`/browse?department=${encodeURIComponent(department.id)}`});
      }
      const seen=new Set<string>();
      for (const f of facets) {
        if (!seen.has(f.subject_id) && `${f.subject_code} ${f.subject_name}`.toLocaleLowerCase().includes(term)) {
          options.push({label:`Subject · ${f.subject_code} — ${f.subject_name}`,
            value:f.subject_name,href:`/browse?subject=${encodeURIComponent(f.subject_id)}`});
          seen.add(f.subject_id);
        }
      }
      const lecturers=new Set(facets.map(f=>f.lecturer_name).filter((name):name is string=>!!name));
      for (const lecturer of lecturers) {
        if (lecturer.toLocaleLowerCase().includes(term))
          options.push({label:`Lecturer · ${lecturer}`,value:lecturer,
            href:`/browse?lecturer=${encodeURIComponent(lecturer)}`});
      }
      return NextResponse.json(options.slice(0,8),{headers:noStore});
    }
    const db=await createClient();
    if (kind==="supporters") {
      const {data,error}=await db.rpc("support_student_directory",{
        p_query:q,p_department:"",p_page:1,p_size:8,
      });
      if (error) throw error;
      return NextResponse.json((data?.items??[]).map((p:{name:string;department:string|null})=>({
        label:p.department ? `${p.name} · ${p.department}`:p.name,value:p.name,
      })),{headers:noStore});
    }
    const {data,error}=await db.rpc("contributor_directory",{
      p_query:q,p_department:null,p_sort:"name",p_page:1,
    });
    if(error) throw error;
    return NextResponse.json((data??[]).slice(0,8).map((p:{name:string;departments?:string[]})=>({
      label:p.departments?.length?`${p.name} · ${p.departments.join(", ")}`:p.name,
      value:p.name,
    })),{headers:noStore});
  } catch {
    return NextResponse.json([],{headers:noStore});
  }
}
