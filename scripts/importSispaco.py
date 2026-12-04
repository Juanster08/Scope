"""Parse paired SISPACO DAC XLSX reports without treating reports as bank proof."""
import argparse, hashlib, json, re, os
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from openpyxl import load_workbook

def fmt(d): return format(d.quantize(Decimal("0.01")), "f")
def money(v):
    if v is None or v == "": raise ValueError("missing monetary value")
    x = str(v).strip().replace("L.", "").replace("L ", "").replace(",", "")
    # A blank currency symbol is not evidence of zero.
    if not x: raise ValueError("empty amount")
    if x.startswith("(") and x.endswith(")"): x = "-"+x[1:-1]
    try: d=Decimal(x)
    except InvalidOperation as e: raise ValueError("unknown monetary format") from e
    if not d.is_finite(): raise ValueError("nonfinite amount")
    return d.quantize(Decimal("0.01"))
def cell(row, i): return row[i] if len(row)>i else None
def text(v): return str(v or "").strip()
def date_text(v):
    if isinstance(v,(datetime,date)): return v.isoformat()[:10]
    return text(v)
def checksum(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def sheet(p, name):
    with open(p,"rb") as f:
        w=load_workbook(f, read_only=True,data_only=True)
        try: return list(w[name].values)
        finally: w.close()
def period(rows):
    for row in rows[:12]:
        for v in row:
            m=re.search(r"Desde\s+(\d{2}/\d{2}/\d{4})\s+hasta\s+(\d{2}/\d{2}/\d{4})",text(v),re.I)
            if m:
                dates=[datetime.strptime(z,"%d/%m/%Y").date().isoformat() for z in m.groups()]
                if dates[0]>dates[1]: raise ValueError("reversed period")
                return dates
    raise ValueError("missing reporting period")
def state_account(p):
    rows=sheet(p,"ReporteEstadoCuenta")
    if not any("INVERSIONES MONTECRISTO" in text(v).upper() for r in rows[:12] for v in r):
        raise ValueError("unexpected distributor")
    fields={}
    section=None; detail=[]
    for i,row in enumerate(rows,1):
        a,b=text(cell(row,0)),text(cell(row,1))
        if a in ("Créditos","Débitos"): section=a
        if b.upper()=="RESUMEN": section=None
        if b.startswith("Créditos sin impuestos"):
            fields["credit"]=money(cell(row,4)); fields["credit_tax"]=money(cell(row,5))
        elif b.startswith("Débitos sin impuestos"):
            fields["debit"]=money(cell(row,4)); fields["debit_tax"]=money(cell(row,5))
        elif b.startswith("Depositado en Banco"):
            fields["reported_deposit"]=money(cell(row,4))
        elif b.startswith("Impuestos:"):
            fields["reported_tax"]=money(cell(row,4))
        elif section and b and cell(row,4) not in (None,"","L.") and cell(row,5) not in (None,"","L."):
            try:
                detail.append(dict(row=i,section=section,concept=b,base=fmt(money(cell(row,4))),tax=fmt(money(cell(row,5))),line_count=int(cell(row,7)) if text(cell(row,7)).isdigit() else None))
            except ValueError: raise ValueError("unrecognized statement detail at row "+str(i))
    required={"credit","credit_tax","debit","debit_tax","reported_deposit","reported_tax"}
    if required-fields.keys(): raise ValueError("missing statement totals")
    if fields["credit"]<0 or fields["credit_tax"]<0: raise ValueError("unrecognized credit convention")
    # Some statements print debit as signed negative, others as positive magnitude.
    net=fields["credit"]-abs(fields["debit"])
    tax=fields["credit_tax"]-abs(fields["debit_tax"])
    detail_base={s:sum((abs(Decimal(d["base"])) for d in detail if d["section"]==s),Decimal(0)) for s in ("Créditos","Débitos")}
    detail_tax={s:sum((abs(Decimal(d["tax"])) for d in detail if d["section"]==s),Decimal(0)) for s in ("Créditos","Débitos")}
    return dict(period=period(rows),report_sha256=checksum(p),totals={k:fmt(v) for k,v in fields.items()},net_base=fmt(net),net_tax=fmt(tax),detail=detail,arithmetic_ok=net+tax==fields["reported_deposit"] and tax==fields["reported_tax"],detail_ok=detail_base["Créditos"]==fields["credit"] and detail_base["Débitos"]==abs(fields["debit"]) and detail_tax["Créditos"]==fields["credit_tax"] and detail_tax["Débitos"]==abs(fields["debit_tax"]))
def matrix(p):
    rows=sheet(p,"DetallesComisionesMatriz")
    if not any("INVERSIONES MONTECRISTO" in text(v).upper() for r in rows[:8] for v in r):
        raise ValueError("unexpected distributor")
    wanted=["Núm. de Orden","Codigo Producto","Fecha Activación","Fecha Comisión","Monto Local","Impuesto Local","Producto","Tipo Producto"]
    header=None; out=[]; totals=None
    for i,row in enumerate(rows,1):
        if all(w in row for w in wanted):
            header={w:row.index(w) for w in wanted};continue
        if text(cell(row,0))=="Balance General":
            totals=(money(cell(row,9)),money(cell(row,12)));continue
        if header is None: continue
        ordn=text(cell(row,header["Núm. de Orden"]))
        prod=text(cell(row,header["Codigo Producto"]))
        if not ordn and not prod: continue
        if not ordn or not prod: raise ValueError("incomplete matrix row "+str(i))
        out.append(dict(row=i,order=ordn,product_code=prod,product=text(cell(row,header["Producto"])),product_type=text(cell(row,header["Tipo Producto"])),activation=date_text(cell(row,header["Fecha Activación"])),commission=date_text(cell(row,header["Fecha Comisión"])),base=fmt(money(cell(row,header["Monto Local"]))),tax=fmt(money(cell(row,header["Impuesto Local"])))))
    if not out or totals is None: raise ValueError("missing matrix lines or total")
    amounts=[sum((Decimal(d[k]) for d in out),Decimal(0)) for k in ("base","tax")]
    return dict(period=period(rows),report_sha256=checksum(p),lines=out,order_count=len({d["order"] for d in out}),base=fmt(amounts[0]),tax=fmt(amounts[1]),reported_base=fmt(totals[0]),reported_tax=fmt(totals[1]),arithmetic_ok=tuple(amounts)==totals)
def reconcile(state,mat):
    if state["period"]!=mat["period"]: raise ValueError("different reporting periods")
    ok=state["arithmetic_ok"] and state["detail_ok"] and mat["arithmetic_ok"] and mat["base"]==state["net_base"] and mat["tax"]==state["net_tax"]
    delta_base=Decimal(mat["base"])-Decimal(state["net_base"])
    delta_tax=Decimal(mat["tax"])-Decimal(state["net_tax"])
    return dict(schema_version=1,category="altas_sispaco",period=state["period"],stage="liquidado" if ok else "en_revision",bank_payment_verified=False,declared_deposit=state["totals"]["reported_deposit"],reconciled=ok,delta_base=fmt(delta_base),delta_tax=fmt(delta_tax),statement=state,matrix=mat)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("estado");p.add_argument("matriz");p.add_argument("--output",required=True);a=p.parse_args()
    x=reconcile(state_account(a.estado),matrix(a.matriz))
    fd=os.open(a.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w") as f:json.dump(x,f,ensure_ascii=False,indent=2)
    print(json.dumps({k:x[k] for k in ("period","stage","reconciled","declared_deposit","bank_payment_verified")}))
    print("matrix rows",len(x["matrix"]["lines"]),"orders",x["matrix"]["order_count"])
