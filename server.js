import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import session from 'express-session';
import connectPg from 'connect-pg-simple';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { readFile } from 'node:fs/promises';
const publicDir = fileURLToPath(new URL('./public/', import.meta.url));
const home = path.join(publicDir, 'index.html');
if (!existsSync(home))
    throw new Error('Arquivo public/index.html ausente. Envie a pasta public completa ao GitHub.');
const themes = ['original', 'natal', 'carnaval', 'pascoa', 'ano-novo', 'festa-junina', 'halloween', 'primavera'];
const app = express(), pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
if (!process.env.SESSION_SECRET || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12)
    throw Error('Configure SESSION_SECRET, ADMIN_EMAIL e ADMIN_PASSWORD (12 caracteres ou mais)');
await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
await pool.query('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING', ['Administrador', process.env.ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), 'admin']);
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '32kb' }));
app.use(session({ store: new (connectPg(session))({ pool, createTableIfMissing: true }), secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400000 } }));
app.use('/api', rateLimit({ windowMs: 60000, limit: 100 }));
app.get('/', (q, s) => s.sendFile(home));
app.use(express.static(publicDir));
app.get('/health', (q, s) => s.json({ ok: true }));
const wrap = f => (q, s, n) => Promise.resolve(f(q, s, n)).catch(n);
const auth = (q, s, n) => q.session.user ? n() : s.status(401).json({ error: 'Entre na sua conta' });
const admin = (q, s, n) => q.session.user?.role === 'admin' ? n() : s.status(403).json({ error: 'Acesso restrito' });
const str = (v, max = 2000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
// Configuracoes publicas e personalizacao exclusiva do administrador.
const defaultWhatsapp = '5566984261760';
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
app.get('/api/config', wrap(async (q, s) => {
    const result = await pool.query('SELECT key,value FROM settings');
    const settings = Object.fromEntries(result.rows.map(row => [row.key, row.value]));
    let schedule = null;
    try { schedule = JSON.parse(settings.schedule || 'null'); } catch { /* configuracao antiga */ }
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Cuiaba' }).format(new Date());
    const scheduled = schedule && today >= schedule.start && today <= schedule.end;
    s.set('Cache-Control', 'no-store');
    s.json({
        whatsapp: settings.whatsapp || process.env.WHATSAPP_NUMBER || defaultWhatsapp,
        theme: scheduled ? schedule.theme : (settings.theme || 'original'),
        baseTheme: settings.theme || 'original',
        schedule
    });
}));
app.patch('/api/theme', admin, wrap(async (q, s) => {
    const { theme } = q.body;
    if (!themes.includes(theme)) return s.status(400).json({ error: 'Tema inválido' });
    await pool.query('INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value', ['theme', theme]);
    s.json({ ok: true, theme });
}));
app.patch('/api/appearance', admin, wrap(async (q, s) => {
    const { whatsapp, schedule } = q.body;
    if (typeof whatsapp !== 'string' || !/^\d{10,15}$/.test(whatsapp)) {
        return s.status(400).json({ error: 'Informe o WhatsApp com DDI e DDD, somente números.' });
    }
    if (schedule !== null && (!schedule || !themes.includes(schedule.theme) || !validDate(schedule.start) || !validDate(schedule.end) || schedule.start > schedule.end)) {
        return s.status(400).json({ error: 'Confira as datas e o tema do agendamento.' });
    }
    await pool.query('INSERT INTO settings(key,value) VALUES($1,$2),($3,$4) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value', ['whatsapp', whatsapp, 'schedule', JSON.stringify(schedule)]);
    s.json({ ok: true });
}));
app.get('/api/me', (q, s) => s.json(q.session.user || null));
app.post('/api/register', wrap(async (q, s) => {
    let { name, email, password } = q.body;
    if (!str(name, 120) || !str(email, 200) || !/^\S+@\S+\.\S+$/.test(email) || !str(password, 72) || password.length < 12)
        return s.status(400).json({ error: 'Dados invalidos; senha minima de 12 caracteres' });
    await pool.query('INSERT INTO users(name,email,password) VALUES($1,$2,$3)', [name, email.toLowerCase(), await bcrypt.hash(password, 12)]);
    s.json({ ok: true });
}));
// Somente administradores autenticados podem criar outros administradores.
app.post('/api/admins', admin, wrap(async (q, s) => {
    const { name, email, password } = q.body;
    if (!str(name, 120) || !str(email, 200) || !/^\S+@\S+\.\S+$/.test(email) || !str(password, 72) || password.length < 12 || Buffer.byteLength(password) > 72) {
        return s.status(400).json({ error: 'Informe nome, e-mail válido e senha de 12 a 72 bytes.' });
    }
    await pool.query('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)', [name.trim(), email.trim().toLowerCase(), await bcrypt.hash(password, 12), 'admin']);
    s.status(201).json({ ok: true });
}));
app.post('/api/login', rateLimit({ windowMs: 60000, limit: 10 }), wrap(async (q, s) => {
    let { email, password } = q.body;
    if (!str(email, 200) || !str(password, 72))
        return s.status(400).json({ error: 'Dados invalidos' });
    let u = (await pool.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()])).rows[0];
    if (!u || (q.body.role && q.body.role !== u.role) || !await bcrypt.compare(password, u.password))
        return s.status(401).json({ error: 'Credenciais invalidas' });
    q.session.regenerate(e => {
        if (e)
            return s.status(500).json({ error: 'Falha de sessao' });
        q.session.user = { id: u.id, name: u.name, role: u.role };
        s.json(q.session.user);
    });
}));
app.post('/api/logout', (q, s) => q.session.destroy(() => s.json({ ok: true })));
app.get('/api/requests', auth, wrap(async (q, s) => s.json((await pool.query(q.session.user.role === 'admin' ? 'SELECT r.*,u.name FROM requests r JOIN users u ON u.id=r.user_id ORDER BY r.id DESC' : 'SELECT * FROM requests WHERE user_id=$1 ORDER BY id DESC', q.session.user.role === 'admin' ? [] : [q.session.user.id])).rows)));
app.post('/api/requests', auth, wrap(async (q, s) => {
    let { kind, category, description } = q.body;
    if (!['Cotacao', 'Assistencia'].includes(kind) || !str(category, 100) || !str(description))
        return s.status(400).json({ error: 'Preencha os campos' });
    s.json((await pool.query('INSERT INTO requests(user_id,kind,category,description) VALUES($1,$2,$3,$4) RETURNING id', [q.session.user.id, kind, category, description])).rows[0]);
}));
app.patch('/api/requests/:id', admin, wrap(async (q, s) => {
    let { status, response, assigned } = q.body;
    if (!['Recebido', 'Em analise', 'Em atendimento', 'Aguardando cliente', 'Concluido'].includes(status) || typeof response !== 'string' || response.length > 2000 || typeof assigned !== 'string' || assigned.length > 120)
        return s.status(400).json({ error: 'Dados invalidos' });
    await pool.query('UPDATE requests SET status=$1,response=$2,assigned=$3 WHERE id=$4', [status, response, assigned, q.params.id]);
    s.json({ ok: true });
}));
app.get('/api/reviews', wrap(async (q, s) => s.json((await pool.query('SELECT r.id,r.rating,r.comment,r.approved,r.created_at,u.name FROM reviews r JOIN users u ON u.id=r.user_id ' + (q.session.user?.role === 'admin' ? '' : 'WHERE approved=true') + ' ORDER BY r.id DESC')).rows)));
app.post('/api/reviews', auth, wrap(async (q, s) => {
    if (q.session.user.role !== 'client') return s.status(403).json({ error: 'Avaliações são exclusivas de clientes.' });
    let { rating, comment } = q.body;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !str(comment))
        return s.status(400).json({ error: 'Avaliacao invalida' });
    await pool.query('INSERT INTO reviews(user_id,rating,comment) VALUES($1,$2,$3)', [q.session.user.id, rating, comment]);
    s.json({ ok: true });
}));
app.patch('/api/reviews/:id', admin, wrap(async (q, s) => {
    await pool.query('UPDATE reviews SET approved=$1 WHERE id=$2', [q.body.approved === true, q.params.id]);
    s.json({ ok: true });
}));
app.get('/api/clients', admin, wrap(async (q, s) => s.json((await pool.query("SELECT id,name,email FROM users WHERE role='client' ORDER BY id DESC")).rows)));
app.use((e, q, s, n) => {
    console.error(e.message);
    s.status(e.code === '23505' ? 409 : 500).json({ error: e.code === '23505' ? 'Email ja cadastrado' : 'Falha no servidor' });
});
app.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('GERMAX online na porta ' + (process.env.PORT || 3000)));
