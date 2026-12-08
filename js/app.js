// =========================================================================
// ESTRUTURA MULTI-CLIENTES & ESTADO DO APLICATIVO
// =========================================================================
let appState = JSON.parse(localStorage.getItem('vh_multiclient_state')) || null;

if (!appState) {
  const legacyEntries = JSON.parse(localStorage.getItem('vh_entries')) || [];
  const legacySettings = JSON.parse(localStorage.getItem('vh_settings')) || {
    workerName: '',
    reportTitle: 'Relatório de Horas Trabalhadas',
    hourlyRate: 0,
    bonusAmount: 0
  };

  const defaultId = 'client_' + Date.now();
  const initialBonuses = [];
  if (Number(legacySettings.bonusAmount) > 0) {
    initialBonuses.push({
      id: Date.now() + 1,
      date: new Date().toISOString().slice(0, 10),
      amount: Number(legacySettings.bonusAmount),
      reason: 'Bonificação inicial',
      details: 'Importada das configurações anteriores',
      active: true
    });
  }

  appState = {
    activeClientId: defaultId,
    clients: [
      {
        id: defaultId,
        name: 'Cliente Padrão',
        active: true,
        workerName: legacySettings.workerName || '',
        reportTitle: legacySettings.reportTitle || 'Relatório de Horas Trabalhadas',
        hourlyRate: legacySettings.hourlyRate || 0,
        entries: legacyEntries.map(e => ({ ...e, active: e.active !== false })),
        bonuses: initialBonuses,
        discounts: []
      }
    ]
  };
  persistState();
}

appState.clients.forEach((c, idx) => {
  if (c.active === undefined) c.active = true;
  if (!Array.isArray(c.entries)) c.entries = [];
  if (!Array.isArray(c.bonuses)) c.bonuses = [];
  if (!Array.isArray(c.discounts)) c.discounts = [];

  if (Number(c.bonusAmount) > 0 && c.bonuses.length === 0) {
    c.bonuses.push({
      id: Date.now() + idx + 10,
      date: new Date().toISOString().slice(0, 10),
      amount: Number(c.bonusAmount),
      reason: 'Bonificação',
      details: 'Convertida do campo anterior',
      active: true
    });
    delete c.bonusAmount;
  }

  c.entries.forEach(e => { if (e.active === undefined) e.active = true; });
  c.bonuses.forEach(b => { if (b.active === undefined) b.active = true; });
  c.discounts.forEach(d => { if (d.active === undefined) d.active = true; });
});

function persistState() {
  localStorage.setItem('vh_multiclient_state', JSON.stringify(appState));
}

function getActiveClient() {
  let client = appState.clients.find(c => c.id === appState.activeClientId);
  if (!client && appState.clients.length > 0) {
    client = appState.clients[0];
    appState.activeClientId = client.id;
  }
  return client;
}

document.addEventListener('DOMContentLoaded', () => {
  checkLicenseOnBoot();
  const todayStr = getLocalDateString(new Date());
  document.getElementById('entryDate').value = todayStr;
  document.getElementById('bonusDate').value = todayStr;
  document.getElementById('discountDate').value = todayStr;
  renderClientSelector();
  loadActiveClientToUI();
  updateFilterLabel();
  render();
});

function getLocalDateString(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// =========================================================================
// FILTRO POR MÊS E INTERVALO DE DATAS (SEMANA / PERÍODO)
// =========================================================================
function onFilterMonthChange() {
  const monthVal = document.getElementById('filterMonth').value;
  if (monthVal) {
    const [year, month] = monthVal.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    document.getElementById('filterStartDate').value = getLocalDateString(firstDay);
    document.getElementById('filterEndDate').value = getLocalDateString(lastDay);
  }
  updateFilterLabel();
  render();
}

function onFilterRangeChange() {
  document.getElementById('filterMonth').value = '';
  updateFilterLabel();
  render();
}

function setCurrentWeekFilter() {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = Domingo
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  document.getElementById('filterMonth').value = '';
  document.getElementById('filterStartDate').value = getLocalDateString(monday);
  document.getElementById('filterEndDate').value = getLocalDateString(sunday);
  updateFilterLabel();
  render();
}

function clearDateFilters() {
  document.getElementById('filterMonth').value = '';
  document.getElementById('filterStartDate').value = '';
  document.getElementById('filterEndDate').value = '';
  updateFilterLabel();
  render();
}

function getActiveDateFilter() {
  const monthVal = document.getElementById('filterMonth').value;
  const startDate = document.getElementById('filterStartDate').value;
  const endDate = document.getElementById('filterEndDate').value;
  return { monthVal, startDate, endDate };
}

function isDateInActiveFilter(dateStr) {
  if (!dateStr) return false;
  const { monthVal, startDate, endDate } = getActiveDateFilter();

  if (monthVal && !startDate && !endDate) {
    return dateStr.startsWith(monthVal);
  }
  if (startDate && dateStr < startDate) {
    return false;
  }
  if (endDate && dateStr > endDate) {
    return false;
  }
  return true;
}

function getFilterDescription() {
  const { monthVal, startDate, endDate } = getActiveDateFilter();
  if (startDate && endDate) {
    return `Período: ${formatDate(startDate)} até ${formatDate(endDate)}`;
  }
  if (startDate) {
    return `Período: a partir de ${formatDate(startDate)}`;
  }
  if (endDate) {
    return `Período: até ${formatDate(endDate)}`;
  }
  if (monthVal) {
    const [y, m] = monthVal.split('-');
    return `Período: Mês ${m}/${y}`;
  }
  return 'Período: Todos os lançamentos';
}

function updateFilterLabel() {
  document.getElementById('activeFilterLabel').innerText = getFilterDescription();
}

// =========================================================================
// CLIENTES
// =========================================================================
function renderClientSelector() {
  const select = document.getElementById('clientSelect');
  const showInactive = document.getElementById('showInactiveClients').checked;
  select.innerHTML = '';

  let visibleClients = appState.clients.filter(c => showInactive || c.active !== false);
  if (visibleClients.length === 0 && appState.clients.length > 0) {
    visibleClients = appState.clients;
  }

  visibleClients.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.active === false ? `${c.name} (Inativo)` : c.name;
    if (c.id === appState.activeClientId) opt.selected = true;
    select.appendChild(opt);
  });

  if (!visibleClients.some(c => c.id === appState.activeClientId) && visibleClients.length > 0) {
    appState.activeClientId = visibleClients[0].id;
    persistState();
    loadActiveClientToUI();
    render();
  }
}

function loadActiveClientToUI() {
  const client = getActiveClient();
  if (!client) return;
  document.getElementById('workerName').value = client.workerName || '';
  document.getElementById('reportTitle').value = client.reportTitle || 'Relatório de Horas Trabalhadas';
  document.getElementById('hourlyRate').value = client.hourlyRate || '';
  document.getElementById('tableClientBadge').innerText = client.name;

  const isInactive = client.active === false;
  const banner = document.getElementById('inactiveClientBanner');
  const toggleBtn = document.getElementById('btnToggleClientStatus');

  if (isInactive) {
    banner.classList.remove('hidden');
    toggleBtn.innerHTML = '<i class="fa-solid fa-rotate-left text-emerald-400"></i> <span class="hidden md:inline">Reativar</span>';
    toggleBtn.title = 'Reativar cliente atual';
  } else {
    banner.classList.add('hidden');
    toggleBtn.innerHTML = '<i class="fa-solid fa-ban"></i> <span class="hidden md:inline">Inativar</span>';
    toggleBtn.title = 'Inativar cliente atual';
  }
}

function saveCurrentClientData() {
  const client = getActiveClient();
  if (!client) return;
  client.workerName = document.getElementById('workerName').value;
  client.reportTitle = document.getElementById('reportTitle').value || 'Relatório de Horas Trabalhadas';
  client.hourlyRate = parseFloat(document.getElementById('hourlyRate').value) || 0;
  persistState();
}

function switchClient() {
  cancelEditEntry();
  cancelEditBonus();
  cancelEditDiscount();
  const selectedId = document.getElementById('clientSelect').value;
  appState.activeClientId = selectedId;
  persistState();
  loadActiveClientToUI();
  render();
}

function addNewClient() {
  const name = prompt('Digite o nome do novo Cliente ou Projeto (ex: Empresa Alfa, Obra Centro):');
  if (!name || !name.trim()) return;

  const currentClient = getActiveClient();
  const newId = 'client_' + Date.now();
  appState.clients.push({
    id: newId,
    name: name.trim(),
    active: true,
    workerName: currentClient ? currentClient.workerName : '',
    reportTitle: `Relatório de Horas - ${name.trim()}`,
    hourlyRate: 0,
    entries: [],
    bonuses: [],
    discounts: []
  });
  appState.activeClientId = newId;
  persistState();
  renderClientSelector();
  loadActiveClientToUI();
  render();
}

function renameCurrentClient() {
  const client = getActiveClient();
  if (!client) return;
  const newName = prompt('Novo nome para este Cliente / Projeto:', client.name);
  if (!newName || !newName.trim()) return;
  client.name = newName.trim();
  persistState();
  renderClientSelector();
  loadActiveClientToUI();
}

function toggleCurrentClientStatus() {
  const client = getActiveClient();
  if (!client) return;
  const willInactivate = client.active !== false;

  if (willInactivate) {
    const activeCount = appState.clients.filter(c => c.active !== false).length;
    if (activeCount <= 1 && !document.getElementById('showInactiveClients').checked) {
      document.getElementById('showInactiveClients').checked = true;
    }
    if (!confirm(`Deseja INATIVAR o cliente "${client.name}"? Nenhum dado será apagado e você poderá reativá-lo quando quiser.`)) {
      return;
    }
    client.active = false;
  } else {
    client.active = true;
  }

  persistState();
  renderClientSelector();
  loadActiveClientToUI();
  render();
}

// =========================================================================
// TURNOS
// =========================================================================
function saveEntry() {
  const client = getActiveClient();
  if (!client) return;

  const editingId = document.getElementById('editingEntryId').value;
  const date = document.getElementById('entryDate').value;
  const startTime = document.getElementById('startTime').value;
  const endTime = document.getElementById('endTime').value;
  const breakMinutes = parseInt(document.getElementById('breakMinutes').value) || 0;
  const desc = document.getElementById('entryDesc').value.trim();

  if (!date || !startTime || !endTime) {
    alert('Por favor, preencha a data, horário de entrada e saída.');
    return;
  }

  const start = new Date(`${date}T${startTime}`);
  let end = new Date(`${date}T${endTime}`);
  if (end <= start) {
    end.setDate(end.getDate() + 1);
  }

  const diffMs = end - start;
  const totalMinutes = Math.max(0, Math.floor(diffMs / 60000) - breakMinutes);

  if (editingId) {
    const entry = client.entries.find(e => String(e.id) === String(editingId));
    if (entry) {
      entry.date = date;
      entry.startTime = startTime;
      entry.endTime = endTime;
      entry.breakMinutes = breakMinutes;
      entry.totalMinutes = totalMinutes;
      entry.desc = desc;
      entry.updatedAt = new Date().toISOString();
    }
    cancelEditEntry();
  } else {
    client.entries.push({
      id: Date.now(),
      date,
      startTime,
      endTime,
      breakMinutes,
      totalMinutes,
      desc,
      active: true
    });
    resetEntryInputs();
  }

  persistState();
  render();
}

function editEntry(id) {
  const client = getActiveClient();
  if (!client) return;
  const entry = client.entries.find(e => e.id === id);
  if (!entry) return;

  document.getElementById('editingEntryId').value = entry.id;
  document.getElementById('entryDate').value = entry.date;
  document.getElementById('startTime').value = entry.startTime;
  document.getElementById('endTime').value = entry.endTime;
  document.getElementById('breakMinutes').value = entry.breakMinutes;
  document.getElementById('entryDesc').value = entry.desc || '';

  document.getElementById('entryFormCard').classList.add('border-amber-500/70');
  document.getElementById('entryFormTitle').innerHTML = '<i class="fa-solid fa-pen-to-square text-amber-400"></i> Editando Turno';
  document.getElementById('cancelEditEntryBtn').classList.remove('hidden');

  const btn = document.getElementById('saveEntryBtn');
  btn.className = 'w-full bg-amber-600 hover:bg-amber-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvar Alterações';

  document.getElementById('entryFormCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEditEntry() {
  document.getElementById('editingEntryId').value = '';
  document.getElementById('entryFormCard').classList.remove('border-amber-500/70');
  document.getElementById('entryFormTitle').innerHTML = '<i class="fa-solid fa-calendar-plus text-indigo-400"></i> Lançar Turno de Trabalho';
  document.getElementById('cancelEditEntryBtn').classList.add('hidden');

  const btn = document.getElementById('saveEntryBtn');
  btn.className = 'w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-plus"></i> Adicionar Turno';
  resetEntryInputs();
}

function resetEntryInputs() {
  document.getElementById('startTime').value = '';
  document.getElementById('endTime').value = '';
  document.getElementById('breakMinutes').value = '0';
  document.getElementById('entryDesc').value = '';
}

function toggleEntryStatus(id) {
  const client = getActiveClient();
  if (!client) return;
  const entry = client.entries.find(e => e.id === id);
  if (!entry) return;
  entry.active = entry.active === false ? true : false;
  persistState();
  render();
}

// =========================================================================
// BONIFICAÇÕES DETALHADAS
// =========================================================================
function saveBonus() {
  const client = getActiveClient();
  if (!client) return;

  const editingId = document.getElementById('editingBonusId').value;
  const date = document.getElementById('bonusDate').value;
  const amount = parseFloat(document.getElementById('bonusItemAmount').value) || 0;
  const reason = document.getElementById('bonusReason').value.trim();
  const details = document.getElementById('bonusDetails').value.trim();

  if (!date || amount <= 0 || !reason) {
    alert('Por favor, preencha a data da bonificação, um valor maior que zero e o motivo/o que é a bonificação.');
    return;
  }

  if (editingId) {
    const bns = client.bonuses.find(b => String(b.id) === String(editingId));
    if (bns) {
      bns.date = date;
      bns.amount = amount;
      bns.reason = reason;
      bns.details = details;
      bns.updatedAt = new Date().toISOString();
    }
    cancelEditBonus();
  } else {
    client.bonuses.push({
      id: Date.now(),
      date,
      amount,
      reason,
      details,
      active: true
    });
    resetBonusInputs();
  }

  persistState();
  render();
}

function editBonus(id) {
  const client = getActiveClient();
  if (!client) return;
  const bns = client.bonuses.find(b => b.id === id);
  if (!bns) return;

  document.getElementById('editingBonusId').value = bns.id;
  document.getElementById('bonusDate').value = bns.date;
  document.getElementById('bonusItemAmount').value = bns.amount;
  document.getElementById('bonusReason').value = bns.reason;
  document.getElementById('bonusDetails').value = bns.details || '';

  document.getElementById('bonusFormCard').classList.add('border-amber-500/70');
  document.getElementById('bonusFormTitle').innerHTML = '<i class="fa-solid fa-pen-to-square text-amber-400"></i> Editando Bonificação';
  document.getElementById('cancelEditBonusBtn').classList.remove('hidden');

  const btn = document.getElementById('saveBonusBtn');
  btn.className = 'w-full bg-amber-600 hover:bg-amber-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvar Bonificação';

  document.getElementById('bonusFormCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEditBonus() {
  document.getElementById('editingBonusId').value = '';
  document.getElementById('bonusFormCard').classList.remove('border-amber-500/70');
  document.getElementById('bonusFormTitle').innerHTML = '<i class="fa-solid fa-award text-emerald-400"></i> Lançar Bonificação';
  document.getElementById('cancelEditBonusBtn').classList.add('hidden');

  const btn = document.getElementById('saveBonusBtn');
  btn.className = 'w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-plus"></i> Registrar Bonificação';
  resetBonusInputs();
}

function resetBonusInputs() {
  document.getElementById('bonusItemAmount').value = '';
  document.getElementById('bonusReason').value = '';
  document.getElementById('bonusDetails').value = '';
}

function toggleBonusStatus(id) {
  const client = getActiveClient();
  if (!client) return;
  const bns = client.bonuses.find(b => b.id === id);
  if (!bns) return;
  bns.active = bns.active === false ? true : false;
  persistState();
  render();
}

// =========================================================================
// DESCONTOS
// =========================================================================
function saveDiscount() {
  const client = getActiveClient();
  if (!client) return;

  const editingId = document.getElementById('editingDiscountId').value;
  const date = document.getElementById('discountDate').value;
  const amount = parseFloat(document.getElementById('discountAmount').value) || 0;
  const reason = document.getElementById('discountReason').value.trim();
  const details = document.getElementById('discountDetails').value.trim();

  if (!date || amount <= 0 || !reason) {
    alert('Por favor, preencha a data, um valor maior que zero e o motivo do desconto.');
    return;
  }

  if (editingId) {
    const disc = client.discounts.find(d => String(d.id) === String(editingId));
    if (disc) {
      disc.date = date;
      disc.amount = amount;
      disc.reason = reason;
      disc.details = details;
      disc.updatedAt = new Date().toISOString();
    }
    cancelEditDiscount();
  } else {
    client.discounts.push({
      id: Date.now(),
      date,
      amount,
      reason,
      details,
      active: true
    });
    resetDiscountInputs();
  }

  persistState();
  render();
}

function editDiscount(id) {
  const client = getActiveClient();
  if (!client) return;
  const disc = client.discounts.find(d => d.id === id);
  if (!disc) return;

  document.getElementById('editingDiscountId').value = disc.id;
  document.getElementById('discountDate').value = disc.date;
  document.getElementById('discountAmount').value = disc.amount;
  document.getElementById('discountReason').value = disc.reason;
  document.getElementById('discountDetails').value = disc.details || '';

  document.getElementById('discountFormCard').classList.add('border-amber-500/70');
  document.getElementById('discountFormTitle').innerHTML = '<i class="fa-solid fa-pen-to-square text-amber-400"></i> Editando Desconto';
  document.getElementById('cancelEditDiscountBtn').classList.remove('hidden');

  const btn = document.getElementById('saveDiscountBtn');
  btn.className = 'w-full bg-amber-600 hover:bg-amber-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvar Desconto';

  document.getElementById('discountFormCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEditDiscount() {
  document.getElementById('editingDiscountId').value = '';
  document.getElementById('discountFormCard').classList.remove('border-amber-500/70');
  document.getElementById('discountFormTitle').innerHTML = '<i class="fa-solid fa-file-circle-minus text-rose-400"></i> Lançar Desconto / Adiantamento';
  document.getElementById('cancelEditDiscountBtn').classList.add('hidden');

  const btn = document.getElementById('saveDiscountBtn');
  btn.className = 'w-full bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow transition flex items-center justify-center gap-2';
  btn.innerHTML = '<i class="fa-solid fa-minus"></i> Registrar Desconto';
  resetDiscountInputs();
}

function resetDiscountInputs() {
  document.getElementById('discountAmount').value = '';
  document.getElementById('discountReason').value = '';
  document.getElementById('discountDetails').value = '';
}

function toggleDiscountStatus(id) {
  const client = getActiveClient();
  if (!client) return;
  const disc = client.discounts.find(d => d.id === id);
  if (!disc) return;
  disc.active = disc.active === false ? true : false;
  persistState();
  render();
}

// =========================================================================
// BACKUP E RESTAURO
// =========================================================================
function exportBackup() {
  saveCurrentClientData();
  const backupData = {
    app: 'Valor da Hora',
    version: '4.1-period-and-bonuses',
    exportedAt: new Date().toISOString(),
    state: appState
  };
  const dataStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `backup_valor_da_hora_${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (imported && imported.state && Array.isArray(imported.state.clients)) {
        if (confirm('Isso substituirá todos os clientes e registros atuais pelos dados do backup. Deseja continuar?')) {
          imported.state.clients.forEach((c, idx) => {
            if (c.active === undefined) c.active = true;
            if (!Array.isArray(c.entries)) c.entries = [];
            if (!Array.isArray(c.bonuses)) c.bonuses = [];
            if (!Array.isArray(c.discounts)) c.discounts = [];
            if (Number(c.bonusAmount) > 0 && c.bonuses.length === 0) {
              c.bonuses.push({
                id: Date.now() + idx + 20,
                date: new Date().toISOString().slice(0, 10),
                amount: Number(c.bonusAmount),
                reason: 'Bonificação',
                details: 'Convertida do backup anterior',
                active: true
              });
              delete c.bonusAmount;
            }
            c.entries.forEach(en => { if (en.active === undefined) en.active = true; });
            c.bonuses.forEach(bn => { if (bn.active === undefined) bn.active = true; });
            c.discounts.forEach(di => { if (di.active === undefined) di.active = true; });
          });
          appState = imported.state;
          persistState();
          renderClientSelector();
          loadActiveClientToUI();
          render();
          alert('Backup restaurado com sucesso!');
        }
      } else {
        alert('Arquivo inválido. Selecione um arquivo de backup (.json) gerado pelo Valor da Hora.');
      }
    } catch (err) {
      alert('Erro ao ler o arquivo de backup.');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

// =========================================================================
// RENDERIZAÇÃO PRINCIPAL (SOMANDO APENAS O PERÍODO FILTRADO)
// =========================================================================
function render() {
  const client = getActiveClient();
  if (!client) return;

  updateFilterLabel();

  const rate = parseFloat(document.getElementById('hourlyRate').value) || 0;
  const showInactiveEntries = document.getElementById('showInactiveEntries').checked;
  const showInactiveBonuses = document.getElementById('showInactiveBonuses').checked;
  const showInactiveDiscounts = document.getElementById('showInactiveDiscounts').checked;

  // 1. Turnos filtrados por data
  const periodEntries = client.entries.filter(e => isDateInActiveFilter(e.date));
  const tbody = document.getElementById('entriesTableBody');
  tbody.innerHTML = '';
  let activeTotalMinutes = 0;

  periodEntries.forEach(entry => {
    if (entry.active !== false) {
      activeTotalMinutes += entry.totalMinutes;
    }
  });

  const visibleEntries = periodEntries.filter(e => showInactiveEntries || e.active !== false);

  if (visibleEntries.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-6 text-center text-slate-500 text-xs">
          Nenhum turno encontrado no período selecionado para <strong>${escapeHtml(client.name)}</strong>.
        </td>
      </tr>
    `;
  } else {
    visibleEntries.forEach(entry => {
      const isActive = entry.active !== false;
      const hours = (entry.totalMinutes / 60);
      const entryValue = hours * rate;

      const tr = document.createElement('tr');
      tr.className = isActive
        ? 'hover:bg-slate-750 transition'
        : 'bg-slate-900/60 opacity-60 transition';

      tr.innerHTML = `
        <td class="p-3 font-medium">
          <div class="flex items-center gap-2">
            <span class="${!isActive ? 'line-through text-slate-500' : ''}">${formatDate(entry.date)}</span>
            ${!isActive ? '<span class="text-[10px] uppercase bg-amber-950 text-amber-300 border border-amber-700/60 px-1.5 py-0.5 rounded">Inativo</span>' : ''}
          </div>
          ${entry.desc ? `<div class="text-[11px] text-slate-400 ${!isActive ? 'line-through' : ''}">${escapeHtml(entry.desc)}</div>` : ''}
        </td>
        <td class="p-3 ${!isActive ? 'line-through text-slate-500' : ''}">${entry.startTime} - ${entry.endTime}</td>
        <td class="p-3 ${!isActive ? 'line-through text-slate-500' : ''}">${entry.breakMinutes} min</td>
        <td class="p-3 font-semibold ${isActive ? 'text-indigo-400' : 'line-through text-slate-500'}">${formatMinutes(entry.totalMinutes)}</td>
        <td class="p-3 font-semibold ${isActive ? 'text-emerald-400' : 'line-through text-slate-500'}">${formatMoney(entryValue)}</td>
        <td class="p-3 text-right whitespace-nowrap space-x-1">
          <button onclick="editEntry(${entry.id})" title="Editar lançamento" class="bg-slate-700 hover:bg-amber-600 text-slate-200 hover:text-white px-2 py-1 rounded text-xs transition">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button onclick="toggleEntryStatus(${entry.id})" title="${isActive ? 'Inativar turno (não entra na soma)' : 'Reativar turno'}" class="${isActive ? 'bg-slate-700 hover:bg-rose-600 text-slate-200 hover:text-white' : 'bg-emerald-700 hover:bg-emerald-600 text-white'} px-2 py-1 rounded text-xs transition">
            <i class="fa-solid ${isActive ? 'fa-ban' : 'fa-rotate-left'}"></i>
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // 2. Bonificações filtradas por data
  const periodBonuses = (client.bonuses || []).filter(b => isDateInActiveFilter(b.date));
  const bBody = document.getElementById('bonusesTableBody');
  bBody.innerHTML = '';
  let activeTotalBonuses = 0;

  periodBonuses.forEach(bns => {
    if (bns.active !== false) {
      activeTotalBonuses += bns.amount;
    }
  });

  const visibleBonuses = periodBonuses.filter(b => showInactiveBonuses || b.active !== false);

  if (visibleBonuses.length === 0) {
    bBody.innerHTML = `
      <tr>
        <td colspan="4" class="p-5 text-center text-slate-500 text-xs">
          Nenhuma bonificação encontrada no período selecionado para <strong>${escapeHtml(client.name)}</strong>.
        </td>
      </tr>
    `;
  } else {
    visibleBonuses.forEach(bns => {
      const isActive = bns.active !== false;
      const tr = document.createElement('tr');
      tr.className = isActive
        ? 'hover:bg-slate-750 transition'
        : 'bg-slate-900/60 opacity-60 transition';

      tr.innerHTML = `
        <td class="p-3 font-medium whitespace-nowrap align-top">
          <div class="flex items-center gap-2">
            <span class="${!isActive ? 'line-through text-slate-500' : ''}">${formatDate(bns.date)}</span>
            ${!isActive ? '<span class="text-[10px] uppercase bg-amber-950 text-amber-300 border border-amber-700/60 px-1.5 py-0.5 rounded">Inativo</span>' : ''}
          </div>
        </td>
        <td class="p-3 align-top">
          <div class="font-semibold ${isActive ? 'text-emerald-200' : 'line-through text-slate-500'}">${escapeHtml(bns.reason)}</div>
          ${bns.details ? `<div class="text-xs text-slate-400 mt-0.5 ${!isActive ? 'line-through' : ''}">${escapeHtml(bns.details)}</div>` : ''}
        </td>
        <td class="p-3 text-right font-semibold whitespace-nowrap align-top ${isActive ? 'text-emerald-400' : 'line-through text-slate-500'}">+ ${formatMoney(bns.amount)}</td>
        <td class="p-3 text-right whitespace-nowrap align-top space-x-1">
          <button onclick="editBonus(${bns.id})" title="Editar bonificação" class="bg-slate-700 hover:bg-amber-600 text-slate-200 hover:text-white px-2 py-1 rounded text-xs transition">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button onclick="toggleBonusStatus(${bns.id})" title="${isActive ? 'Inativar bonificação (não entra na soma)' : 'Reativar bonificação'}" class="${isActive ? 'bg-slate-700 hover:bg-rose-600 text-slate-200 hover:text-white' : 'bg-emerald-700 hover:bg-emerald-600 text-white'} px-2 py-1 rounded text-xs transition">
            <i class="fa-solid ${isActive ? 'fa-ban' : 'fa-rotate-left'}"></i>
          </button>
        </td>
      `;
      bBody.appendChild(tr);
    });
  }

  // 3. Descontos filtrados por data
  const periodDiscounts = (client.discounts || []).filter(d => isDateInActiveFilter(d.date));
  const dBody = document.getElementById('discountsTableBody');
  dBody.innerHTML = '';
  let activeTotalDiscounts = 0;

  periodDiscounts.forEach(disc => {
    if (disc.active !== false) {
      activeTotalDiscounts += disc.amount;
    }
  });

  const visibleDiscounts = periodDiscounts.filter(d => showInactiveDiscounts || d.active !== false);

  if (visibleDiscounts.length === 0) {
    dBody.innerHTML = `
      <tr>
        <td colspan="4" class="p-5 text-center text-slate-500 text-xs">
          Nenhum desconto encontrado no período selecionado para <strong>${escapeHtml(client.name)}</strong>.
        </td>
      </tr>
    `;
  } else {
    visibleDiscounts.forEach(disc => {
      const isActive = disc.active !== false;
      const tr = document.createElement('tr');
      tr.className = isActive
        ? 'hover:bg-slate-750 transition'
        : 'bg-slate-900/60 opacity-60 transition';

      tr.innerHTML = `
        <td class="p-3 font-medium whitespace-nowrap align-top">
          <div class="flex items-center gap-2">
            <span class="${!isActive ? 'line-through text-slate-500' : ''}">${formatDate(disc.date)}</span>
            ${!isActive ? '<span class="text-[10px] uppercase bg-amber-950 text-amber-300 border border-amber-700/60 px-1.5 py-0.5 rounded">Inativo</span>' : ''}
          </div>
        </td>
        <td class="p-3 align-top">
          <div class="font-semibold ${isActive ? 'text-rose-200' : 'line-through text-slate-500'}">${escapeHtml(disc.reason)}</div>
          ${disc.details ? `<div class="text-xs text-slate-400 mt-0.5 ${!isActive ? 'line-through' : ''}">${escapeHtml(disc.details)}</div>` : ''}
        </td>
        <td class="p-3 text-right font-semibold whitespace-nowrap align-top ${isActive ? 'text-rose-400' : 'line-through text-slate-500'}">- ${formatMoney(disc.amount)}</td>
        <td class="p-3 text-right whitespace-nowrap align-top space-x-1">
          <button onclick="editDiscount(${disc.id})" title="Editar desconto" class="bg-slate-700 hover:bg-amber-600 text-slate-200 hover:text-white px-2 py-1 rounded text-xs transition">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button onclick="toggleDiscountStatus(${disc.id})" title="${isActive ? 'Inativar desconto (não subtrai do total)' : 'Reativar desconto'}" class="${isActive ? 'bg-slate-700 hover:bg-rose-600 text-slate-200 hover:text-white' : 'bg-emerald-700 hover:bg-emerald-600 text-white'} px-2 py-1 rounded text-xs transition">
            <i class="fa-solid ${isActive ? 'fa-ban' : 'fa-rotate-left'}"></i>
          </button>
        </td>
      `;
      dBody.appendChild(tr);
    });
  }

  const totalHoursDecimal = activeTotalMinutes / 60;
  const grossHoursValue = totalHoursDecimal * rate;
  const grossWithBonus = grossHoursValue + activeTotalBonuses;
  const finalNetPay = grossWithBonus - activeTotalDiscounts;

  document.getElementById('cardTotalHours').innerText = formatMinutes(activeTotalMinutes);
  document.getElementById('cardGrossValue').innerText = formatMoney(grossWithBonus);
  document.getElementById('cardTotalDiscounts').innerText = `- ${formatMoney(activeTotalDiscounts)}`;

  const payEl = document.getElementById('cardTotalPay');
  payEl.innerText = formatMoney(finalNetPay);
  payEl.className = finalNetPay < 0
    ? 'text-xl sm:text-2xl font-bold text-rose-400 mt-1'
    : 'text-xl sm:text-2xl font-bold text-white mt-1';
}

// =========================================================================
// RELATÓRIO / PDF (SOMENTE ITENS ATIVOS DO PERÍODO FILTRADO)
// =========================================================================
function openReportModal() {
  saveCurrentClientData();
  const client = getActiveClient();
  if (!client) return;

  const rate = client.hourlyRate;

  document.getElementById('modalReportTitle').innerText = client.reportTitle || 'Relatório de Horas';
  document.getElementById('modalClientName').innerText = 'Cliente / Projeto: ' + client.name;
  document.getElementById('modalWorkerName').innerText = 'Profissional: ' + (client.workerName || 'Não especificado');
  document.getElementById('modalPeriodLabel').innerText = getFilterDescription();
  document.getElementById('modalSignatureWorker').innerText = 'Assinatura: ' + (client.workerName || 'Profissional');
  document.getElementById('modalSignatureClient').innerText = 'Contratante: ' + client.name;
  document.getElementById('modalDate').innerText = new Date().toLocaleDateString('pt-BR');

  const activeEntries = client.entries.filter(e => e.active !== false && isDateInActiveFilter(e.date));
  const modalTbody = document.getElementById('modalTableBody');
  modalTbody.innerHTML = '';
  let grandTotalMinutes = 0;

  if (activeEntries.length === 0) {
    modalTbody.innerHTML = `<tr><td colspan="5" class="py-3 px-3 text-center text-slate-400">Nenhum turno ativo no período selecionado.</td></tr>`;
  } else {
    activeEntries.forEach(entry => {
      grandTotalMinutes += entry.totalMinutes;
      const hours = (entry.totalMinutes / 60);
      const subtotal = hours * rate;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="py-2 px-3">
          <div>${formatDate(entry.date)}</div>
          ${entry.desc ? `<div class="text-[10px] text-slate-500">${escapeHtml(entry.desc)}</div>` : ''}
        </td>
        <td class="py-2 px-3">${entry.startTime} - ${entry.endTime}</td>
        <td class="py-2 px-3">${entry.breakMinutes} min</td>
        <td class="py-2 px-3 font-semibold">${formatMinutes(entry.totalMinutes)}</td>
        <td class="py-2 px-3 text-right">${formatMoney(subtotal)}</td>
      `;
      modalTbody.appendChild(tr);
    });
  }

  const activeBonuses = (client.bonuses || []).filter(b => b.active !== false && isDateInActiveFilter(b.date));
  const bonusesSection = document.getElementById('modalBonusesSection');
  const modalBonusesBody = document.getElementById('modalBonusesBody');
  modalBonusesBody.innerHTML = '';
  let totalBonuses = 0;

  if (activeBonuses.length > 0) {
    bonusesSection.classList.remove('hidden');
    activeBonuses.forEach(bns => {
      totalBonuses += bns.amount;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="py-2 px-3 align-top">${formatDate(bns.date)}</td>
        <td class="py-2 px-3 align-top">
          <div class="font-semibold text-slate-800">${escapeHtml(bns.reason)}</div>
          ${bns.details ? `<div class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(bns.details)}</div>` : ''}
        </td>
        <td class="py-2 px-3 text-right font-semibold text-emerald-700 align-top">+ ${formatMoney(bns.amount)}</td>
      `;
      modalBonusesBody.appendChild(tr);
    });
  } else {
    bonusesSection.classList.add('hidden');
  }

  const activeDiscounts = (client.discounts || []).filter(d => d.active !== false && isDateInActiveFilter(d.date));
  const discountsSection = document.getElementById('modalDiscountsSection');
  const modalDiscountsBody = document.getElementById('modalDiscountsBody');
  modalDiscountsBody.innerHTML = '';
  let totalDiscounts = 0;

  if (activeDiscounts.length > 0) {
    discountsSection.classList.remove('hidden');
    activeDiscounts.forEach(disc => {
      totalDiscounts += disc.amount;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="py-2 px-3 align-top">${formatDate(disc.date)}</td>
        <td class="py-2 px-3 align-top">
          <div class="font-semibold text-slate-800">${escapeHtml(disc.reason)}</div>
          ${disc.details ? `<div class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(disc.details)}</div>` : ''}
        </td>
        <td class="py-2 px-3 text-right font-semibold text-rose-700 align-top">- ${formatMoney(disc.amount)}</td>
      `;
      modalDiscountsBody.appendChild(tr);
    });
  } else {
    discountsSection.classList.add('hidden');
  }

  const totalHoursDecimal = grandTotalMinutes / 60;
  const grossValue = totalHoursDecimal * rate;
  const finalPay = grossValue + totalBonuses - totalDiscounts;

  document.getElementById('modalHourlyRate').innerText = formatMoney(rate);
  document.getElementById('modalTotalHours').innerText = formatMinutes(grandTotalMinutes);
  document.getElementById('modalGross').innerText = formatMoney(grossValue);
  document.getElementById('modalBonus').innerText = `+ ${formatMoney(totalBonuses)}`;
  document.getElementById('modalDiscountsTotal').innerText = `- ${formatMoney(totalDiscounts)}`;

  const modalFinalEl = document.getElementById('modalFinalPay');
  modalFinalEl.innerText = formatMoney(finalPay);
  modalFinalEl.className = finalPay < 0 ? 'text-rose-700' : 'text-emerald-700';

  document.getElementById('reportModal').classList.remove('hidden');
}

function closeReportModal() {
  document.getElementById('reportModal').classList.add('hidden');
}

function exportReportToPdfFolder() {
  const client = getActiveClient();
  const reportHtml = document.getElementById('printableReport').innerHTML;
  const safeClient = (client ? client.name : 'relatorio').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `relatorio_${safeClient}_${dateStamp}.html`;

  const docContent = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Relatório - ${escapeHtml(client ? client.name : 'Valor da Hora')}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>@media print { .no-print { display: none; } }</style>
</head>
<body class="bg-slate-100 p-6 text-slate-800">
  <div class="max-w-3xl mx-auto bg-white p-8 rounded-xl shadow">
    <div class="mb-4 pb-3 border-b border-slate-200 flex justify-between items-center no-print">
      <span class="text-xs text-slate-500">Salve na pasta <strong>pdf/</strong> ou clique ao lado para gerar o PDF.</span>
      <button onclick="window.print()" class="bg-indigo-600 text-white px-3 py-1.5 rounded text-xs font-semibold">Salvar em PDF</button>
    </div>
    ${reportHtml}
  </div>
</body>
</html>`;

  const blob = new Blob([docContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatMinutes(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m < 10 ? '0' : ''}${m}m`;
}

function formatMoney(amount) {
  return amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}