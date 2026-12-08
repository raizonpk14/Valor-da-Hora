// =========================================================================
// AUTENTICAÇÃO ONLINE DE LICENÇA (ZERO SEGREDOS NO FRONTEND)
// =========================================================================
const LICENSE_STORAGE_KEY = 'vh_online_license_session';
const DEVICE_ID_STORAGE_KEY = 'vh_installation_device_id';

function getOrCreateDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!deviceId) {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    deviceId = 'dev_' + Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
  }
  return deviceId;
}

function getEdgeFunctionUrl(fnName) {
  const base = (window.VH_CONFIG && window.VH_CONFIG.SUPABASE_URL || '').replace(/\/+$/, '');
  return `${base}/functions/v1/${fnName}`;
}

function getPublicHeaders() {
  const anon = (window.VH_CONFIG && window.VH_CONFIG.SUPABASE_ANON_KEY) || '';
  return {
    'Content-Type': 'application/json',
    'apikey': anon,
    'Authorization': `Bearer ${anon}`
  };
}

function showAuthGate(errorMessage = '') {
  const gate = document.getElementById('authGate');
  const checking = document.getElementById('authCheckingState');
  const fields = document.getElementById('authFormFields');
  const badge = document.getElementById('licenseBadge');
  const errEl = document.getElementById('authError');

  checking.classList.add('hidden');
  fields.classList.remove('hidden');
  badge.classList.add('hidden');
  gate.classList.remove('hidden');

  if (errorMessage) {
    errEl.innerText = errorMessage;
    errEl.classList.remove('hidden');
  } else {
    errEl.classList.add('hidden');
  }
}

function unlockAppUI() {
  document.getElementById('authGate').classList.add('hidden');
  document.getElementById('licenseBadge').classList.remove('hidden');
}

async function checkLicenseOnBoot() {
  const saved = JSON.parse(localStorage.getItem(LICENSE_STORAGE_KEY) || 'null');
  if (!saved || !saved.activationToken || !saved.email) {
    showAuthGate();
    return false;
  }

  // Exibe estado de verificação online obrigatória
  document.getElementById('authGate').classList.remove('hidden');
  document.getElementById('authFormFields').classList.add('hidden');
  document.getElementById('authCheckingState').classList.remove('hidden');

  try {
    const resp = await fetch(getEdgeFunctionUrl('verify-license'), {
      method: 'POST',
      headers: getPublicHeaders(),
      body: JSON.stringify({
        email: saved.email,
        activationToken: saved.activationToken,
        deviceId: getOrCreateDeviceId()
      })
    });

    const data = await resp.json();

    if (resp.ok && data.valid === true) {
      unlockAppUI();
      return true;
    } else {
      localStorage.removeItem(LICENSE_STORAGE_KEY);
      showAuthGate(data.error || 'Sua licença não está mais ativa neste dispositivo ou foi revogada.');
      return false;
    }
  } catch (err) {
    showAuthGate('Não foi possível validar sua licença online. Verifique sua conexão com a internet e recarregue a página.');
    return false;
  }
}

async function activateLicense() {
  const email = document.getElementById('licenseEmail').value.trim().toLowerCase();
  const key = document.getElementById('licenseKey').value.trim().toUpperCase();
  const errEl = document.getElementById('authError');
  const btn = document.getElementById('btnActivateLicense');

  if (!email || !email.includes('@')) {
    errEl.innerText = 'Informe um endereço de e-mail válido.';
    errEl.classList.remove('hidden');
    return;
  }

  if (!key || key.length < 10) {
    errEl.innerText = 'Informe a chave de ativação completa.';
    errEl.classList.remove('hidden');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Validando no servidor...';
  errEl.classList.add('hidden');

  try {
    const deviceId = getOrCreateDeviceId();
    const resp = await fetch(getEdgeFunctionUrl('activate-license'), {
      method: 'POST',
      headers: getPublicHeaders(),
      body: JSON.stringify({
        email,
        licenseKey: key,
        deviceId,
        userAgent: navigator.userAgent.slice(0, 180)
      })
    });

    const data = await resp.json();

    if (resp.ok && data.activated && data.activationToken) {
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify({
        email,
        activationToken: data.activationToken,
        deviceId,
        activatedAt: new Date().toISOString()
      }));
      unlockAppUI();
    } else {
      errEl.innerText = data.error || 'Falha ao ativar licença. Verifique o e-mail e a chave.';
      errEl.classList.remove('hidden');
    }
  } catch (err) {
    errEl.innerText = 'Erro de conexão com o servidor de licenças. Tente novamente.';
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-shield-halved"></i> Validar e Liberar Acesso';
  }
}
