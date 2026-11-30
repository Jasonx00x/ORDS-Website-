(() => {
  const form = document.querySelector('#hoodie-form');
  const submit = form.querySelector('button[type=submit]');
  const summary = document.querySelector('#drop-countdown');
  const status = document.querySelector('#form-status');
  const options = Array.from(form.elements.size.options).filter(o => o.value);
  const timingNote = document.querySelector('#reservation-timing-note');
  const smallNote = document.querySelector('#small-shipping-note');
  const showTimingNote = () => {
    const size = form.elements.size.value;
    smallNote.hidden = size !== 'S';
    timingNote.hidden = !size;
  };
  form.elements.size.addEventListener('change', showTimingNote);
  let pending = false, ready = false, uncertain = false;
  async function refresh() {
    ready = false;
    submit.disabled = true;
    try {
      const res = await fetch('/hoodie-reservation-availability', {cache:'no-store'});
      if (!res.ok) throw new Error();
      const {remaining, smallPreorderOpen} = await res.json();
      if (typeof smallPreorderOpen !== 'boolean' || !options.filter(o=>o.value!=='S').every(o=>Number.isInteger(remaining?.[o.value]) && remaining[o.value]>=0 && remaining[o.value]<=3)) throw new Error();
      for (const option of options) {
        if (option.value === 'S') {
          option.disabled = !smallPreorderOpen;
          continue;
        }
        option.disabled = remaining[option.value] === 0;
        option.textContent = option.value + (option.disabled ? ' (fully reserved)' : '');
      }
      if (form.elements.size.selectedOptions[0]?.disabled) form.elements.size.value = '';
      ready = options.some(o => !o.disabled);
      summary.textContent = ready ? 'Incoming stock · limited quantities' : 'All spots are reserved';
    } catch {
      summary.textContent = 'Can’t check availability right now';
    }
    showTimingNote();
    submit.disabled = !ready || pending || uncertain;
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!ready || pending || uncertain || !form.reportValidity()) return;
    const isSmall = form.elements.size.value === 'S';
    pending = true;
    submit.disabled = true;
    status.textContent = 'Sending your request…';
    try {
      const res = await fetch('/hoodie-reservation', {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-ORDS-Reservation-Attempt':crypto.randomUUID()},body:new URLSearchParams(new FormData(form))});
      if (res.ok) {
        status.textContent = isSmall ? 'Small preorder request received. No payment was taken. ORDS will confirm timing by email.' : 'Request received. No payment was taken. ORDS will follow up with next steps.';
        form.reset();
      } else if(res.status === 409) {
        const result = await res.json();
        if (result.code !== 'sold-out') throw new Error();
        status.textContent = 'That size is fully reserved. You can select another size if available.';
      } else {
        throw new Error();
      }
    } catch {
      uncertain = true;
      status.textContent = 'We couldn’t confirm your request. Please contact ORDS before trying again. No payment was taken.';
    } finally {
      pending = false;
      await refresh();
      status.focus();
    }
  });
  refresh();
})();
