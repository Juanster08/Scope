"""Prepare immutable deterministic records; output contains sensitive information."""
import argparse,hashlib,json,os
from pathlib import Path
def jsoncanon(o): return json.dumps(o,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False)
def load(root,n):return json.loads((root/n).read_text())
def rec(collection,source,content):
    payload=jsoncanon(content)
    if len(payload)>300000:raise ValueError("too large")
    sha=hashlib.sha256((collection+"\n"+source+"\n"+payload).encode()).hexdigest()
    return {'collection':collection,'id':sha,'data':{'schemaVersion':1,'source':source,'payload':payload,'sha256':sha}}
def build(root):
    x=load(root,'legacy_staging.json'); r=[]
    for c in x['contracts']:r.append(rec('ism_legacy_contracts','legacy_2026',c))
    for k in ('vendors','supervisors','allies'):
        for i,c in enumerate(x['personnel'][k]):r.append(rec('ism_personnel','legacy_2026',{'kind':k,'sourceIndex':i,'record':c}))
    for c in x['services']['services']:r.append(rec('ism_services','legacy_2026',c))
    y=load(root,'conciliacion.json')
    r.append(rec('ism_reconciliation','legacy_email_2026',{'capturedAt':y['capturedAt'],'period':y['period'],'method':y['method'],'stats':y['stats'],'notes':y['notes']}))
    for k in ('matched','portalOnly','emailOnly'):
        for contract_id in y['sets'][k]:r.append(rec('ism_reconciliation','legacy_email_2026',{'kind':k,'contractId':contract_id}))
    z=load(root,'finanzas_evidencia_inicial.json')
    for k in ('income','deductions','fundAllocations','pendingSources'):
        for c in z[k]:r.append(rec('ism_income_evidence','finance_mail_initial',{'kind':k,'record':c}))
    a=load(root,'sispaco_oct10_16_v2.json')
    meta={**a,'matrix':{k:v for k,v in a['matrix'].items() if k!='lines'}}
    r.append(rec('ism_sispaco_reports','sispaco_2026-10-10_2026-10-16',{'kind':'summary','record':meta}))
    for c in a['matrix']['lines']:r.append(rec('ism_sispaco_reports','sispaco_2026-10-10_2026-10-16',{'kind':'matrix_line','record':c}))
    if len({(v['collection'],v['id']) for v in r})!=len(r):raise ValueError('duplicate deterministic IDs')
    from collections import Counter
    return {'schemaVersion':1,'projectId':'ism-portal-de-ventas','records':r,'counts':dict(Counter(x['collection'] for x in r))}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('inputDir',type=Path);p.add_argument('output');a=p.parse_args()
    m=build(a.inputDir);fd=os.open(a.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as f:json.dump(m,f,ensure_ascii=False,separators=(',',':'))
    print(m['counts'])
