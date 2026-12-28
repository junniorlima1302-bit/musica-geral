// Avisos e confirmações com o visual do sistema (no lugar das janelas do navegador).
(function () {
  let fila = Promise.resolve();
  const css = `
    #dlg-sis{box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:85vh;overflow:auto;margin:auto;padding:22px;border:1px solid #ebebeb;border-radius:16px;background:#fff;color:#1a1d2e;box-shadow:0 20px 50px rgba(19,23,34,.25);font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:left}
    #dlg-sis::backdrop{background:rgba(19,23,34,.45)}
    #dlg-sis h3{all:unset;display:block;margin-bottom:8px;font-size:17px;font-weight:800;color:#14162b}
    #dlg-sis p{margin:0;font-size:14.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
    #dlg-sis input{all:unset;box-sizing:border-box;display:block;width:100%;margin-top:14px;padding:10px 12px;border:1px solid #d6d8d2;border-radius:10px;font-size:16px;background:#fff}
    #dlg-sis .dlg-acoes{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
    #dlg-sis button{all:unset;box-sizing:border-box;cursor:pointer;padding:10px 18px;border-radius:10px;font-size:14px;font-weight:700;text-align:center}
    #dlg-sis .dlg-nao{background:#f3f4f6;color:#1a1d2e}
    #dlg-sis .dlg-sim{background:var(--dlg-cor,#4b5d3a);color:#fff}
    #dlg-sis .dlg-sim.perigo{background:#dc2626}
    #dlg-sis button:focus-visible{outline:2px solid #14162b;outline-offset:2px}`;

  function abrir(tipo, mensagem, inicial) {
    // um de cada vez: o próximo espera o anterior fechar
    const vez = fila.then(() => new Promise((resolver) => {
      if (!document.getElementById('dlg-sis-css')) {
        const s = document.createElement('style'); s.id = 'dlg-sis-css'; s.textContent = css;
        document.head.appendChild(s);
      }
      const texto = String(mensagem == null ? '' : mensagem);
      const perigo = tipo !== 'aviso' && /\b(apagar|excluir|rejeitar)/i.test(texto);
      const d = document.createElement('dialog');
      d.id = 'dlg-sis';
      d.innerHTML = '<h3></h3><p></p><div class="dlg-acoes"><button type="button" class="dlg-nao">Cancelar</button><button type="button" class="dlg-sim"></button></div>';
      d.querySelector('h3').textContent = tipo === 'aviso' ? 'Aviso' : tipo === 'pergunta' ? 'Preencha' : 'Confirmar';
      d.querySelector('p').textContent = texto;
      const nao = d.querySelector('.dlg-nao'), sim = d.querySelector('.dlg-sim');
      sim.textContent = tipo === 'confirmacao' && perigo ? 'Sim, apagar' : tipo === 'confirmacao' ? 'Confirmar' : 'OK';
      if (perigo) sim.classList.add('perigo');
      if (tipo === 'aviso') nao.remove();
      let campo = null;
      if (tipo === 'pergunta') {
        campo = document.createElement('input');
        campo.value = inicial == null ? '' : inicial;
        d.querySelector('p').after(campo);
        campo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fechar(true); } };
      }
      const fechar = (ok) => {
        d.close(); d.remove();
        resolver(tipo === 'pergunta' ? (ok ? campo.value : null) : ok);
      };
      sim.onclick = () => fechar(true);
      nao.onclick = () => fechar(false);
      d.addEventListener('cancel', (e) => { e.preventDefault(); fechar(false); }); // tecla Esc
      d.addEventListener('click', (e) => e.stopPropagation()); // não fecha menus da página
      if (document.body.classList.contains('wz-app')) d.style.setProperty('--dlg-cor', '#008069');
      document.body.appendChild(d);
      // algumas telas escondem tudo que não é delas
      d.style.setProperty('display', 'block', 'important');
      d.showModal();
      // em ação que apaga, o foco começa no Cancelar
      (campo || (perigo ? nao : sim)).focus();
    }));
    fila = vez.catch(() => {});
    return vez;
  }

  window.dlgAvisar = window.alert = (m) => abrir('aviso', m);
  window.dlgConfirmar = (m) => abrir('confirmacao', m);
  window.dlgPerguntar = (m, inicial) => abrir('pergunta', m, inicial);
})();