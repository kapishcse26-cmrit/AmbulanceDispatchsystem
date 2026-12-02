import { getStore } from '@netlify/blobs';
import { randomInt, randomUUID } from 'node:crypto';

// Open the Blobs handle as the function works so warm instances don't retain a
// stale, short-lived runtime context between requests.
const openStore=()=>getStore('response-dispatch-demo',{consistency:'strong'});
const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers });
const now = () => new Date().toISOString();
const unitKey = id => `units/${id}`;
const incidentKey = id => `incidents/${id}`;
const eventKey = id => `events/${id}`;
const messageKey = id => `messages/${id}`;
const participantKey = id => `participants/${id}`;
const locationKey = id => `locations/${id}`;
const callKey = id => `calls/${id}`;

function seedUnits() {
  return [
    { id:'ambulance-1', name:'Ambulance 1', status:'Available', crew:['Kavya Nair','Aarav Menon'], area:'Marathahalli Bridge', latitude:12.9568, longitude:77.7024, assignedIncidentId:null, updatedAt:now() },
    { id:'ambulance-2', name:'Ambulance 2', status:'En route', crew:['Arjun Rao','Riya Iyer'], area:'Near CMRIT · sample position', latitude:12.9660, longitude:77.7094, assignedIncidentId:'INC-1042', updatedAt:now() },
    { id:'ambulance-3', name:'Ambulance 3', status:'On scene', crew:['Sayan Mukherjee','Priya Das'], area:'Brookefield · sample position', latitude:12.9641, longitude:77.7175, assignedIncidentId:'INC-1041', updatedAt:now() },
    { id:'ambulance-4', name:'Ambulance 4', status:'Available', crew:['Ishan Verma','Amrita Sen'], area:'Kundalahalli Gate', latitude:12.9751, longitude:77.7149, assignedIncidentId:null, updatedAt:now() },
    { id:'ambulance-5', name:'Ambulance 5', status:'Available', crew:['Ananya Patil','Nikhil Kulkarni'], area:'AECS Layout', latitude:12.9716, longitude:77.7194, assignedIncidentId:null, updatedAt:now() }
  ];
}
function seedIncidents() {
  const t = Date.now();
  const ago = minutes => new Date(t - minutes * 60000).toISOString();
  return [
    { id:'INC-1042', callerName:'Aditi Sharma', condition:'Road collision / major trauma', priority:'P1', location:'Near CMRIT, AECS Layout', details:'Fictional demo call · multiple-vehicle collision reported.', status:'En route', assignedUnitId:'ambulance-2', latitude:12.9668, longitude:77.7116, createdAt:ago(8), sample:true },
    { id:'INC-1041', callerName:'Sayan Mukherjee', condition:'Stroke symptoms', priority:'P1', location:'Kundalahalli Main Road, Brookefield', details:'Fictional demo call · urgent neurological symptoms reported.', status:'On scene', assignedUnitId:'ambulance-3', latitude:12.9652, longitude:77.7180, createdAt:ago(13), sample:true },
    { id:'INC-1040', callerName:'Meera Nair', condition:'Severe breathing emergency', priority:'P1', location:'AECS Layout, near CMRIT', details:'Fictional demo call · severe breathing difficulty reported.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9692, longitude:77.7142, createdAt:ago(16), sample:true },
    { id:'INC-1039', callerName:'Rohan Patil', condition:'Fall / suspected fracture', priority:'P2', location:'Brookefield Main Road', details:'Fictional demo call · fall injury with pain reported.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9639, longitude:77.7205, createdAt:ago(21), sample:true },
    { id:'INC-1038', callerName:'Ananya Sen', condition:'Severe bleeding / laceration', priority:'P2', location:'Near Mahanandi Hospitals, Brookefield', details:'Fictional demo call · injury requiring urgent assessment.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9657, longitude:77.7188, createdAt:ago(28), sample:true },
    { id:'INC-1037', callerName:'Kabir Singh', condition:'Cardiac arrest / severe chest pain', priority:'P1', location:'Marathahalli Bridge, Bengaluru', details:'Fictional demo call · possible life-threatening cardiac event.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9568, longitude:77.7028, createdAt:ago(35), sample:true },
    { id:'INC-1036', callerName:'Devika Iyer', condition:'Seizure', priority:'P1', location:'Kundalahalli Gate, Bengaluru', details:'Fictional demo call · seizure reported by caller.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9771, longitude:77.7157, createdAt:ago(41), sample:true },
    { id:'INC-1035', callerName:'Pritam Das', condition:'Minor injury / non-urgent transport', priority:'P3', location:'AECS Layout, Bengaluru', details:'Fictional demo call · minor injury, lower urgency.', status:'Awaiting assignment', assignedUnitId:null, latitude:12.9707, longitude:77.7171, createdAt:ago(54), sample:true }
  ];
}
async function ensureSeeded() {
  const marker = await openStore().get('meta/schema-v1');
  if (marker) return;
  await Promise.all(seedUnits().map(unit => openStore().set(unitKey(unit.id), JSON.stringify(unit), { onlyIfNew:true })));
  await Promise.all(seedIncidents().map(item => openStore().set(incidentKey(item.id), JSON.stringify(item), { onlyIfNew:true })));
  await openStore().set('meta/schema-v1', '1', { onlyIfNew:true });
}
async function listRecords(prefix) {
  const { blobs=[] } = await openStore().list({ prefix });
  return (await Promise.all(blobs.map(blob => openStore().get(blob.key, { type:'json' })))).filter(Boolean);
}
async function getState() {
  await ensureSeeded();
  const [units, incidents, locations] = await Promise.all([listRecords('units/'), listRecords('incidents/'), listRecords('locations/')]);
  const latest = new Map(locations.filter(x => Date.now() - new Date(x.updatedAt).getTime() < 120000).map(x => [x.userId, x]));
  for (const unit of units) {
    const location = locations.find(x => x.unitId === unit.id && Date.now() - new Date(x.updatedAt).getTime() < 120000);
    if (location) Object.assign(unit, { latitude:location.latitude, longitude:location.longitude, locationUpdatedAt:location.updatedAt, locationAccuracy:location.accuracy });
  }
  for (const incident of incidents) {
    const location = incident.patientId && latest.get(incident.patientId);
    if (location) Object.assign(incident, { latitude:location.latitude, longitude:location.longitude, patientLocationLive:true, patientLocationUpdatedAt:location.updatedAt });
  }
  units.sort((a,b) => a.name.localeCompare(b.name));
  incidents.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  return { units, incidents, backend:'netlify-blobs', demo:true };
}
async function recordEvent(event) {
  const id = randomUUID();
  await openStore().set(eventKey(id), JSON.stringify({ id, createdAt:now(), ...event }));
}
function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0,max);
}
async function readBody(request) {
  const raw = await request.text();
  if (raw.length > 100000) throw Object.assign(new Error('Request is too large.'), { status:413 });
  try { return JSON.parse(raw || '{}'); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status:400 }); }
}
function coordinate(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw Object.assign(new Error('Invalid map coordinates.'), { status:400 });
  return n;
}
async function unitWithMetadata(id) { return openStore().getWithMetadata(unitKey(id), { type:'json' }); }
async function reserveUnit(requestedId, incidentId, location) {
  let candidates;
  if (requestedId === 'auto') candidates = (await listRecords('units/')).filter(unit => unit.status === 'Available');
  else {
    const record = await unitWithMetadata(requestedId);
    if (!record?.data) throw Object.assign(new Error('Ambulance not found.'), { status:404 });
    candidates = [record.data];
  }
  if (!candidates.length) throw Object.assign(new Error('No ambulance is currently available.'), { status:409 });
  if (requestedId === 'auto') candidates = [candidates[randomInt(candidates.length)]];
  for (const candidate of candidates) {
    for (let attempt=0; attempt<3; attempt++) {
      const current = await unitWithMetadata(candidate.id);
      if (!current?.data) break;
      if (current.data.status !== 'Available') break;
      const updated = { ...current.data, status:'En route', assignedIncidentId:incidentId, area:location, updatedAt:now() };
      const result = await openStore().set(unitKey(candidate.id), JSON.stringify(updated), { onlyIfMatch:current.etag });
      if (result.modified) return updated;
      if (requestedId !== 'auto') break;
    }
  }
  if (requestedId === 'auto') return reserveUnit('auto', incidentId, location);
  throw Object.assign(new Error('That ambulance is no longer available. Choose another unit.'), { status:409 });
}
async function releaseUnit(id, status, incidentId) {
  if (!id) return null;
  for (let attempt=0; attempt<3; attempt++) {
    const current = await unitWithMetadata(id);
    if (!current?.data) return null;
    if (incidentId && current.data.assignedIncidentId !== incidentId) throw Object.assign(new Error('Ambulance assignment changed. Refresh and retry.'), { status:409 });
    const available = status === 'Resolved';
    const updated = { ...current.data, status:available?'Available':status, assignedIncidentId:available?null:current.data.assignedIncidentId, updatedAt:now() };
    const result = await openStore().set(unitKey(id), JSON.stringify(updated), { onlyIfMatch:current.etag });
    if (result.modified) return updated;
  }
  throw Object.assign(new Error('Ambulance record changed. Refresh and retry.'), { status:409 });
}
async function createIncident(body) {
  const callerName=clean(body.callerName,80), condition=clean(body.condition,120), location=clean(body.location,180), details=clean(body.details,1200);
  const priority=body.priority, unitId=clean(body.unitId,50) || 'auto';
  if (!callerName || !condition || !location) throw Object.assign(new Error('Caller name, condition and location are required.'), { status:400 });
  if (!['P1','P2','P3'].includes(priority)) throw Object.assign(new Error('Choose a valid priority.'), { status:400 });
  const latitude=coordinate(body.latitude,-90,90), longitude=coordinate(body.longitude,-180,180);
  const id=`INC-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0,6).toUpperCase()}`;
  let unit=null;
  if (unitId !== 'none') unit=await reserveUnit(unitId,id,location);
  const createdAt=now();
  const patientId=clean(body.patientId,100)||null;
  const item={id,callerName,condition,priority,location,details,status:unit?'En route':'Awaiting assignment',assignedUnitId:unit?.id||null,latitude,longitude,patientId,createdAt,updatedAt:createdAt,sample:false};
  const saved=await openStore().set(incidentKey(id),JSON.stringify(item),{onlyIfNew:true});
  if (!saved.modified) { if(unit) await releaseUnit(unit.id,'Resolved',id); throw Object.assign(new Error('Could not create the incident. Retry.'),{status:409}); }
  await recordEvent({ type:'incident.created', incidentId:id, priority, condition, location, unitId:unit?.id||null, patientId, audience:['dispatcher','crew'] });
  return item;
}
async function assignIncident(id, body) {
  const record=await openStore().getWithMetadata(incidentKey(id),{type:'json'});
  if(!record?.data)throw Object.assign(new Error('Incident not found.'),{status:404});
  if(record.data.status==='Resolved')throw Object.assign(new Error('Resolved incidents cannot be assigned.'),{status:409});
  if(record.data.assignedUnitId)throw Object.assign(new Error('An ambulance is already assigned.'),{status:409});
  const unitId=clean(body.unitId,50)||'auto',unit=await reserveUnit(unitId,id,record.data.location);
  const updated={...record.data,assignedUnitId:unit.id,status:'En route',updatedAt:now()};
  const saved=await openStore().set(incidentKey(id),JSON.stringify(updated),{onlyIfMatch:record.etag});
  if(!saved.modified){await releaseUnit(unit.id,'Resolved',id);throw Object.assign(new Error('Incident changed during assignment. Refresh and retry.'),{status:409});}
  await recordEvent({ type:'incident.assigned', incidentId:id, unitId:unit.id, patientId:record.data.patientId||null, audience:['dispatcher','patient','crew'] });
  return updated;
}
async function updateIncidentStatus(id, body) {
  const status=body.status;
  if(!['En route','On scene','Resolved'].includes(status))throw Object.assign(new Error('Choose a valid incident status.'),{status:400});
  const record=await openStore().getWithMetadata(incidentKey(id),{type:'json'});
  if(!record?.data)throw Object.assign(new Error('Incident not found.'),{status:404});
  if(record.data.status==='Resolved')throw Object.assign(new Error('This incident is already resolved.'),{status:409});
  if(!record.data.assignedUnitId)throw Object.assign(new Error('Assign an ambulance before updating the response status.'),{status:409});
  const allowed={ 'En route':['On scene'], 'On scene':['Resolved'] };
  if(status!==record.data.status&&!allowed[record.data.status]?.includes(status))throw Object.assign(new Error('Use the next response status in sequence.'),{status:409});
  if(status===record.data.status)return {incident:record.data,unit:(await unitWithMetadata(record.data.assignedUnitId))?.data||null};
  const updated={...record.data,status,updatedAt:now()};
  const saved=await openStore().set(incidentKey(id),JSON.stringify(updated),{onlyIfMatch:record.etag});
  if(!saved.modified)throw Object.assign(new Error('Incident changed during update. Refresh and retry.'),{status:409});
  try {
    const unit=await releaseUnit(record.data.assignedUnitId,status,id);
    await recordEvent({ type:'incident.status', incidentId:id, status, unitId:record.data.assignedUnitId, patientId:record.data.patientId||null, audience:['dispatcher','patient','crew'] });
    return {incident:updated,unit};
  } catch(error) {
    if(saved.etag)await openStore().set(incidentKey(id),JSON.stringify(record.data),{onlyIfMatch:saved.etag});
    throw error;
  }
}
const ROLES = ['dispatcher','patient','crew'];
function normalizeUser(value) {
  if (!value || typeof value !== 'object') throw Object.assign(new Error('A demo profile is required.'), { status:400 });
  const id=clean(value.id,100), name=clean(value.name,80), role=clean(value.role,20);
  if (!/^[a-zA-Z0-9_-]{6,100}$/.test(id) || !name || !ROLES.includes(role)) throw Object.assign(new Error('The demo profile is invalid.'), { status:400 });
  return { id, name, role };
}
async function publishPresence(body) {
  const user=normalizeUser(body.user), unitId=user.role==='crew'?clean(body.unitId,50):null;
  const participant={...user,unitId,lastSeen:now(),online:true};
  await openStore().set(participantKey(user.id),JSON.stringify(participant));
  return participant;
}
async function publishLocation(body) {
  const user=normalizeUser(body.user), latitude=coordinate(body.latitude,-90,90), longitude=coordinate(body.longitude,-180,180);
  if (latitude===null || longitude===null) throw Object.assign(new Error('Location coordinates are required.'), { status:400 });
  const accuracy=Number(body.accuracy), updatedAt=now(), unitId=user.role==='crew'?clean(body.unitId,50):null;
  const item={userId:user.id,role:user.role,latitude,longitude,accuracy:Number.isFinite(accuracy)?Math.max(0,Math.min(accuracy,100000)):null,unitId,updatedAt};
  await openStore().set(locationKey(user.id),JSON.stringify(item));
  if (unitId) {
    const current=await unitWithMetadata(unitId);
    if (current?.data) await openStore().set(unitKey(unitId),JSON.stringify({...current.data,latitude,longitude,locationUpdatedAt:updatedAt,locationAccuracy:item.accuracy,updatedAt}),{onlyIfMatch:current.etag});
  }
  await openStore().set(participantKey(user.id),JSON.stringify({...user,unitId,lastSeen:updatedAt,online:true}));
  return item;
}
async function publishMessage(body) {
  const from=normalizeUser(body.from), toId=clean(body.toId,100)||null, toRole=clean(body.toRole,20)||null, content=clean(body.content,1200), incidentId=clean(body.incidentId,80)||null;
  if (!content) throw Object.assign(new Error('Enter a message first.'), { status:400 });
  if (toRole && !['dispatcher','patient','crew','all'].includes(toRole)) throw Object.assign(new Error('Choose a valid recipient.'), { status:400 });
  if (!toId && !toRole) throw Object.assign(new Error('Choose a recipient.'), { status:400 });
  const item={id:randomUUID(),from,toId,toRole,content,incidentId,createdAt:now()};
  await openStore().set(messageKey(item.id),JSON.stringify(item),{onlyIfNew:true});
  await recordEvent({type:'message.sent',messageId:item.id,incidentId,from,toId,toRole,audience:['dispatcher','patient','crew']});
  return item;
}
async function createCall(body) {
  const from=normalizeUser(body.from), toId=clean(body.toId,100), toRole=clean(body.toRole,20), offer=body.offer;
  if (!toId || from.id===toId) throw Object.assign(new Error('Choose another active participant.'), { status:400 });
  if (toRole && !ROLES.includes(toRole)) throw Object.assign(new Error('Choose a valid call recipient.'), { status:400 });
  if (!offer || offer.type!=='offer' || typeof offer.sdp!=='string' || offer.sdp.length>90000) throw Object.assign(new Error('The voice call offer is invalid.'), { status:400 });
  const item={id:randomUUID(),from,toId,toRole:toRole||null,mode:'voice',status:'ringing',offer,answer:null,offerCandidates:[],answerCandidates:[],createdAt:now(),updatedAt:now()};
  await openStore().set(callKey(item.id),JSON.stringify(item),{onlyIfNew:true});
  await recordEvent({type:'call.ringing',callId:item.id,from,toId,toRole,audience:['dispatcher','patient','crew']});
  return item;
}
async function updateCall(id, body) {
  for(let attempt=0;attempt<3;attempt++) {
    const current=await openStore().getWithMetadata(callKey(id),{type:'json'});
    if(!current?.data)throw Object.assign(new Error('Call not found.'),{status:404});
    const call=current.data, action=clean(body.action,20), userId=clean(body.userId,100);
    if(call.status==='ended'||call.status==='rejected')return call;
    let updated;
    if(action==='candidate') {
      const side=clean(body.side,10), candidate=body.candidate;
      if(userId!==call.from.id&&userId!==call.toId)throw Object.assign(new Error('You are not part of this call.'),{status:403});
      if((side==='offer'&&userId!==call.from.id)||(side==='answer'&&userId!==call.toId)||!['offer','answer'].includes(side))throw Object.assign(new Error('The ICE candidate sender is invalid.'),{status:403});
      if(!candidate||typeof candidate.candidate!=='string'||candidate.candidate.length>4096)throw Object.assign(new Error('The ICE candidate is invalid.'),{status:400});
      const key=side==='offer'?'offerCandidates':'answerCandidates', candidates=Array.isArray(call[key])?call[key]:[];
      const candidateId=`${candidate.candidate}|${candidate.sdpMid||''}|${candidate.sdpMLineIndex??''}`;
      if(candidates.some(item=>`${item.candidate}|${item.sdpMid||''}|${item.sdpMLineIndex??''}`===candidateId))return call;
      if(candidates.length>=100)throw Object.assign(new Error('The call has too many ICE candidates.'),{status:413});
      updated={...call,[key]:[...candidates,candidate],updatedAt:now()};
    } else if(action==='accept') {
      if(userId!==call.toId)throw Object.assign(new Error('Only the called participant can accept.'),{status:403});
      if(call.status!=='ringing')throw Object.assign(new Error('This call is no longer ringing.'),{status:409});
      const answer=body.answer;
      if(!answer||answer.type!=='answer'||typeof answer.sdp!=='string'||answer.sdp.length>90000)throw Object.assign(new Error('The voice call answer is invalid.'),{status:400});
      updated={...call,status:'accepted',answer,acceptedAt:now(),updatedAt:now()};
    } else if(action==='reject') {
      if(userId!==call.toId)throw Object.assign(new Error('Only the called participant can decline.'),{status:403});
      updated={...call,status:'rejected',updatedAt:now(),endedAt:now()};
    } else if(action==='end') {
      if(userId!==call.toId&&userId!==call.from.id)throw Object.assign(new Error('You are not part of this call.'),{status:403});
      updated={...call,status:'ended',updatedAt:now(),endedAt:now()};
    } else throw Object.assign(new Error('Choose a valid call action.'),{status:400});
    const saved=await openStore().set(callKey(id),JSON.stringify(updated),{onlyIfMatch:current.etag});
    if(saved.modified){if(action!=='candidate')await recordEvent({type:`call.${updated.status}`,callId:id,from:call.from,toId:call.toId,toRole:call.toRole,audience:['dispatcher','patient','crew']});return updated;}
  }
  throw Object.assign(new Error('Call state changed. Refresh and retry.'),{status:409});
}
async function getCollaboration(userId, role) {
  const [participants,messages,calls,events]=await Promise.all([listRecords('participants/'),listRecords('messages/'),listRecords('calls/'),listRecords('events/')]);
  const fresh=participants.filter(p=>Date.now()-new Date(p.lastSeen).getTime()<90000).sort((a,b)=>a.role.localeCompare(b.role)||a.name.localeCompare(b.name));
  const visibleMessages=messages.filter(m=>m.from?.id===userId||m.toId===userId||m.toRole==='all'||m.toRole===role).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).slice(-80);
  const visibleCalls=calls.filter(c=>c.from?.id===userId||c.toId===userId||c.toRole===role).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,30);
  const visibleEvents=events.filter(e=>!Array.isArray(e.audience)||e.audience.includes(role)||e.toId===userId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,50);
  return {participants:fresh,messages:visibleMessages,calls:visibleCalls,events:visibleEvents,serverTime:now(),demo:true};
}
export default async function handler(request) {
  try {
    const url=new URL(request.url),parts=url.pathname.split('/').filter(Boolean);
    if(parts[0]!=='api')return json(404,{error:'Not found.'});
    if(request.method==='GET'&&parts[1]==='health'){await openStore().get('meta/schema-v1');return json(200,{ok:true,storage:'reachable',backend:'netlify-blobs',demo:true});}
    if(request.method==='GET'&&(parts.length===1||parts[1]==='state'))return json(200,await getState());
    if(request.method==='GET'&&parts[1]==='collaboration')return json(200,await getCollaboration(clean(url.searchParams.get('userId'),100),clean(url.searchParams.get('role'),20)));
    if(request.method==='POST'&&parts[1]==='presence'){const body=await readBody(request);return json(200,{participant:await publishPresence(body)});}
    if(request.method==='POST'&&parts[1]==='locations'){const body=await readBody(request);return json(200,{location:await publishLocation(body)});}
    if(request.method==='POST'&&parts[1]==='messages'){const body=await readBody(request);return json(201,{message:await publishMessage(body)});}
    if(request.method==='POST'&&parts[1]==='calls'&&parts.length===2){const body=await readBody(request);return json(201,{call:await createCall(body)});}
    if(parts[1]==='calls'&&parts[2]&&parts.length===3&&request.method==='GET'){const call=await openStore().get(callKey(decodeURIComponent(parts[2])),{type:'json'});return call?json(200,{call}):json(404,{error:'Call not found.'});}
    if(parts[1]==='calls'&&parts[2]&&parts.length===3&&request.method==='PATCH'){const body=await readBody(request);return json(200,{call:await updateCall(decodeURIComponent(parts[2]),body)});}
    if(request.method==='POST'&&parts[1]==='incidents'&&parts.length===2){const body=await readBody(request);await ensureSeeded();const incident=await createIncident(body);return json(201,{...(await getState()),incident});}
    if(request.method==='POST'&&parts[1]==='incidents'&&parts[2]&&parts[3]==='assign'){const body=await readBody(request);await ensureSeeded();const incident=await assignIncident(decodeURIComponent(parts[2]),body);return json(200,{...(await getState()),incident});}
    if(request.method==='PATCH'&&parts[1]==='incidents'&&parts[2]&&parts[3]==='status'){const body=await readBody(request);await ensureSeeded();const result=await updateIncidentStatus(decodeURIComponent(parts[2]),body);return json(200,{...(await getState()),incident:result.incident});}
    return json(404,{error:'API route not found.'});
  } catch(error) {
    const status=Number.isInteger(error.status)?error.status:500;
    const expired=/token expired|failed to decode token/i.test(String(error?.message||error));
    return json(expired?503:status,{error:expired?'Netlify Blobs authentication expired. Remove any manually added NETLIFY_BLOBS_CONTEXT override, then redeploy the Function.':status===500?'The dispatch backend could not complete the request.':error.message});
  }
}
export const config={path:['/api','/api/*']};
