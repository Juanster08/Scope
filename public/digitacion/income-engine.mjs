// Monetary facts are separate from operational contract status. Currency is never mixed.
export const CATEGORIES=['altas_sispaco','permanencia','fee_panel','semillero','incentivos','fac','otros'];
export const STAGES=['generado','liquidado','facturado','depositado','ajuste'];
export const DEDUCTION_TYPES=['chargeback','penalizacion'];
export const DEDUCTION_STATES=['notificado','reclamado','en_revision','aceptado','rechazado','aplicado','revertido'];
const validPeriod=/^\d{4}-(0[1-9]|1[0-2])$/;
export function validateIncome(row) {
 if(!row||!CATEGORIES.includes(row.category)||!STAGES.includes(row.stage))throw Error('Categoría o etapa inválida');
 if(!validPeriod.test(row.period)||!['HNL','USD'].includes(row.currency))throw Error('Periodo o divisa inválidos');
 if(!Number.isSafeInteger(row.amountMinor)||(!row.sourceId)||(!row.obligationId)||(!row.id))throw Error('Importe, evidencia y obligación requeridos');
 if(row.amountMinor<0&&row.stage!=='ajuste')throw Error('Los importes negativos requieren ajuste explícito');
 if(row.stage==='depositado'&&!row.bankReference)throw Error('Depósito necesita referencia bancaria');
 if(row.stage==='facturado'&&!row.invoice)throw Error('Factura requiere número');
 return row;
}
export function rollup(records,{period='',category='',currency='HNL'}={}){
 const seen=new Map(),conflicts=[];for(const row of records){validateIncome(row);if(seen.has(row.id)){if(JSON.stringify(seen.get(row.id))!==JSON.stringify(row))conflicts.push(row.id);continue}seen.set(row.id,row)}
 const rows=[...seen.values()].filter(r=>r.currency===currency&&(!period||r.period===period)&&(!category||r.category===category));
 const stages=Object.fromEntries(STAGES.map(s=>[s,0]));
 for(const row of rows)stages[row.stage]+=row.amountMinor;
 // Stage totals are separate measurements. Never sum stages; adjustment is separate.
 return {currency,period,category,stages,conflicts,rows,obligations:new Set(rows.map(r=>r.obligationId)).size};
}
export function matchReportRows(rows,source){if(!source?.hash||!source?.kind||!source?.period)throw Error('Reporte no identificado');
 // Fail closed until the exact signed/verified workbook layout is mapped.
 if(!source.mappingVerified)throw Error('Formato de reporte pendiente de validación; no se registran montos');
 if(!Array.isArray(rows))throw Error('Filas inválidas');return rows.map(validateIncome);
}

export function deductionsRollup(rows,{period='',currency='HNL'}={}) {
 const map=new Map(),conflicts=[];
 for(const row of rows){
   if(!row.id||!row.sourceId||!row.obligationId||!DEDUCTION_TYPES.includes(row.type)||!DEDUCTION_STATES.includes(row.state)||!validPeriod.test(row.period)||!['HNL','USD'].includes(row.currency)||!Number.isSafeInteger(row.amountMinor)||row.amountMinor<0)throw Error('Deducción no válida');
   if(['aplicado','revertido'].includes(row.state)&&!row.appliedReference)throw Error('Falta evidencia de aplicación/reversión');
   if(map.has(row.id)){if(JSON.stringify(map.get(row.id))!==JSON.stringify(row))conflicts.push(row.id);continue;}map.set(row.id,row);
 }
 const scoped=[...map.values()].filter(x=>x.currency===currency&&(!period||x.period===period));
 const cases=new Map();
 for(const e of scoped.sort((a,b)=>String(a.at??'').localeCompare(String(b.at??''))||a.id.localeCompare(b.id))){
  const k=e.obligationId;if(!cases.has(k))cases.set(k,{latest:null,applied:0});const c=cases.get(k);c.latest=e;
  if(e.state==='aplicado')c.applied+=e.amountMinor;
  if(e.state==='revertido')c.applied-=e.amountMinor;
 }
 const applied=[...cases.values()].reduce((a,x)=>a+x.applied,0);
 const open=[...cases.values()].filter(x=>['notificado','reclamado','en_revision','rechazado','aceptado'].includes(x.latest.state)).reduce((a,x)=>a+x.latest.amountMinor,0);
 return {applied,open,conflicts,cases:[...cases.values()].map(x=>({...x.latest,appliedMinor:x.applied}))};
}
