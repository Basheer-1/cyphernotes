#!/usr/bin/env python3
"""Validate locally by default. Never print roster records or provider responses."""
import argparse,csv,json,os,re,sys,urllib.request,urllib.error
PRODUCTION='qwfofzydcypusgylukdr'
def normalized_rows(path):
    if os.path.getsize(path)>10*1024*1024:raise ValueError("CSV exceeds 10 MiB")
    rows=[]; ids=set(); emails=set(); invalid=[]
    with open(path,encoding='utf-8-sig',newline='') as f:
        reader=csv.DictReader(f)
        if not {'student_id','student_name'}.issubset(reader.fieldnames or []):
            raise ValueError('Required headers: student_id,student_name; registered_email needed before OTP enrollment')
        for index,row in enumerate(reader,2):
            sid=(row.get('student_id') or '').strip().upper()
            name=(row.get('student_name') or '').strip()
            email=(row.get('registered_email') or '').strip().lower()
            sem=(row.get('semester') or '').strip()
            valid=bool(re.fullmatch(r'[A-Z0-9][A-Z0-9-]{0,31}',sid) and 1<=len(name)<=160 and not re.search(r'[\x00-\x1f\x7f]',name))
            valid=valid and all(len((row.get(k) or '').strip())<=120 and not re.search(r'[\x00-\x1f\x7f]',(row.get(k) or '').strip()) for k in ['department','program'])
            valid=valid and (not email or (len(email)<=254 and re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email))) and (not sem or sem in list('12345678'))
            if not valid or sid in ids or (email and email in emails):
                invalid.append(index);continue
            ids.add(sid)
            if email:emails.add(email)
            rows.append(dict(student_id=sid,student_name=name,registered_email=email,department=(row.get('department') or '').strip(),program=(row.get('program') or '').strip(),semester=sem))
    if invalid:raise ValueError(f'Invalid/duplicate rows: {len(invalid)}; first row numbers: '+','.join(map(str,invalid[:12])))
    if len(rows)>5000:raise ValueError('Maximum 5000 rows per atomic import')
    return rows

def rpc(url,key,name,body):
    req=urllib.request.Request(url+'/rest/v1/rpc/'+name,data=json.dumps(body).encode(),headers={'apikey':key,'Authorization':'Bearer '+key,'Content-Type':'application/json'},method='POST')
    with urllib.request.urlopen(req,timeout=45) as response:return json.load(response)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('csv');p.add_argument('--apply',action='store_true');p.add_argument('--project-ref');p.add_argument('--allow-production',action='store_true');p.add_argument('--authorization-ref')
    args=p.parse_args();rows=normalized_rows(args.csv);eligible=sum(bool(x['registered_email']) for x in rows)
    print(json.dumps({'validated':len(rows),'email_associations':eligible,'pending_email_enrollment':len(rows)-eligible,'mode':'apply' if args.apply else 'dry-run'}))
    if not args.apply:return
    if not args.project_ref or not re.fullmatch('[a-z0-9]{20}',args.project_ref):raise ValueError('Explicit --project-ref required')
    if args.project_ref==PRODUCTION and not args.allow_production:raise ValueError('Production is blocked without separate owner approval and --allow-production')
    if eligible and not args.authorization_ref:raise ValueError('--authorization-ref must identify independent email-association approval')
    key=os.environ.get('SUPABASE_SERVICE_ROLE_KEY','')
    if not key:raise ValueError('Operator credential missing in environment')
    count=rpc('https://'+args.project_ref+'.supabase.co',key,'import_approved_students',{'p_rows':rows,'p_authorization_ref':args.authorization_ref})
    print(json.dumps({'imported':count,'deleted':0}))
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,csv.Error,urllib.error.URLError):
        # Detailed validation contains only row numbers, never student values.
        e=sys.exc_info()[1]
        print(str(e) if isinstance(e,ValueError) else 'Import failed; review configuration privately. No provider response printed.',file=sys.stderr);sys.exit(1)
