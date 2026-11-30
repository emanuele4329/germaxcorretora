// A escolha de cada visitante nao altera o tema sazonal da empresa.
const modeButton = document.getElementById('modeToggle');
const systemMode = window.matchMedia('(prefers-color-scheme: dark)');
let savedMode;
try {
    savedMode = localStorage.getItem('germax-mode');
} catch (error) {
    savedMode = null;
}
function setMode(mode) {
    const dark = mode === 'dark';
    document.documentElement.dataset.mode = dark ? 'dark' : 'light';
    modeButton.textContent = dark ? '☀ Modo claro' : '☾ Modo escuro';
    modeButton.setAttribute('aria-pressed', String(dark));
}
setMode(savedMode || (systemMode.matches ? 'dark' : 'light'));
modeButton.addEventListener('click', () => {
    savedMode = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark';
    setMode(savedMode);
    try {
        localStorage.setItem('germax-mode', savedMode);
    } catch (error) {
        // A alternancia continua funcionando sem armazenamento local.
    }
});
systemMode.addEventListener('change', event => {
    if (!savedMode) setMode(event.matches ? 'dark' : 'light');
});
