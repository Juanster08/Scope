"""Prepare private legacy ISM export for review. No writes to Firebase."""
import argparse, collections, datetime, hashlib, json
from pathlib import Path
import openpyxl
def value(x):
    if isinstance(x,(datetime.datetime,datetime.date)):return x.isoformat()
    return x
def main():
    p=argparse.ArgumentParser();p.add_argument("directory",type=Path);args=p.parse_args();d=args.directory
    source=d/"cobros_2026.xlsx";sha=hashlib.sha256(source.read_bytes()).hexdigest()
    worksheet=openpyxl.load_workbook(source,read_only=True,data_only=True)["Cobros"]
    rows=iter(worksheet.values);headers=list(next(rows));expected=["No. Contrato","Cliente","Identidad","Teléfono","Ciudad","Dirección","Fecha Contratación","Fecha Instalación","Paquete","Tecnología","Vendedor Real","Vendedor Sistema","Total a Pagar","Fecha Pago 1","Estado Pago 1","Fecha Pago 2","Estado Pago 2","Fecha Pago 3","Estado Pago 3","Fecha Pago 4","Estado Pago 4","Fecha Pago 5","Estado Pago 5","Fecha Pago 6","Estado Pago 6","Estado Contrato","Observaciones"]
    if headers!=expected:raise SystemExit("Layout no reconocido. No importar.")
    records=[]
    for n,row in enumerate(rows,2):
        key=str(row[0]).strip().removesuffix(".0") if row[0] is not None and str(row[0]).strip() else None
        records.append({"sourceRow":n,"sourceHash":sha,"legacyContract":key,"fields":dict(zip(headers,map(value,row)))})
    groups=collections.Counter(r["legacyContract"] for r in records if r["legacyContract"] is not None)
    for rec in records:rec["duplicateReview"]=groups[rec["legacyContract"]]>1;rec["missingContractReview"]=rec["legacyContract"] is None
    personnel=json.loads((d/"personal.json").read_text());services=json.loads((d/"servicios.json").read_text())
    manifest={"schemaVersion":1,"source":"ISM Lovable","contracts":records,"personnel":personnel,"services":services,"counts":{"rows":len(records),"uniqueContracts":len(groups),"duplicateRows":sum(n-1 for n in groups.values()),"missingContractRows":sum(r["legacyContract"] is None for r in records),"vendors":len(personnel["vendors"]),"supervisors":len(personnel["supervisors"]),"services":len(services["services"])},"warnings":["Rows with no contracting date are excluded from this export and require another source.","Current roster status is not historical assignment.","No credentials or user auth records exported.","Do not infer commission/payment from contract or installation."]}
    output=d/"legacy_staging.json";output.write_text(json.dumps(manifest,ensure_ascii=False,indent=2));output.chmod(0o600)
    print(json.dumps(manifest["counts"],ensure_ascii=False))
if __name__=="__main__":main()
