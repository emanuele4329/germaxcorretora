const $ = id => document.getElementById(id);
const categories = ['Automóvel', 'Residencial', 'Empresarial', 'Rural', 'Vida', 'Saúde', 'Previdência', 'Outros'];
const statuses = ['Recebido', 'Em analise', 'Em atendimento', 'Aguardando cliente', 'Concluido'];
let me;
const themeNames = { original: 'Original GERMAX', natal: 'Natal', carnaval: 'Carnaval', pascoa: 'Páscoa', 'ano-novo': 'Ano-Novo', 'festa-junina': 'Festa Junina', halloween: 'Halloween', primavera: 'Primavera' };
const themeMessages = { original: '', natal: 'Feliz Natal! Proteção e paz para sua família.', carnaval: 'Curta o Carnaval com segurança!', pascoa: 'Feliz Páscoa! Renove sua proteção.', 'ano-novo': 'Um novo ano de conquistas e proteção!', 'festa-junina': 'Viva o arraiá com tranquilidade!', halloween: 'Proteção em todas as temporadas!', primavera: 'Uma nova estação de possibilidades.' };
let activeTheme = 'original';
let config = { whatsapp: '5566984261760', baseTheme: 'original', schedule: null };
const decorations = { natal: ['❄','🎄','✦','🎁'], carnaval: ['🎭','🎉','✦','🎊'], pascoa: ['🐰','🥚','🌷','✿'], 'ano-novo': ['✦','🎆','★','✨'], 'festa-junina': ['🚩','🌽','🎈','✦'], halloween: ['🎃','🦇','✦','👻'], primavera: ['🌸','🌷','✿','🦋'] }; 
function applyTheme(theme) {
    activeTheme = Object.hasOwn(themeNames, theme) ? theme : 'original';
    document.documentElement.dataset.theme = activeTheme;
    $('season').textContent = themeMessages[activeTheme];
    $('season').hidden = !themeMessages[activeTheme];
    const symbols = decorations[activeTheme] || [];
    $('decorations').replaceChildren(...Array.from({ length: symbols.length ? 16 : 0 }, (_, i) => {
        const item = document.createElement('span');
        item.textContent = symbols[i % symbols.length];
        item.className = 'decoration decoration-' + i;
        return item;
    }));
}
async function loadConfig() {
    const c = await api('config');
    config = c;
    applyTheme(c.theme);
    if (/^\d{10,15}$/.test(c.whatsapp)) {
        $('whatsapp').href = 'https://wa.me/' + c.whatsapp;
        $('whatsapp').hidden = false;
    }
}
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opts = a => a.map(x => `<option>${esc(x)}</option>`).join('');
async function api(path, method = 'GET', data) {
    let r = await fetch('/api/' + path, { method, headers: { 'Content-Type': 'application/json' }, ...(data ? { body: JSON.stringify(data) } : {}) });
    let j = await r.json().catch(() => ({ error: 'Servidor indisponível. Abra o endereço publicado no Render.' }));
    if (!r.ok)
        throw Error(j.error);
    return j;
}
function notice(t) {
    for (const id of ['notice', 'adminNotice']) {
        if ($(id)) $(id).textContent = t;
    }
}
function bind(id, fn) {
    $(id).onsubmit = async (e) => {
        e.preventDefault();
        try {
            await fn(Object.fromEntries(new FormData(e.target)));
        }
        catch (err) {
            notice(err.message);
        }
    };
}
function form(id, body, button) {
    return `<form id="${id}">${body}<button>${button}</button></form>`;
}
const field = (n, t = 'text', label = n) => `<label>${label}<input name="${n}" type="${t}" required></label>`;
function appearanceForm() {
    const schedule = config.schedule;
    return `<button id="cancelPreview" type="button">Cancelar prévia</button>
        ${form('appearanceForm', `
            <h3>Contato e calendário comemorativo</h3>
            <label>WhatsApp com DDI e DDD<input name="whatsapp" type="tel" required value="${esc(config.whatsapp)}"></label>
            <label class="check"><input type="checkbox" name="enabled" ${schedule ? 'checked' : ''}> Ativar agendamento</label>
            <label>Tema agendado<select name="scheduledTheme">${Object.entries(themeNames).map(([key, name]) => `<option value="${key}" ${schedule?.theme === key ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
            <label>Início<input type="date" name="start" value="${esc(schedule?.start)}"></label>
            <label>Fim (inclusive)<input type="date" name="end" value="${esc(schedule?.end)}"></label>
            <p>Horário de Mato Grosso. Fora do período, volta ao tema manual. O agendamento ativo tem prioridade sobre o tema manual.</p>
        `, 'Salvar contato e agendamento')}`;
}
function renderAccess() {
    const loginFields = field('email', 'email', 'E-mail') + field('password', 'password', 'Senha');
    $('account').innerHTML = me ? '<p>Para acessar como cliente, saia da conta administrativa.</p>' : `<div class="client-access"><div id="loginView">${form('clientLogin', '<h3>Entrar na minha conta</h3>' + loginFields, 'Entrar')}<p class="access-switch">Não tem uma conta? <button type="button" class="text-button" id="showRegister">Cadastre-se</button></p></div><div id="registerView" hidden>${form('register', '<h3>Criar minha conta</h3>' + field('name', 'text', 'Nome') + loginFields, 'Criar conta')}<p class="access-switch">Já tem uma conta? <button type="button" class="text-button" id="showLogin">Entrar</button></p></div></div>`;
    $('adminAccount').innerHTML = me ? '<p>Para acessar a administração, saia da conta de cliente.</p>' : form('adminLogin', '<h3>Login administrativo</h3><p>Use a conta configurada no Render. Novos administradores são cadastrados por um administrador autorizado.</p>' + loginFields, 'Entrar como administrador');
    if (me) return;
    function switchAccess(register) {
        $('loginView').hidden = register;
        $('registerView').hidden = !register;
        notice('');
        $(register ? 'register' : 'clientLogin').querySelector('input').focus();
    }
    $('showRegister').onclick = () => switchAccess(true);
    $('showLogin').onclick = () => switchAccess(false);
    for (const [id, role] of [['clientLogin', 'client'], ['adminLogin', 'admin']]) {
        bind(id, async d => {
            await api('login', 'POST', { ...d, role });
            await refresh();
            notice('Login realizado.');
        });
    }
    bind('register', async d => {
        await api('register', 'POST', d);
        await api('login', 'POST', { email: d.email, password: d.password, role: 'client' });
        await refresh();
        notice('Cadastro realizado. Você já pode avaliar o atendimento.');
    });
}
async function refresh() {
    me = await api('me');
    let reviews = await api('reviews');
    if ($('reviews')) $('reviews').innerHTML = reviews.filter(r => r.approved).map(r => `<article class="tile"><strong>${'★'.repeat(r.rating)}</strong><p>${esc(r.comment)}</p><small>${esc(r.name)}</small></article>`).join('') || '<p>Nenhuma avaliação publicada.</p>';
    if (!$('account')) return;
    renderAccess();
    if (!me) return;
    let req = await api('requests');
    let html = `<p>Olá, ${esc(me.name)} <button id="logout">Sair</button></p>`;
    if (me.role === 'admin') {
        let clients = await api('clients');
        html += `<h3>Painel administrativo</h3>${form('newAdmin', '<h3>Cadastrar administrador</h3>' + field('name', 'text', 'Nome') + field('email', 'email', 'E-mail') + field('password', 'password', 'Senha (mín. 12 caracteres)'), 'Cadastrar administrador')}${form('themeForm', '<h3>Personalização do site</h3><label>Tema visual<select name="theme" id="themeSelect">' + Object.entries(themeNames).map(([key, name]) => `<option value="${key}" ${key === config.baseTheme ? 'selected' : ''}>${name}</option>`).join('') + '</select></label><p>Selecione e salve para aplicar a todos os visitantes.</p>', 'Salvar tema')}${appearanceForm()}<div class="grid">${[['Clientes', clients.length], ['Cotações', req.filter(r => r.kind === 'Cotacao').length], ['Assistências', req.filter(r => r.kind === 'Assistencia').length], ['Concluídos', req.filter(r => r.status === 'Concluido').length]].map(([a, b]) => `<div class="tile">${a}<h2>${b}</h2></div>`).join('')}</div><h3>Clientes</h3>${clients.map(c => `<p>${esc(c.name)} — ${esc(c.email)}</p>`).join('')}<h3>Moderação</h3>${reviews.map(r => `<div class="tile">${esc(r.comment)} (${r.rating}/5) <button data-review="${r.id}" data-approved="${!r.approved}">${r.approved ? 'Ocultar' : 'Aprovar'}</button></div>`).join('')}`;
    }
    else {
        html += form('request', '<h3>Nova solicitação</h3><label>Tipo<select name="kind">' + opts(['Cotacao', 'Assistencia']) + '</select></label><label>Categoria<select name="category">' + opts(categories.concat(['Documentos', 'Renovação', 'Suporte'])) + '</select></label><label>Descrição<textarea name="description" required></textarea></label>', 'Enviar') + form('review', '<h3>Avaliar atendimento</h3><label>Nota<select name="rating">' + opts([5, 4, 3, 2, 1]) + '</select></label><label>Comentário<textarea name="comment" required></textarea></label>', 'Enviar avaliação');
    }
    html += '<h3>Solicitações e protocolos</h3>' + req.map(r => `<article class="tile"><strong>GER-${String(r.id).padStart(6, '0')} • ${esc(r.kind)} • ${esc(r.category)}</strong><p>${esc(r.description)}</p><p>Status: ${esc(r.status)} | ${esc(r.name || '')}</p><p>Resposta: ${esc(r.response)}</p>${me.role === 'admin' ? form('req' + r.id, `<label>Status<select name="status">${statuses.map(x => `<option ${x === r.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Responsável<input name="assigned" value="${esc(r.assigned)}"></label><label>Resposta<textarea name="response">${esc(r.response)}</textarea></label>`, 'Salvar') : ''}</article>`).join('');
    $(me.role === 'admin' ? 'adminAccount' : 'account').innerHTML = html;
    $('logout').onclick = async () => {
        await api('logout', 'POST', {});
        await refresh();
    };
    if (me.role === 'admin') {
        bind('newAdmin', async d => {
            await api('admins', 'POST', d);
            $('newAdmin').reset();
            notice('Administrador cadastrado.');
        });
        bind('themeForm', async (d) => {
            await api('theme', 'PATCH', d);
            await loadConfig();
            notice('Tema publicado com sucesso.');
        });
        $('themeSelect').onchange = e => { applyTheme(e.target.value); notice('Prévia local. Salve para publicar.'); };
        $('cancelPreview').onclick = () => { applyTheme(config.theme); $('themeSelect').value = config.baseTheme; notice('Prévia cancelada.'); };
        bind('appearanceForm', async d => {
            await api('appearance', 'PATCH', { whatsapp: d.whatsapp.replace(/\D/g, ''), schedule: d.enabled ? { theme: d.scheduledTheme, start: d.start, end: d.end } : null });
            await loadConfig();
            await refresh();
            notice('Configurações salvas.');
        });
        req.forEach(r => bind('req' + r.id, async (d) => {
            await api('requests/' + r.id, 'PATCH', d);
            await refresh();
        }));
        document.querySelectorAll('[data-review]').forEach(b => b.onclick = async () => {
            await api('reviews/' + b.dataset.review, 'PATCH', { approved: b.dataset.approved === 'true' });
            await refresh();
        });
    }
    else {
        bind('request', async (d) => {
            let r = await api('requests', 'POST', d);
            await refresh();
            notice('Solicitação registrada: GER-' + String(r.id).padStart(6, '0'));
        });
        bind('review', async (d) => {
            await api('reviews', 'POST', { ...d, rating: Number(d.rating) });
            await refresh();
            notice('Avaliação enviada para moderação.');
        });
    }
}
if ($('services')) $('services').innerHTML = categories.map(c => `<article class="tile"><h3>${c}</h3><p>Consulte opções e condições com a equipe.</p><a class="button" href="conta.html#conta" target="_blank" rel="noopener">Solicitar</a></article>`).join('');
if ($('account')) renderAccess();
if (location.protocol === 'file:') {
    notice('Abra pelo servidor Node.js ou pelo Render para entrar na conta.');
} else {
    loadConfig().then(refresh).catch(error => notice(error.message));
}
