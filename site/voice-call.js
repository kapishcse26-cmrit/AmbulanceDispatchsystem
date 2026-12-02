(() => {
  let activePc=null,localStream=null,activeCallId=null,monitorTimer=0,answerApplied=false;
  let activeSide=null,pendingCandidates=[],candidateNoticeShown=false,monitorBusy=false;
  const remoteCandidateIds=new Set();
  const iceConfig={iceServers:[{urls:'stun:stun.l.google.com:19302'}],iceCandidatePoolSize:4};
  const user=()=>window.ResponseCollab?.identity();
  const audio=()=>document.getElementById('remoteAudio');
  function notify(text){document.dispatchEvent(new CustomEvent('rd:toast',{detail:text}))}
  function candidateId(candidate){return `${candidate.candidate}|${candidate.sdpMid||''}|${candidate.sdpMLineIndex??''}`}
  async function sendCandidate(candidate){
    if(!activeCallId||!activeSide)return;
    try{await window.ResponseCollab.request(`/api/calls/${encodeURIComponent(activeCallId)}`,'PATCH',{userId:user()?.id,action:'candidate',side:activeSide,candidate})}
    catch(error){if(!candidateNoticeShown){candidateNoticeShown=true;notify(error.message||'Call network setup could not finish.')}}
  }
  async function flushCandidates(){const queue=pendingCandidates.splice(0);for(const candidate of queue)await sendCandidate(candidate)}
  async function applyRemoteCandidates(call,side){
    if(!activePc||!activePc.remoteDescription)return;
    const candidates=call[side==='offer'?'offerCandidates':'answerCandidates']||[];
    for(const candidate of candidates){const id=candidateId(candidate);if(remoteCandidateIds.has(id))continue;try{await activePc.addIceCandidate(candidate);remoteCandidateIds.add(id)}catch{}}
  }
  function makePeer(){
    const pc=new RTCPeerConnection(iceConfig);
    pc.onicecandidate=event=>{if(!event.candidate)return;const item=event.candidate.toJSON();if(activeCallId)void sendCandidate(item);else pendingCandidates.push(item)};
    pc.ontrack=event=>{const player=audio();if(player){player.srcObject=event.streams[0];player.play().catch(()=>notify('Tap the page once to enable call audio.'))}};
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')notify('Voice route failed. This network may need a TURN relay.');if(pc.connectionState==='connected')notify('Voice call connected.')};
    return pc;
  }
  async function microphone(){if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone calling needs a supported browser on HTTPS.');return navigator.mediaDevices.getUserMedia({audio:true,video:false})}
  async function startVoiceCall(participant){
    if(activePc)throw Error('Finish the current call first.');
    if(!participant?.id)throw Error('Choose an active team member first.');
    const me=user();if(!me)throw Error('Choose a demo role first.');
    candidateNoticeShown=false;pendingCandidates=[];remoteCandidateIds.clear();activeSide='offer';
    localStream=await microphone();activePc=makePeer();localStream.getTracks().forEach(track=>activePc.addTrack(track,localStream));
    const offer=await activePc.createOffer();await activePc.setLocalDescription(offer);
    // Send the offer immediately; ICE candidates are relayed as they are gathered.
    const result=await window.ResponseCollab.request('/api/calls','POST',{from:me,toId:participant.id,toRole:participant.role,offer:activePc.localDescription.toJSON()});
    activeCallId=result.call.id;answerApplied=false;await flushCandidates();
    notify(`Calling ${participant.name}…`);monitorCall(true);return result.call;
  }
  async function acceptVoiceCall(call){
    if(activePc)await hangUp();
    const me=user();if(!me||call.toId!==me.id)throw Error('This call is not addressed to this demo profile.');
    candidateNoticeShown=false;pendingCandidates=[];remoteCandidateIds.clear();activeSide='answer';
    localStream=await microphone();activePc=makePeer();localStream.getTracks().forEach(track=>activePc.addTrack(track,localStream));
    await activePc.setRemoteDescription(call.offer);await applyRemoteCandidates(call,'offer');
    const answer=await activePc.createAnswer();await activePc.setLocalDescription(answer);
    await window.ResponseCollab.request(`/api/calls/${encodeURIComponent(call.id)}`,'PATCH',{userId:me.id,action:'accept',answer:activePc.localDescription.toJSON()});
    activeCallId=call.id;answerApplied=true;await flushCandidates();await applyRemoteCandidates(call,'offer');
    notify(`Connecting call with ${call.from.name}…`);monitorCall(false);return true;
  }
  function monitorCall(isCaller){
    clearInterval(monitorTimer);let started=Date.now();monitorBusy=false;
    monitorTimer=setInterval(async()=>{
      if(!activeCallId||monitorBusy)return;monitorBusy=true;
      try{
        const {call}=await window.ResponseCollab.request(`/api/calls/${encodeURIComponent(activeCallId)}`);
        if(isCaller&&call.answer&&!answerApplied&&activePc){await activePc.setRemoteDescription(call.answer);answerApplied=true;notify('Call answered; connecting…')}
        await applyRemoteCandidates(call,isCaller?'answer':'offer');
        if(['ended','rejected'].includes(call.status)){notify(call.status==='rejected'?'Call declined.':'Call ended.');closeLocal()}
        else if(isCaller&&Date.now()-started>60000&&call.status==='ringing'){await hangUp();notify('No answer. Call ended.')}
      }catch{}finally{monitorBusy=false}
    },650);
  }
  function closeLocal(){clearInterval(monitorTimer);monitorTimer=0;if(activePc){activePc.ontrack=null;activePc.onicecandidate=null;activePc.close();activePc=null}if(localStream){localStream.getTracks().forEach(track=>track.stop());localStream=null}const player=audio();if(player)player.srcObject=null;activeCallId=null;activeSide=null;pendingCandidates=[];answerApplied=false;monitorBusy=false;document.dispatchEvent(new CustomEvent('rd:call-ended'))}
  async function hangUp(){const id=activeCallId,me=user();if(id&&me){try{await window.ResponseCollab.request(`/api/calls/${encodeURIComponent(id)}`,'PATCH',{userId:me.id,action:'end'})}catch{}}closeLocal()}
  async function rejectVoiceCall(call){const me=user();await window.ResponseCollab.request(`/api/calls/${encodeURIComponent(call.id)}`,'PATCH',{userId:me.id,action:'reject'});notify('Call declined.')}
  window.ResponseVoice={start:startVoiceCall,accept:acceptVoiceCall,reject:rejectVoiceCall,hangUp,active:()=>Boolean(activeCallId)};
})();
