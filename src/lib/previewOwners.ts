// Local preview ports share cookies but not web storage. Only exchange
// predefined fixture IDs and owner indexes, never messages or account data.
import { previewReasons } from "./desk";
import { topics } from "./supportTopics";
const owners=["","Demo agent","Asha Rao","Kiran Shah","Meera Patel","Support lead",...Object.values(topics).map(t=>t.queue)];
function key(id:string){
 return /^(samantha|arjun|david|suresh|TKT-890[1-8]|CHAT-SL-10[12]|TKT-DEMO-SL-10[12])$/.test(id) && typeof document!=="undefined" && ["localhost","127.0.0.1"].includes(location.hostname) ? "glc-demo-owner-"+id : "";
}
export function previewOwner(id:string){
 const name=key(id);
 if(!name)return;
 const raw=document.cookie.split("; ").find(c=>c.startsWith(name+"="))?.slice(name.length+1);
 if(raw===undefined)return;
 if(/^\d+$/.test(raw))return owners[Number(raw)];
 try{
  const decoded=decodeURIComponent(raw.replace(/^n:/,""));
  return /^n:/.test(raw)&&/^[a-zA-Z0-9 ._-]{1,60}$/.test(decoded)?decoded:undefined;
 }catch{return;}
}
export function publishOwner(id:string,owner:string){
 const name=key(id);
 if(!name)return;
 const index=owners.indexOf(owner);
 if(index>=0) document.cookie=name+"="+index+"; Path=/; SameSite=Strict";
 else if(/^[a-zA-Z0-9 ._-]{1,60}$/.test(owner)) document.cookie=name+"=n:"+encodeURIComponent(owner)+"; Path=/; SameSite=Strict";
}

// Only fixed demo tickets cross local ports. Never copy notes or messages.
function approvalKey(id: string) {
  return /^TKT-890[1-8]$/.test(id) && key(id) ? "glc-demo-sales-" + id : "";
}

export function publishApproval(id: string, requestedAt: number, approvedAt = 0, returned?: {reason: string; at: number}) {
  const name = approvalKey(id);
  const value = returned
    ? "r." + returned.at + "." + previewReasons.indexOf(returned.reason)
    : requestedAt + "." + approvedAt;
  if (name) document.cookie = name + "=" + value + "; Path=/; SameSite=Strict";
}

export function previewApproval(id: string) {
  const name = approvalKey(id);
  if (!name) return;
  const raw = document.cookie.split("; ").find(c => c.startsWith(name + "="))?.slice(name.length + 1);
  const returned = raw?.match(/^r\.(\d{1,13})\.(\d)$/);
  if (returned && previewReasons[Number(returned[2])])
    return { requestedAt: 0, approvedAt: 0, salesReturn: { at: Number(returned[1]), reason: previewReasons[Number(returned[2])] } };
  if (!raw || !/^\d{1,13}\.\d{1,13}$/.test(raw)) return;
  const [requestedAt, approvedAt] = raw.split(".").map(Number);
  return { requestedAt, approvedAt };
}
