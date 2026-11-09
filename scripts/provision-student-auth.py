#!/usr/bin/env python3
"""Trusted enrollment after independent email authorization; dry-run by default."""
import argparse,json,os,re,sys,urllib.request,urllib.error
from importlib.util import spec_from_file_location,module_from_spec
from pathlib import Path
spec=spec_from_file_location('student_import',Path(__file__).with_name('import-students.py'));helper=module_from_spec(spec);spec.loader.exec_module(helper)
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--project-ref',required=True);p.add_argument('--apply',action='store_true');p.add_argument('--allow-production',action='store_true');a=p.parse_args()
    if not re.fullmatch('[a-z0-9]{20}',a.project_ref):raise ValueError('Invalid project ref')
    if a.project_ref==helper.PRODUCTION and a.apply and not a.allow_production:raise ValueError('Production requires separate approval')
    key=os.environ.get('SUPABASE_SERVICE_ROLE_KEY','');url='https://'+a.project_ref+'.supabase.co'
    if not key:raise ValueError('Operator credential missing')
    rows=helper.rpc(url,key,'student_provisioning_batch',{})
    print(json.dumps({'pending':len(rows),'mode':'apply' if a.apply else 'dry-run'}))
    if not a.apply:return
    done=0
    for row in rows:
        user=row['existing_user']
        if not user:
            # No password, invite or mail send. Auth's confirmed flag here is NOT
            # proof of ownership: the independent broker OTP and grant are mandatory.
            req=urllib.request.Request(url+'/auth/v1/admin/users',data=json.dumps({'email':row['registered_email'],'email_confirm':True}).encode(),headers={'apikey':key,'Authorization':'Bearer '+key,'Content-Type':'application/json'},method='POST')
            with urllib.request.urlopen(req,timeout=30) as response:user=json.load(response)['id']
        helper.rpc(url,key,'bind_student_auth',{'p_student_id':row['student_id'],'p_user_id':user});done+=1
    print(json.dumps({'bound':done,'emails_sent':0}))
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,KeyError,urllib.error.URLError):
        print('Provisioning stopped. Review enrollment/configuration privately; reruns preserve existing users.',file=sys.stderr);sys.exit(1)
