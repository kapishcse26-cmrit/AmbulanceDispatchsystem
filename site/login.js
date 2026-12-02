(() => {
  const choices=[...document.querySelectorAll('[data-role-choice]')],form=document.getElementById('loginForm'),name=document.getElementById('displayName'),unit=document.getElementById('unitSelect'),unitLabel=document.getElementById('unitLabel'),submit=form.querySelector('button[type="submit"]');
  let role='dispatcher';
  function choose(next){role=next;choices.forEach(card=>card.classList.toggle('selected',card.dataset.roleChoice===role));unit.hidden=unitLabel.hidden=role!=='crew';submit.innerHTML=`Continue as ${role==='crew'?'Ambulance crew member':role[0].toUpperCase()+role.slice(1)} <span>→</span>`;name.value=role==='dispatcher'?'Kapish':role==='patient'?'Aarav Menon':'Kavya Nair'}
  choices.forEach(card=>card.addEventListener('click',()=>choose(card.dataset.roleChoice)));
  form.addEventListener('submit',event=>{event.preventDefault();const displayName=name.value.trim();if(!displayName)return;const profile={id:`${role}-${crypto.randomUUID()}`,name:displayName,role,unitId:role==='crew'?unit.value:null,createdAt:new Date().toISOString()};sessionStorage.setItem('rd-connected-profile',JSON.stringify(profile));location.href=role==='dispatcher'?'dispatcher.html':`${role}.html`});
  choose('dispatcher');
})();
