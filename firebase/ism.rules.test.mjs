import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {readFile} from 'node:fs/promises';
import {doc,setDoc,getDoc,deleteDoc,collection,getDocs} from 'firebase/firestore';
const env=await initializeTestEnvironment({projectId:'demo-ism-portal',firestore:{host:'127.0.0.1',port:8705,rules:await readFile(new URL('./ism.firestore.rules',import.meta.url),'utf8')}});
const id='a'.repeat(64),record={schemaVersion:1,source:'synthetic_test',payload:'{"valid":true}',sha256:id};
const authorized={email:'jchavez@inversionesmontecristo.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
try{
 const owner=env.authenticatedContext('owner',authorized).firestore();
 const path=(db, coll='ism_legacy_contracts', document=id)=>doc(db,coll,document);
 await assertSucceeds(setDoc(path(owner),record));await assertSucceeds(getDoc(path(owner)));
 await assertSucceeds(getDocs(collection(owner,'ism_legacy_contracts')));
 for (const [label,db] of [
  ['anonymous',env.unauthenticatedContext().firestore()],
  ['old MC login',env.authenticatedContext('old-mc',{...authorized,email:'jchavez@montecristohn.com'}).firestore()],
  ['different verified Google user',env.authenticatedContext('other',{...authorized,email:'other@example.test'}).firestore()],
  ['unverified matching email',env.authenticatedContext('unverified',{...authorized,email_verified:false}).firestore()],
  ['non-Google provider',env.authenticatedContext('password',{...authorized,firebase:{sign_in_provider:'password'}}).firestore()]
 ]){
  await assertFails(getDoc(path(db)));await assertFails(getDocs(collection(db,'ism_legacy_contracts')));
  await assertFails(setDoc(path(db,'ism_services'),record));console.log('Deny:',label);
 }
 await assertFails(setDoc(path(owner),{...record,payload:'{"changed":true}'}));
 await assertFails(deleteDoc(path(owner)));
 await assertFails(setDoc(path(owner,'roles'),record));
 await assertFails(setDoc(doc(owner,'ism_legacy_contracts',id,'nested','child'),record));
 await assertFails(setDoc(path(owner,'ism_services','b'.repeat(64)),record));
 await assertFails(setDoc(path(owner,'ism_services'),{...record,role:'admin'}));
 await assertFails(setDoc(path(owner,'ism_services'),{...record,schemaVersion:2}));
 await assertFails(setDoc(path(owner,'ism_services'),{...record,payload:'a'.repeat(300001)}));
 await assertSucceeds(setDoc(path(owner,'ism_services'),record));
 console.log('PASS: owner limited to approved collections; immutable documents; deny others, invalid and nested records.');
}finally{await env.cleanup()}
